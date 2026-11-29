import {
  ParseRequestSchema,
  ParseResponseSchema,
  type FoodCandidate,
  type LlmDraftItem,
  type ParsedItem,
  type ParseResponse,
} from '../_shared/contracts/schemas/parse.ts';
import type {
  FoodSource,
  FoodState,
  ItemFlag,
  PortionPrefs,
} from '../_shared/contracts/schemas/domain.ts';
import {
  calcNutritionForGrams,
  round1,
} from '../_shared/contracts/nutrition.ts';
import { resolveUnitToGrams, vnNorm } from '../_shared/contracts/units.ts';
import { createLlmProvider, type ActivePotContext } from '../_shared/llm/index.ts';
import { checkDailyRateLimit } from '../_shared/rate_limit.ts';
import {
  CORS_HEADERS,
  HttpError,
  createAuthedSupabaseClient,
  errorResponse,
  formatPgvector,
  isValidUuid,
  jsonResponse,
} from '../_shared/supabase.ts';

interface MatchFoodsRpcRow {
  food_id: string;
  name_vi: string;
  state: FoodState;
  source: FoodSource;
  confidence: number | string;
  in_pantry: boolean;
  is_custom: boolean;
  score: number | string;
  trgm_sim: number | string;
  vec_dist: number | string | null;
}

interface FoodNutritionRow {
  id: string;
  name_vi: string;
  state: FoodState;
  source: FoodSource;
  kcal_per_100g: number | string;
  protein_per_100g: number | string;
  carb_per_100g: number | string;
  fat_per_100g: number | string;
  fiber_per_100g: number | string;
  edible_ratio: number | string;
  cooked_yield_factor: number | string | null;
}

// Ngưỡng khớp ban đầu (có thể hiệu chỉnh qua env sau khi chạy eval match)
function getEnvFloat(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

type MatchTier = 'auto' | 'fuzzy' | 'unmatched';

function classifyMatchTier(
  top: MatchFoodsRpcRow | undefined,
  mode: 'hybrid' | 'trgm_only',
): MatchTier {
  if (!top) return 'unmatched';

  const score = Number(top.score);
  const trgmSim = Number(top.trgm_sim);
  const vecDist =
    top.vec_dist === null || top.vec_dist === undefined ? null : Number(top.vec_dist);

  // Ngưỡng đã hiệu chỉnh từ bộ eval match_v1 + unknown probes:
  // Kết hợp RRF score với trgm_sim & vec_dist để phân tách món có trong DB vs món lạ (tầng 3 ai_estimate).
  const t1 = getEnvFloat('MATCH_T1', 0.032);
  const t2 = getEnvFloat('MATCH_T2', 0.016);
  const maxVecDistAuto = getEnvFloat('MATCH_VEC_DIST_AUTO', 0.28);
  const maxVecDistFuzzy = getEnvFloat('MATCH_VEC_DIST_FUZZY', 0.33);
  const minTrgmAuto = getEnvFloat('MATCH_TRGM_AUTO', 0.55);
  const minTrgmFuzzy = getEnvFloat('MATCH_TRGM_FUZZY', 0.45);

  if (mode === 'trgm_only') {
    if (trgmSim >= minTrgmAuto) return 'auto';
    if (trgmSim >= minTrgmFuzzy) return 'fuzzy';
    return 'unmatched';
  }

  // Hybrid mode:
  // 1. Lọc món ngoài DB (tầng 3 ai_estimate) khi cả trgm_sim lẫn vec_dist đều yếu
  const hasFuzzySignal =
    trgmSim >= minTrgmFuzzy || (vecDist !== null && vecDist <= maxVecDistFuzzy);
  if (!hasFuzzySignal) {
    return 'unmatched';
  }

  // 2. Tự chọn (auto): đạt RRF >= T1 kèm tín hiệu tốt, hoặc khớp mạnh ở 1 nhánh
  const hasStrongSignal =
    trgmSim >= minTrgmAuto || (vecDist !== null && vecDist <= maxVecDistAuto);
  if ((score >= t1 && hasStrongSignal) || trgmSim >= 0.70 || (vecDist !== null && vecDist <= 0.22)) {
    return 'auto';
  }

  // 3. Khớp mờ (tầng 1 low_confidence + nổi bật top 3 ứng viên)
  if (score >= t2) {
    return 'fuzzy';
  }

  return 'unmatched';
}

function resolveItemGrams(
  item: LlmDraftItem,
  portionPrefs: PortionPrefs,
  customUnits: Record<string, number>,
): number {
  if (Number.isFinite(item.grams) && item.grams > 0) {
    return round1(item.grams);
  }
  if (item.qty && item.unit) {
    const isRice = vnNorm(item.raw_name).includes('com');
    const resolved = resolveUnitToGrams(item.qty, item.unit, {
      customUnits,
      portionPrefs,
      isRice,
    });
    if (resolved !== null && resolved > 0) {
      return round1(resolved);
    }
  }
  return 100;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST /functions/v1/parse');
  }

  const tTotal0 = performance.now();
  const requestId = crypto.randomUUID();

  let authedSupabase: Awaited<ReturnType<typeof createAuthedSupabaseClient>>['supabase'] | null =
    null;
  let authedUserId: string | null = null;

  let inputKindForLog = 'text';
  let providerForLog = (Deno.env.get('LLM_PROVIDER') ?? 'gemini').trim().toLowerCase();
  let modelForLog = (Deno.env.get('LLM_MODEL_DEFAULT') ?? 'unknown').trim();
  let escalatedForLog = false;
  let promptTokensForLog: number | null = null;
  let outputTokensForLog: number | null = null;
  let latencyLlmMs: number | null = null;
  let latencyEmbedMs: number | null = null;
  let latencyMatchMs: number | null = null;
  let shouldLogAiCall = false;

  const logAiCall = async (success: boolean, errorCode: string | null) => {
    if (!shouldLogAiCall || !authedSupabase || !authedUserId) return;
    const latencyTotalMs = Math.round(performance.now() - tTotal0);
    const { error } = await authedSupabase.from('ai_calls').insert({
      user_id: authedUserId,
      request_id: requestId,
      endpoint: '/parse',
      input_kind: inputKindForLog,
      provider: providerForLog,
      model: modelForLog,
      escalated: escalatedForLog,
      prompt_tokens: promptTokensForLog,
      output_tokens: outputTokensForLog,
      latency_llm_ms: latencyLlmMs,
      latency_embed_ms: latencyEmbedMs,
      latency_match_ms: latencyMatchMs,
      latency_total_ms: latencyTotalMs,
      success,
      error_code: errorCode,
    });
    if (error) {
      console.error('[parse] Failed to insert ai_calls log:', error.message);
    }
  };

  try {
    // 1. Xác thực JWT người dùng (giữ RLS)
    const authCtx = await createAuthedSupabaseClient(req);
    authedSupabase = authCtx.supabase;
    authedUserId = authCtx.userId;

    // 2. Bắt buộc có header Idempotency-Key (UUID) & validate body trước khi truy vấn DB
    const idempotencyKey =
      req.headers.get('idempotency-key') ?? req.headers.get('Idempotency-Key');
    if (!isValidUuid(idempotencyKey)) {
      throw new HttpError(
        400,
        'MISSING_IDEMPOTENCY_KEY',
        'Header Idempotency-Key (UUID hợp lệ) là bắt buộc cho /parse',
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      throw new HttpError(400, 'INVALID_JSON', 'Body không phải JSON hợp lệ');
    }

    const parsedReq = ParseRequestSchema.safeParse(rawBody);
    if (!parsedReq.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'Dữ liệu gửi lên /parse không hợp lệ',
        parsedReq.error.issues,
      );
    }

    const reqData = parsedReq.data;
    inputKindForLog = reqData.input.kind;

    // M3 hỗ trợ 'text' và 'audio' ('image' mở ở M5–M6)
    if (reqData.input.kind !== 'text' && reqData.input.kind !== 'audio') {
      throw new HttpError(
        501,
        'UNSUPPORTED_INPUT_KIND',
        `Nhánh input.kind='${reqData.input.kind}' sẽ được mở ở M5–M6 (hiện hỗ trợ 'text' và 'audio')`,
      );
    }

    // Chặn file audio quá lớn (30s 16kHz AAC ~120–400KB; giới hạn trần ~2.5MB base64)
    if (reqData.input.kind === 'audio') {
      const b64Len = reqData.input.media_b64?.length ?? 0;
      if (b64Len > 2_600_000) {
        throw new HttpError(
          413,
          'AUDIO_TOO_LARGE',
          'Đoạn ghi âm vượt quá giới hạn dung lượng (tối đa 30 giây).',
        );
      }
    }

    // 3. Gom toàn bộ truy vấn đọc đầu luồng (idempotency + rate_limit + context) chạy 1 lượt song song
    // để giảm thiểu overhead DB (~400–600ms so với gọi tuần tự).
    const [idemRes, quota, profileRes, pantryRes, potsRes, unitsRes] = await Promise.all([
      authedSupabase
        .from('idempotency_keys')
        .select('response')
        .eq('user_id', authedUserId)
        .eq('key', idempotencyKey)
        .maybeSingle(),
      checkDailyRateLimit(authedSupabase, authedUserId, '/parse'),
      authedSupabase
        .from('profiles')
        .select('portion_prefs, default_oil_g, tz')
        .eq('user_id', authedUserId)
        .maybeSingle(),
      authedSupabase
        .from('pantry_items')
        .select('foods(name_vi)')
        .eq('user_id', authedUserId)
        .eq('archived', false)
        .order('purchased_at', { ascending: false })
        .limit(30),
      authedSupabase
        .from('pots')
        .select('id, name, total_cooked_grams, planned_servings')
        .eq('user_id', authedUserId)
        .eq('status', 'active')
        .order('cooked_at', { ascending: false })
        .limit(10),
      authedSupabase
        .from('portion_units')
        .select('unit_name, grams')
        .is('food_id', null)
        .limit(100),
    ]);

    if (idemRes.error) {
      console.warn('[parse] idempotency lookup warning:', idemRes.error.message);
    } else if (idemRes.data?.response) {
      return jsonResponse(idemRes.data.response, 200, {
        'X-Idempotency-Hit': 'true',
      });
    }

    if (!quota.allowed) {
      throw new HttpError(
        429,
        'RATE_LIMITED',
        `Bạn đã vượt giới hạn ${quota.limit} lượt phân tích AI trong hôm nay`,
      );
    }

    const rawPrefs = (profileRes.data?.portion_prefs ?? { bat_com_g: 180 }) as Record<
      string,
      number
    >;
    const portionPrefs: PortionPrefs = {
      ...rawPrefs,
      bat_com_g: typeof rawPrefs.bat_com_g === 'number' ? rawPrefs.bat_com_g : 180,
    };
    const defaultOilG =
      typeof profileRes.data?.default_oil_g === 'number'
        ? profileRes.data.default_oil_g
        : Number(profileRes.data?.default_oil_g ?? 10);

    const pantryNames: string[] = [];
    for (const row of (pantryRes.data ?? []) as Array<{ foods?: { name_vi?: string } | Array<{ name_vi?: string }> | null }>) {
      const f = Array.isArray(row.foods) ? row.foods[0] : row.foods;
      if (f?.name_vi && !pantryNames.includes(f.name_vi)) {
        pantryNames.push(f.name_vi);
      }
    }

    const activePots: ActivePotContext[] = (potsRes.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      total_cooked_grams: p.total_cooked_grams ? Number(p.total_cooked_grams) : null,
      planned_servings: p.planned_servings ? Number(p.planned_servings) : null,
    }));

    const customUnits: Record<string, number> = {};
    for (const u of unitsRes.data ?? []) {
      if (u.unit_name && Number(u.grams) > 0) {
        customUnits[u.unit_name] = Number(u.grams);
      }
    }

    // 6. Gọi LLM bóc tách cấu trúc món ăn (bắt buộc log ai_calls từ đây trở đi)
    const llm = createLlmProvider();
    providerForLog = llm.name;
    shouldLogAiCall = true;

    const llmResult = await llm.parse(reqData.input, {
      clientTime: reqData.client_time,
      tz: reqData.tz || profileRes.data?.tz || 'Asia/Ho_Chi_Minh',
      hint: reqData.hint,
      portionPrefs,
      defaultOilG,
      pantryNames,
      activePots,
    });

    modelForLog = llmResult.model;
    escalatedForLog = llmResult.escalated;
    promptTokensForLog = llmResult.promptTokens ?? null;
    outputTokensForLog = llmResult.outputTokens ?? null;
    latencyLlmMs = llmResult.latencyMs;

    const draft = llmResult.draft;

    // 7. Batch embed các tên món duy nhất (bỏ qua nếu trgm_only hoặc không có món)
    const uniqueNames: string[] = [];
    const normToUniqueIdx = new Map<string, number>();

    for (const item of draft.items) {
      const norm = vnNorm(item.raw_name);
      if (norm && !normToUniqueIdx.has(norm)) {
        normToUniqueIdx.set(norm, uniqueNames.length);
        uniqueNames.push(item.raw_name.trim());
      }
    }

    let embeddingsByIdx: Array<number[] | null> = uniqueNames.map(() => null);
    if (reqData.match_mode === 'hybrid' && uniqueNames.length > 0) {
      const embedRes = await llm.embed(uniqueNames);
      embeddingsByIdx = embedRes.vectors;
      latencyEmbedMs = embedRes.latencyMs;
    } else {
      latencyEmbedMs = 0;
    }

    // 8. Gọi match_foods() song song cho từng món
    const tMatch0 = performance.now();
    const matchRowsPerItem: MatchFoodsRpcRow[][] = await Promise.all(
      draft.items.map(async (item) => {
        const norm = vnNorm(item.raw_name);
        const idx = normToUniqueIdx.get(norm);
        const vec = idx !== undefined ? embeddingsByIdx[idx] : null;

        const { data, error } = await authedSupabase!.rpc('match_foods', {
          q: item.raw_name,
          q_emb: vec ? formatPgvector(vec) : null,
          p_state: item.state === 'na' ? null : item.state,
          p_mode: reqData.match_mode,
          p_k: 5,
        });

        if (error) {
          throw new HttpError(
            500,
            'MATCH_RPC_FAILED',
            `match_foods thất bại cho "${item.raw_name}": ${error.message}`,
          );
        }

        return (data ?? []) as MatchFoodsRpcRow[];
      }),
    );

    // Lấy toàn bộ dinh dưỡng per_100g + cooked_yield_factor của các ứng viên top-3 trong 1 query
    const candidateFoodIds = new Set<string>();
    for (const rows of matchRowsPerItem) {
      for (const row of rows.slice(0, 3)) {
        candidateFoodIds.add(row.food_id);
      }
    }

    const foodById = new Map<string, FoodNutritionRow>();
    if (candidateFoodIds.size > 0) {
      const { data: foodsData, error: foodsErr } = await authedSupabase
        .from('foods')
        .select(
          'id, name_vi, state, source, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, fiber_per_100g, edible_ratio, cooked_yield_factor',
        )
        .in('id', Array.from(candidateFoodIds));

      if (foodsErr) {
        throw new HttpError(
          500,
          'FOOD_LOOKUP_FAILED',
          `Không tra được bảng foods: ${foodsErr.message}`,
        );
      }

      for (const row of (foodsData ?? []) as FoodNutritionRow[]) {
        foodById.set(row.id, row);
      }
    }

    latencyMatchMs = Math.round(performance.now() - tMatch0);

    // 9. Ghép ParsedItem & tính dinh dưỡng tất định từ _shared/contracts/nutrition.ts
    // Lưu ý: KHÔNG ghi vào missing_food_queue ở bước /parse (sẽ ghi trong RPC commit_meal khi user xác nhận lưu).
    const parsedItems: ParsedItem[] = draft.items.map((draftItem, idx) => {
      const rpcRows = matchRowsPerItem[idx] ?? [];
      const grams = resolveItemGrams(draftItem, portionPrefs, customUnits);

      const candidates: FoodCandidate[] = [];
      for (const row of rpcRows.slice(0, 3)) {
        const food = foodById.get(row.food_id);
        if (!food) continue;

        const cookedYield =
          food.cooked_yield_factor === null || food.cooked_yield_factor === undefined
            ? null
            : Number(food.cooked_yield_factor);

        candidates.push({
          food_id: row.food_id,
          name_vi: row.name_vi,
          state: row.state,
          source: row.source,
          score: Number(row.score),
          in_pantry: Boolean(row.in_pantry),
          is_custom: Boolean(row.is_custom),
          cooked_yield_factor: cookedYield,
          per_100g: {
            kcal: Number(food.kcal_per_100g),
            protein_g: Number(food.protein_per_100g),
            carb_g: Number(food.carb_per_100g),
            fat_g: Number(food.fat_per_100g),
            edible_ratio: Number(food.edible_ratio),
            cooked_yield_factor: cookedYield,
          },
        });
      }

      const tier = classifyMatchTier(rpcRows[0], reqData.match_mode);
      const flags: ItemFlag[] = [];

      if (tier === 'unmatched' || candidates.length === 0) {
        // Dự phòng tầng 3: nguyên liệu chưa có trong DB -> dùng ước tính của LLM + cờ ai_estimate
        flags.push('ai_estimate');
        if (draftItem.confidence < 0.65) {
          flags.push('low_confidence');
        }

        const est = draftItem.estimated_per_100g ?? {
          kcal: 0,
          protein_g: 0,
          carb_g: 0,
          fat_g: 0,
        };
        const factor = grams / 100;

        return {
          raw_name: draftItem.raw_name,
          ...(draftItem.qty !== undefined ? { qty: draftItem.qty } : {}),
          ...(draftItem.unit !== undefined ? { unit: draftItem.unit } : {}),
          grams,
          state: draftItem.state,
          confidence: draftItem.confidence,
          match: {
            candidates,
          },
          nutrition: {
            kcal: round1(est.kcal * factor),
            protein_g: round1(est.protein_g * factor),
            carb_g: round1(est.carb_g * factor),
            fat_g: round1(est.fat_g * factor),
          },
          flags,
        };
      }

      // Khớp DB (tự chọn hoặc tầng 1 khớp mờ với top 3 ứng viên)
      const best = candidates[0];
      if (tier === 'fuzzy' || draftItem.confidence < 0.65) {
        flags.push('low_confidence');
      }

      const calc = calcNutritionForGrams(
        {
          state: best.state,
          kcal_per_100g: best.per_100g.kcal,
          protein_per_100g: best.per_100g.protein_g,
          carb_per_100g: best.per_100g.carb_g,
          fat_per_100g: best.per_100g.fat_g,
          edible_ratio: best.per_100g.edible_ratio,
          cooked_yield_factor: best.cooked_yield_factor,
        },
        grams,
        { inputState: draftItem.state },
      );

      return {
        raw_name: draftItem.raw_name,
        ...(draftItem.qty !== undefined ? { qty: draftItem.qty } : {}),
        ...(draftItem.unit !== undefined ? { unit: draftItem.unit } : {}),
        grams,
        state: draftItem.state,
        confidence: draftItem.confidence,
        match: {
          food_id: best.food_id,
          ...(draftItem.pot_id ? { pot_id: draftItem.pot_id } : {}),
          candidates,
        },
        nutrition: {
          kcal: calc.kcal,
          protein_g: calc.protein_g,
          carb_g: calc.carb_g,
          fat_g: calc.fat_g,
        },
        flags,
      };
    });

    const latencyTotalMs = Math.round(performance.now() - tTotal0);

    const responsePayload: ParseResponse = {
      request_id: requestId,
      transcript: draft.transcript ?? reqData.input.text?.trim(),
      intent: draft.intent,
      items: parsedItems,
      ...(draft.label ? { label: draft.label } : {}),
      ...(draft.pot_ref ? { pot_ref: draft.pot_ref } : {}),
      ...(draft.store_detected ? { store_detected: draft.store_detected } : {}),
      ...(draft.question ? { questions: [draft.question] } : {}),
      meta: {
        model: llmResult.model,
        escalated: llmResult.escalated,
        latency_ms: {
          llm: latencyLlmMs ?? 0,
          embed: latencyEmbedMs ?? 0,
          match: latencyMatchMs ?? 0,
          total: latencyTotalMs,
        },
      },
    };

    const validatedResp = ParseResponseSchema.safeParse(responsePayload);
    if (!validatedResp.success) {
      throw new HttpError(
        500,
        'RESPONSE_CONTRACT_ERROR',
        'ParseResponse không khớp schema chuẩn',
        validatedResp.error.issues,
      );
    }

    // 10. Ghi log ai_calls + lưu idempotency_keys song song
    await Promise.all([
      logAiCall(true, null),
      authedSupabase.from('idempotency_keys').upsert(
        {
          user_id: authedUserId,
          key: idempotencyKey,
          endpoint: '/parse',
          response: validatedResp.data,
        },
        { onConflict: 'user_id,key' },
      ),
    ]);

    return jsonResponse(validatedResp.data, 200);
  } catch (err) {
    const httpErr =
      err instanceof HttpError
        ? err
        : new HttpError(
            500,
            'INTERNAL_ERROR',
            err instanceof Error ? err.message : 'Lỗi nội bộ máy chủ',
          );

    await logAiCall(false, httpErr.code);

    if (httpErr.status >= 500) {
      console.error('[parse] Error:', err);
    }
    return errorResponse(httpErr.status, httpErr.code, httpErr.message, httpErr.details);
  }
});

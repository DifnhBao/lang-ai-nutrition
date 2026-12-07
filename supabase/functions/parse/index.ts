import {
  ParseRequestSchema,
  ParseResponseSchema,
  type FoodCandidate,
  type LlmDecomposedIngredient,
  type LlmDraftItem,
  type ParsedItem,
  type ParseResponse,
  type PotRef,
} from '../_shared/contracts/schemas/parse.ts';
import type {
  CookingMethod,
  FoodKind,
  FoodSource,
  FoodState,
  ItemFlag,
  PortionPrefs,
} from '../_shared/contracts/schemas/domain.ts';
import {
  calcNutritionForGrams,
  calcPotPortionNutrition,
  round1,
  suggestOilGrams,
  type PotPortionInput,
} from '../_shared/contracts/nutrition.ts';
import { resolveUnitToGrams, vnNorm } from '../_shared/contracts/units.ts';
import {
  createLlmProvider,
  type ActivePotContext,
  type DecomposeDishInput,
  type PromptContext,
} from '../_shared/llm/index.ts';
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
  kind: FoodKind;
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

interface ActivePotRow {
  id: string;
  name: string;
  cooking_method: CookingMethod | null;
  total_raw_grams: number;
  total_cooked_grams: number | null;
  planned_servings: number | null;
  consumed_fraction: number;
  total_kcal: number;
  total_protein_g: number;
  total_carb_g: number;
  total_fat_g: number;
}

type MatchTier = 'auto' | 'fuzzy' | 'unmatched';

const OIL_NAME_PATTERN =
  /\b(dau an|dau thuc vat|dau dau nanh|dau huong duong|dau cai|dau lac|dau oliu|dau o liu|dau me|dau gao|dau dua|dau cooking|mo heo|mo lon|mo ga|bo lat|bo nhat)\b/;

const GRAM_UNIT_PATTERN = /^(g|gr|gram|gam|lang|kg|ki|can)$/;

const RECEIPT_PAREN_PACKAGING_PATTERN =
  /\((?:[^)]*\b(?:kg|g|gr|gram|gam|ml|l|lit|hop|vi|goi|tui|bo|trai|qua|khay|chai|loc|lon|cay|cu|mieng|cai|phan|suat|bich|hu|h\d+|v\d+)\b[^)]*)\)/i;

const RECEIPT_TRAILING_UNIT_PATTERN =
  /(?:\s+[-/]?\s*(?:\d+(?:[.,]\d+)?\s*)?(?:kg|g|gr|gram|gam|ml|l|lit|hop|vi|goi|tui|bo|trai|qua|khay|chai|loc|lon))+$/i;

/**
 * Làm sạch chuỗi truy vấn cho nhánh hóa đơn (`hint = 'receipt'`) trước khi embed() & match_foods(),
 * trong khi vẫn giữ nguyên `raw_name` gốc để hiển thị và học alias `receipt_abbrev`.
 * Ví dụ: "ĐẬU BẮP (KG)" -> "ĐẬU BẮP", "NGÒ RÍ (GÓI)" -> "NGÒ RÍ".
 */
function cleanReceiptMatchQuery(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return '';

  // Tước bỏ cụm đóng gói trong ngoặc (so khớp trên bản không dấu để bắt cả (HỘP), (GÓI), (VỈ), (TÚI), (BÓ), (TRÁI)...)
  const withoutParens = trimmed
    .replace(/\([^)]*\)/g, (segment) => {
      const normSeg = vnNorm(segment);
      return RECEIPT_PAREN_PACKAGING_PATTERN.test(`(${normSeg})`) ? ' ' : segment;
    })
    .replace(/\s+/g, ' ')
    .trim();

  // Tước bỏ hậu tố đơn vị đóng gói đứng rời ở cuối chuỗi nếu còn sót
  const tokens = withoutParens.split(' ');
  while (tokens.length > 1) {
    const lastNorm = vnNorm(tokens[tokens.length - 1]);
    if (
      /^(kg|g|gr|gram|gam|ml|l|lit|hop|vi|goi|tui|bo|trai|qua|khay|chai|loc|lon)$/.test(
        lastNorm,
      )
    ) {
      tokens.pop();
    } else {
      break;
    }
  }

  const cleaned = tokens
    .join(' ')
    .replace(RECEIPT_TRAILING_UNIT_PATTERN, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || trimmed;
}

function inferCookingMethodFromText(text: string | undefined): CookingMethod | null {
  if (!text) return null;
  const norm = vnNorm(text);
  if (!norm) return null;
  if (/\b(kho|rim|om)\b/.test(norm)) return 'kho';
  if (/\b(xao)\b/.test(norm)) return 'xao';
  if (/\b(chien|ran)\b/.test(norm)) return 'chien';
  if (/\b(luoc|hap)\b/.test(norm)) return 'luoc';
  if (/\b(canh|ham|sup)\b/.test(norm)) return 'canh';
  if (/\b(nuong)\b/.test(norm)) return 'nuong';
  return null;
}

function getEnvFloat(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function classifyMatchTier(
  top: MatchFoodsRpcRow | undefined,
  mode: 'hybrid' | 'trgm_only',
  options?: { isReceipt?: boolean },
): MatchTier {
  if (!top) return 'unmatched';

  const score = Number(top.score);
  const trgmSim = Number(top.trgm_sim);
  const vecDist =
    top.vec_dist === null || top.vec_dist === undefined ? null : Number(top.vec_dist);

  // Ngưỡng đã hiệu chỉnh từ bộ eval match_v1 + unknown probes:
  // Kết hợp RRF score với trgm_sim & vec_dist để phân tách món có trong DB vs món lạ / món ghép.
  const t1 = getEnvFloat('MATCH_T1', 0.032);
  const t2 = getEnvFloat('MATCH_T2', 0.016);
  const maxVecDistAuto = getEnvFloat('MATCH_VEC_DIST_AUTO', 0.28);
  const maxVecDistFuzzy = getEnvFloat('MATCH_VEC_DIST_FUZZY', 0.33);
  const minTrgmAuto = getEnvFloat('MATCH_TRGM_AUTO', 0.55);
  const minTrgmFuzzy = getEnvFloat('MATCH_TRGM_FUZZY', 0.45);

  if (mode === 'trgm_only') {
    if (options?.isReceipt) {
      return trgmSim >= 0.5 ? 'auto' : 'unmatched';
    }
    if (trgmSim >= minTrgmAuto) return 'auto';
    if (trgmSim >= minTrgmFuzzy) return 'fuzzy';
    return 'unmatched';
  }

  // Nhánh hóa đơn (hint = 'receipt'): siết ngưỡng chắc chắn hơn để tránh khớp sai món lạ
  // (vd "NGÔ RÍ" -> "Gạo tẻ" hoặc "XÀ LÁCH LOLO XANH" -> "Bông cải xanh sống").
  // Nếu cả trgm_sim < 0.50 lẫn vec_dist > 0.24 -> chuyển về 'unmatched' (Chưa khớp món, mở sẵn ô tìm).
  if (options?.isReceipt) {
    const receiptMinTrgm = getEnvFloat('RECEIPT_MATCH_TRGM_MIN', 0.50);
    const receiptMaxVecDist = getEnvFloat('RECEIPT_MATCH_VEC_DIST_MAX', 0.24);
    const hasReceiptMatch =
      trgmSim >= receiptMinTrgm || (vecDist !== null && vecDist <= receiptMaxVecDist);
    if (!hasReceiptMatch) {
      return 'unmatched';
    }
  }

  // Hybrid mode:
  // 1. Lọc món ngoài DB khi cả trgm_sim lẫn vec_dist đều yếu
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

function tokenOverlapRatio(a: string, b: string): number {
  const stop = new Set(['noi', 'mon', 'phan', 'suat', 'an']);
  const ta = new Set(vnNorm(a).split(' ').filter((t) => t && !stop.has(t)));
  const tb = new Set(vnNorm(b).split(' ').filter((t) => t && !stop.has(t)));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) {
    if (tb.has(t)) common++;
  }
  return common / Math.min(ta.size, tb.size);
}

function isOilFoodName(name: string): boolean {
  const norm = vnNorm(name);
  if (!norm) return false;
  if (norm.includes('dau phu') || norm.includes('dau hu') || norm.includes('dau hao')) {
    return false;
  }
  return OIL_NAME_PATTERN.test(norm);
}

function hasOilItem(items: ReadonlyArray<ParsedItem>): boolean {
  return items.some((item) => {
    if (isOilFoodName(item.raw_name)) return true;
    const selected = item.match.candidates.find((c) => c.food_id === item.match.food_id);
    if (selected && isOilFoodName(selected.name_vi)) return true;
    return false;
  });
}

function buildCandidates(
  rpcRows: ReadonlyArray<MatchFoodsRpcRow>,
  foodById: Map<string, FoodNutritionRow>,
): FoodCandidate[] {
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
  return candidates;
}

function buildFoodParsedItem(params: {
  raw_name: string;
  qty?: number;
  unit?: string;
  grams: number;
  state: FoodState;
  confidence: number;
  estimated_per_100g?: { kcal: number; protein_g: number; carb_g: number; fat_g: number };
  rpcRows: ReadonlyArray<MatchFoodsRpcRow>;
  foodById: Map<string, FoodNutritionRow>;
  matchMode: 'hybrid' | 'trgm_only';
  extraFlags?: ItemFlag[];
  decomposedFrom?: string;
  isReceipt?: boolean;
}): ParsedItem {
  const {
    raw_name,
    qty,
    unit,
    grams,
    state,
    confidence,
    estimated_per_100g,
    rpcRows,
    foodById,
    matchMode,
    extraFlags = [],
    decomposedFrom,
    isReceipt = false,
  } = params;

  const candidates = buildCandidates(rpcRows, foodById);
  const tier = classifyMatchTier(rpcRows[0], matchMode, { isReceipt });
  const flags: ItemFlag[] = [...extraFlags];

  const addFlag = (f: ItemFlag) => {
    if (!flags.includes(f)) flags.push(f);
  };

  if (tier === 'unmatched' || candidates.length === 0) {
    addFlag('ai_estimate');
    if (isReceipt || confidence < 0.65) {
      addFlag('low_confidence');
    }

    const est = estimated_per_100g ?? {
      kcal: 0,
      protein_g: 0,
      carb_g: 0,
      fat_g: 0,
    };
    const factor = grams / 100;

    return {
      raw_name,
      ...(qty !== undefined ? { qty } : {}),
      ...(unit !== undefined ? { unit } : {}),
      grams,
      state,
      confidence,
      ...(decomposedFrom ? { decomposed_from: decomposedFrom } : {}),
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

  const best = candidates[0];
  if (tier === 'fuzzy' || confidence < 0.65) {
    addFlag('low_confidence');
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
    { inputState: state },
  );

  return {
    raw_name,
    ...(qty !== undefined ? { qty } : {}),
    ...(unit !== undefined ? { unit } : {}),
    grams,
    state,
    confidence,
    ...(decomposedFrom ? { decomposed_from: decomposedFrom } : {}),
    match: {
      food_id: best.food_id,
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
}

function shouldDecomposeCompositeDish(
  item: LlmDraftItem,
  rpcRows: ReadonlyArray<MatchFoodsRpcRow>,
  foodById: Map<string, FoodNutritionRow>,
  matchMode: 'hybrid' | 'trgm_only',
): boolean {
  if (!item.is_composite_dish) return false;
  const top = rpcRows[0];
  const tier = classifyMatchTier(top, matchMode);
  if (tier === 'unmatched' || !top) {
    return true;
  }
  const topFood = foodById.get(top.food_id);
  // Nếu khớp đúng món ghép đã có trong DB (kind === 'dish', vd món riêng user đã lưu) -> dùng trực tiếp
  if (topFood?.kind === 'dish') {
    return false;
  }
  // Nếu món ghép chỉ khớp lỏng lẻo sang 1 nguyên liệu đơn (vd "bún bò" -> "Bún tươi") -> phân rã tầng 2
  const trgmSim = Number(top.trgm_sim);
  return trgmSim < 0.75;
}

function buildPotParsedItem(
  item: LlmDraftItem,
  pot: ActivePotRow,
  draftPotRef: PotRef | undefined,
): { parsedItem: ParsedItem; potRef: PotRef; fallbackQuestion?: string } {
  const unitNorm = item.unit ? vnNorm(item.unit) : '';
  const isGramUnit = GRAM_UNIT_PATTERN.test(unitNorm);
  const refMatchesPot = draftPotRef?.pot_id === pot.id;
  const hasTotalCooked = pot.total_cooked_grams !== null && pot.total_cooked_grams > 0;
  const cookedGramsInput =
    item.grams > 0
      ? round1(item.grams)
      : refMatchesPot && draftPotRef?.cooked_grams
      ? round1(draftPotRef.cooked_grams)
      : 0;

  let portionInput: PotPortionInput | null = null;
  let explicitCookedGrams: number | undefined;
  let guessed = false;
  let fallbackQuestion: string | undefined;

  // Ưu tiên tính chính xác cooked_grams / total_cooked_grams khi user ăn theo gram chín
  const preferCookedGrams =
    cookedGramsInput > 0 &&
    hasTotalCooked &&
    (isGramUnit ||
      (refMatchesPot && draftPotRef?.cooked_grams !== undefined) ||
      item.portion_fraction === undefined ||
      Math.abs(item.portion_fraction - cookedGramsInput / pot.total_cooked_grams!) < 0.025);

  if (preferCookedGrams) {
    portionInput = {
      cooked_grams: cookedGramsInput,
      total_cooked_grams: pot.total_cooked_grams,
    };
    explicitCookedGrams = cookedGramsInput;
  } else if (item.portion_fraction !== undefined && item.portion_fraction > 0) {
    portionInput = { fraction: item.portion_fraction };
  } else if (refMatchesPot && draftPotRef?.fraction !== undefined && draftPotRef.fraction > 0) {
    portionInput = { fraction: draftPotRef.fraction };
  } else if (
    item.qty !== undefined &&
    item.qty > 0 &&
    pot.planned_servings !== null &&
    pot.planned_servings > 0
  ) {
    portionInput = {
      servings: item.qty,
      planned_servings: pot.planned_servings,
    };
  } else {
    guessed = true;
    const defaultFraction =
      pot.planned_servings && pot.planned_servings > 0 ? 1 / pot.planned_servings : 0.25;
    portionInput = { fraction: defaultFraction };
    if (cookedGramsInput > 0 && !hasTotalCooked) {
      fallbackQuestion = `Nồi "${pot.name}" chưa có khối lượng chín tổng, bạn ước lượng đã ăn mấy phần nồi nhé?`;
    } else {
      fallbackQuestion = `Bạn ăn khoảng mấy phần nồi "${pot.name}" (ví dụ 1/3 hoặc 1/2 nồi)?`;
    }
  }

  const portion = calcPotPortionNutrition(
    {
      kcal: pot.total_kcal,
      protein_g: pot.total_protein_g,
      carb_g: pot.total_carb_g,
      fat_g: pot.total_fat_g,
    },
    portionInput,
  );

  const displayGrams =
    explicitCookedGrams !== undefined
      ? explicitCookedGrams
      : hasTotalCooked
      ? round1(pot.total_cooked_grams! * portion.fraction)
      : 0;

  const flags: ItemFlag[] = [];
  if (guessed || item.confidence < 0.65) {
    flags.push('low_confidence');
  }

  const parsedItem: ParsedItem = {
    raw_name: pot.name,
    ...(item.qty !== undefined ? { qty: item.qty } : {}),
    ...(item.unit !== undefined ? { unit: item.unit } : {}),
    grams: displayGrams,
    portion_fraction: portion.fraction,
    state: 'cooked',
    confidence: guessed ? Math.min(item.confidence, 0.6) : item.confidence,
    match: {
      pot_id: pot.id,
      candidates: [],
    },
    nutrition: {
      kcal: portion.kcal,
      protein_g: portion.protein_g,
      carb_g: portion.carb_g,
      fat_g: portion.fat_g,
    },
    flags,
  };

  const potRef: PotRef = {
    pot_id: pot.id,
    pot_name: pot.name,
    fraction: portion.fraction,
    ...(displayGrams > 0 ? { cooked_grams: displayGrams } : {}),
  };

  return { parsedItem, potRef, fallbackQuestion };
}

async function fetchFoodsByIds(
  supabase: Awaited<ReturnType<typeof createAuthedSupabaseClient>>['supabase'],
  ids: Iterable<string>,
  targetMap: Map<string, FoodNutritionRow>,
): Promise<void> {
  const missing = Array.from(new Set(ids)).filter((id) => !targetMap.has(id));
  if (missing.length === 0) return;

  const { data, error } = await supabase
    .from('foods')
    .select(
      'id, name_vi, kind, state, source, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, fiber_per_100g, edible_ratio, cooked_yield_factor',
    )
    .in('id', missing);

  if (error) {
    throw new HttpError(500, 'FOOD_LOOKUP_FAILED', `Không tra được bảng foods: ${error.message}`);
  }

  for (const row of (data ?? []) as FoodNutritionRow[]) {
    targetMap.set(row.id, row);
  }
}

async function buildOilSuggestionItem(
  supabase: Awaited<ReturnType<typeof createAuthedSupabaseClient>>['supabase'],
  suggestedGrams: number,
): Promise<ParsedItem | null> {
  if (suggestedGrams <= 0) return null;

  // Tra trực tiếp bản ghi Dầu ăn chuẩn trong bảng foods (ưu tiên dữ liệu chuẩn dùng chung)
  const { data: oilRows, error } = await supabase
    .from('foods')
    .select(
      'id, name_vi, kind, state, source, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, fiber_per_100g, edible_ratio, cooked_yield_factor',
    )
    .in('name_norm', ['dau an thuc vat', 'dau an'])
    .order('owner_id', { ascending: true, nullsFirst: true })
    .limit(3);

  if (error) {
    console.warn('[parse] Oil lookup warning:', error.message);
  }

  let oilFood: FoodNutritionRow | undefined = (oilRows as FoodNutritionRow[] | null)?.[0];

  // Fallback qua match_foods (trgm_only) nếu tên dầu ăn khác
  if (!oilFood) {
    const { data: matchData } = await supabase.rpc('match_foods', {
      q: 'dầu ăn',
      q_emb: null,
      p_state: 'na',
      p_mode: 'trgm_only',
      p_k: 3,
    });
    const topMatch = (matchData as MatchFoodsRpcRow[] | null)?.[0];
    if (topMatch) {
      const lookup = new Map<string, FoodNutritionRow>();
      await fetchFoodsByIds(supabase, [topMatch.food_id], lookup);
      oilFood = lookup.get(topMatch.food_id);
    }
  }

  if (!oilFood) {
    return null;
  }

  const cookedYield =
    oilFood.cooked_yield_factor === null || oilFood.cooked_yield_factor === undefined
      ? null
      : Number(oilFood.cooked_yield_factor);

  const oilCandidate: FoodCandidate = {
    food_id: oilFood.id,
    name_vi: oilFood.name_vi,
    state: oilFood.state,
    source: oilFood.source,
    score: 1,
    in_pantry: false,
    is_custom: false,
    cooked_yield_factor: cookedYield,
    per_100g: {
      kcal: Number(oilFood.kcal_per_100g),
      protein_g: Number(oilFood.protein_per_100g),
      carb_g: Number(oilFood.carb_per_100g),
      fat_g: Number(oilFood.fat_per_100g),
      edible_ratio: Number(oilFood.edible_ratio),
      cooked_yield_factor: cookedYield,
    },
  };

  const calc = calcNutritionForGrams(
    {
      state: oilFood.state,
      kcal_per_100g: oilCandidate.per_100g.kcal,
      protein_per_100g: oilCandidate.per_100g.protein_g,
      carb_per_100g: oilCandidate.per_100g.carb_g,
      fat_per_100g: oilCandidate.per_100g.fat_g,
      edible_ratio: oilCandidate.per_100g.edible_ratio,
      cooked_yield_factor: cookedYield,
    },
    suggestedGrams,
    { inputState: 'na' },
  );

  return {
    raw_name: oilFood.name_vi,
    grams: round1(suggestedGrams),
    state: 'na',
    confidence: 0.9,
    match: {
      food_id: oilFood.id,
      candidates: [oilCandidate],
    },
    nutrition: {
      kcal: calc.kcal,
      protein_g: calc.protein_g,
      carb_g: calc.carb_g,
      fat_g: calc.fat_g,
    },
    flags: ['oil_suggestion'],
  };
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

    // Chặn file media quá lớn
    if (reqData.input.kind === 'audio') {
      const b64Len = reqData.input.media_b64?.length ?? 0;
      if (b64Len > 2_600_000) {
        throw new HttpError(
          413,
          'AUDIO_TOO_LARGE',
          'Đoạn ghi âm vượt quá giới hạn dung lượng (tối đa 30 giây).',
        );
      }
    } else if (reqData.input.kind === 'image') {
      const b64Len = reqData.input.media_b64?.length ?? 0;
      // Ảnh đã nén ≤ 1024px JPEG 0.7 thường < 400KB (~550KB base64); đặt trần an toàn ~4MB base64
      if (b64Len > 4_000_000) {
        throw new HttpError(
          413,
          'IMAGE_TOO_LARGE',
          'Ảnh vượt quá giới hạn dung lượng. Vui lòng chụp lại.',
        );
      }
    }

    const isLabelOnlyRequest =
      reqData.input.kind === 'image' && reqData.hint === 'label';
    const isReceiptRequest =
      reqData.input.kind === 'image' && reqData.hint === 'receipt';
    const skipMealContextQueries = isLabelOnlyRequest || isReceiptRequest;

    // 3. Gom toàn bộ truy vấn đọc đầu luồng (idempotency + rate_limit + context) chạy 1 lượt song song
    //    Khi đọc nhãn (label) hoặc hóa đơn (receipt), bỏ qua tải Tủ đồ / Nồi vào prompt để giảm độ trễ.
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
      skipMealContextQueries
        ? Promise.resolve({ data: null, error: null })
        : authedSupabase
            .from('pantry_items')
            .select('foods(name_vi)')
            .eq('user_id', authedUserId)
            .eq('archived', false)
            .order('purchased_at', { ascending: false })
            .limit(30),
      skipMealContextQueries
        ? Promise.resolve({ data: null, error: null })
        : authedSupabase
            .from('pots')
            .select(
              'id, name, cooking_method, total_raw_grams, total_cooked_grams, planned_servings, consumed_fraction, total_kcal, total_protein_g, total_carb_g, total_fat_g',
            )
            .eq('user_id', authedUserId)
            .eq('status', 'active')
            .order('cooked_at', { ascending: false })
            .limit(10),
      isLabelOnlyRequest
        ? Promise.resolve({ data: null, error: null })
        : authedSupabase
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
    for (const row of (pantryRes.data ?? []) as Array<{
      foods?: { name_vi?: string } | Array<{ name_vi?: string }> | null;
    }>) {
      const f = Array.isArray(row.foods) ? row.foods[0] : row.foods;
      if (f?.name_vi && !pantryNames.includes(f.name_vi)) {
        pantryNames.push(f.name_vi);
      }
    }

    const activePotById = new Map<string, ActivePotRow>();
    const activePots: ActivePotContext[] = [];
    for (const p of potsRes.data ?? []) {
      const potRow: ActivePotRow = {
        id: String(p.id),
        name: String(p.name),
        cooking_method: (p.cooking_method ?? null) as CookingMethod | null,
        total_raw_grams: Number(p.total_raw_grams ?? 0),
        total_cooked_grams:
          p.total_cooked_grams !== null && p.total_cooked_grams !== undefined
            ? Number(p.total_cooked_grams)
            : null,
        planned_servings:
          p.planned_servings !== null && p.planned_servings !== undefined
            ? Number(p.planned_servings)
            : null,
        consumed_fraction: Number(p.consumed_fraction ?? 0),
        total_kcal: Number(p.total_kcal ?? 0),
        total_protein_g: Number(p.total_protein_g ?? 0),
        total_carb_g: Number(p.total_carb_g ?? 0),
        total_fat_g: Number(p.total_fat_g ?? 0),
      };
      activePotById.set(potRow.id, potRow);
      activePots.push({
        id: potRow.id,
        name: potRow.name,
        total_cooked_grams: potRow.total_cooked_grams,
        planned_servings: potRow.planned_servings,
        consumed_fraction: potRow.consumed_fraction,
      });
    }

    const customUnits: Record<string, number> = {};
    for (const u of unitsRes.data ?? []) {
      if (u.unit_name && Number(u.grams) > 0) {
        customUnits[u.unit_name] = Number(u.grams);
      }
    }

    // 4. Gọi LLM bóc tách cấu trúc món ăn (bắt buộc log ai_calls từ đây trở đi)
    const llm = createLlmProvider();
    providerForLog = llm.name;
    if (isReceiptRequest) {
      modelForLog = (Deno.env.get('LLM_MODEL_HARD') ?? modelForLog).trim();
      escalatedForLog = true;
    }
    shouldLogAiCall = true;

    const promptCtx: PromptContext = {
      clientTime: reqData.client_time,
      tz: reqData.tz || profileRes.data?.tz || 'Asia/Ho_Chi_Minh',
      hint: reqData.hint,
      portionPrefs,
      defaultOilG,
      pantryNames,
      activePots,
    };

    const llmResult = await llm.parse(reqData.input, promptCtx);

    modelForLog = llmResult.model;
    escalatedForLog = llmResult.escalated;
    promptTokensForLog = llmResult.promptTokens ?? null;
    outputTokensForLog = llmResult.outputTokens ?? null;
    latencyLlmMs = llmResult.latencyMs;

    const draft = llmResult.draft;

    // 4b. Nhánh nhanh cho ảnh nhãn dinh dưỡng (intent === 'label' hoặc hint === 'label'):
    //     Trả trực tiếp `label` đọc được (ngoại lệ ①), KHÔNG gọi embed() hay match_foods().
    if (!isReceiptRequest && (draft.intent === 'label' || isLabelOnlyRequest)) {
      if (!draft.label) {
        throw new HttpError(
          422,
          'LABEL_NOT_FOUND',
          'Không đọc được bảng dinh dưỡng trong ảnh. Hãy chụp gần và rõ bảng dinh dưỡng hơn.',
        );
      }

      latencyEmbedMs = 0;
      latencyMatchMs = 0;
      const latencyTotalMs = Math.round(performance.now() - tTotal0);

      const labelResponse: ParseResponse = {
        request_id: requestId,
        intent: 'label',
        items: [],
        label: draft.label,
        ...(draft.question ? { questions: [draft.question] } : {}),
        meta: {
          model: llmResult.model,
          escalated: llmResult.escalated,
          latency_ms: {
            llm: latencyLlmMs ?? 0,
            embed: 0,
            match: 0,
            total: latencyTotalMs,
          },
        },
      };

      const validatedLabelResp = ParseResponseSchema.safeParse(labelResponse);
      if (!validatedLabelResp.success) {
        throw new HttpError(
          500,
          'RESPONSE_CONTRACT_ERROR',
          'ParseResponse (label) không khớp schema chuẩn',
          validatedLabelResp.error.issues,
        );
      }

      await Promise.all([
        logAiCall(true, null),
        authedSupabase.from('idempotency_keys').upsert(
          {
            user_id: authedUserId,
            key: idempotencyKey,
            endpoint: '/parse',
            response: validatedLabelResp.data,
          },
          { onConflict: 'user_id,key' },
        ),
      ]);

      return jsonResponse(validatedLabelResp.data, 200);
    }

    // 5. Chuẩn hóa danh sách món đầu ra từ LLM:
    //    - Đồng bộ pot_ref <-> items[] (chống cộng đúp khi ăn hỗn hợp từ Nồi + món khác)
    //    - Ép nguyên liệu về 'raw' khi intent === 'cook' (trừ đồ 'na')
    //    - Với hóa đơn/tem cân (isReceiptRequest): không gắn pot_id và không phân rã món ghép
    let workingItems: LlmDraftItem[] = draft.items.map((item) => {
      if (isReceiptRequest) {
        return {
          ...item,
          pot_id: undefined,
          is_composite_dish: false,
        };
      }
      const hasValidPot = Boolean(item.pot_id && activePotById.has(item.pot_id));
      const cleanItem: LlmDraftItem = hasValidPot
        ? { ...item }
        : { ...item, pot_id: undefined };
      if (draft.intent === 'cook' && !hasValidPot && cleanItem.state === 'cooked') {
        cleanItem.state = 'raw';
      }
      return cleanItem;
    });

    if (!isReceiptRequest && draft.pot_ref && activePotById.has(draft.pot_ref.pot_id)) {
      const refPot = activePotById.get(draft.pot_ref.pot_id)!;
      const existingPotIdx = workingItems.findIndex((it) => it.pot_id === refPot.id);

      if (existingPotIdx === -1) {
        // LLM chỉ điền pot_ref hoặc chưa gắn pot_id vào dòng tương ứng -> gắn vào dòng khớp tên nhất hoặc chèn 1 dòng duy nhất
        const matchIdx = workingItems.findIndex(
          (it) =>
            !it.pot_id &&
            (vnNorm(it.raw_name).includes('noi') || tokenOverlapRatio(it.raw_name, refPot.name) >= 0.5),
        );
        if (matchIdx >= 0) {
          const target = workingItems[matchIdx];
          workingItems[matchIdx] = {
            ...target,
            pot_id: refPot.id,
            raw_name: refPot.name,
            state: 'cooked',
            ...(target.portion_fraction === undefined && draft.pot_ref.fraction !== undefined
              ? { portion_fraction: draft.pot_ref.fraction }
              : {}),
            grams: target.grams > 0 ? target.grams : (draft.pot_ref.cooked_grams ?? 0),
          };
        } else {
          workingItems.unshift({
            raw_name: refPot.name,
            grams: draft.pot_ref.cooked_grams ?? 0,
            state: 'cooked',
            confidence: 0.9,
            pot_id: refPot.id,
            ...(draft.pot_ref.fraction !== undefined
              ? { portion_fraction: draft.pot_ref.fraction }
              : {}),
          });
        }
      } else {
        // Đã có dòng pot_id trong items[] -> loại bỏ dòng thừa bị LLM lặp lại theo tên nồi
        const seenPotIds = new Set<string>();
        workingItems = workingItems.filter((it, idx) => {
          if (it.pot_id) {
            if (seenPotIds.has(it.pot_id)) return false;
            seenPotIds.add(it.pot_id);
            return true;
          }
          if (
            idx !== existingPotIdx &&
            vnNorm(it.raw_name).includes('noi') &&
            tokenOverlapRatio(it.raw_name, refPot.name) >= 0.5
          ) {
            return false;
          }
          return true;
        });
      }
    }

    // 6. Batch embed chỉ cho các món thường (bỏ qua các dòng ăn từ Nồi)
    //    Với hóa đơn (isReceiptRequest): làm sạch hậu tố đóng gói như (KG), (GÓI), (VỈ) trước khi embed/match,
    //    nhưng vẫn giữ nguyên `raw_name` gốc để hiển thị và học alias.
    const matchQueriesPerItem: string[] = workingItems.map((item) => {
      if (item.pot_id && activePotById.has(item.pot_id)) return '';
      return isReceiptRequest
        ? cleanReceiptMatchQuery(item.raw_name)
        : item.raw_name.trim();
    });

    const uniqueNames: string[] = [];
    const normToUniqueIdx = new Map<string, number>();

    for (let i = 0; i < workingItems.length; i++) {
      const item = workingItems[i];
      if (item.pot_id && activePotById.has(item.pot_id)) continue;
      const queryText = matchQueriesPerItem[i];
      const norm = vnNorm(queryText);
      if (norm && !normToUniqueIdx.has(norm)) {
        normToUniqueIdx.set(norm, uniqueNames.length);
        uniqueNames.push(queryText);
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

    // 7. Gọi match_foods() song song cho các món thường
    const tMatch0 = performance.now();
    const matchRowsPerItem: MatchFoodsRpcRow[][] = await Promise.all(
      workingItems.map(async (item, i) => {
        if (item.pot_id && activePotById.has(item.pot_id)) {
          return [];
        }
        const queryText = matchQueriesPerItem[i] || item.raw_name.trim();
        const norm = vnNorm(queryText);
        const idx = normToUniqueIdx.get(norm);
        const vec = idx !== undefined ? embeddingsByIdx[idx] : null;

        const { data, error } = await authedSupabase!.rpc('match_foods', {
          q: queryText,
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

    const candidateFoodIds = new Set<string>();
    for (const rows of matchRowsPerItem) {
      for (const row of rows.slice(0, 3)) {
        candidateFoodIds.add(row.food_id);
      }
    }

    const foodById = new Map<string, FoodNutritionRow>();
    await fetchFoodsByIds(authedSupabase, candidateFoodIds, foodById);

    latencyMatchMs = Math.round(performance.now() - tMatch0);

    // 8. Kiểm tra dự phòng tầng 2 (R2 — phân rã món Việt ghép) CHỈ khi có món ghép rớt dưới T2
    const compositeIndices: number[] = [];
    const decomposeInputs: DecomposeDishInput[] = [];
    for (let i = 0; i < workingItems.length; i++) {
      const item = workingItems[i];
      if (item.pot_id && activePotById.has(item.pot_id)) continue;
      if (shouldDecomposeCompositeDish(item, matchRowsPerItem[i] ?? [], foodById, reqData.match_mode)) {
        compositeIndices.push(i);
        decomposeInputs.push({
          dish_name: item.raw_name,
          ...(item.qty !== undefined ? { qty: item.qty } : {}),
          ...(item.unit !== undefined ? { unit: item.unit } : {}),
          grams: resolveItemGrams(item, portionPrefs, customUnits),
        });
      }
    }

    const decomposedItemsByOrigIdx = new Map<number, ParsedItem[]>();

    if (compositeIndices.length > 0) {
      try {
        const decompRes = await llm.decompose(decomposeInputs, promptCtx);
        latencyLlmMs = (latencyLlmMs ?? 0) + decompRes.latencyMs;
        if (typeof decompRes.promptTokens === 'number') {
          promptTokensForLog = (promptTokensForLog ?? 0) + decompRes.promptTokens;
        }
        if (typeof decompRes.outputTokens === 'number') {
          outputTokensForLog = (outputTokensForLog ?? 0) + decompRes.outputTokens;
        }

        // Ánh xạ mỗi món ghép sang danh sách nguyên liệu phân rã
        const flatDecomp: Array<{
          origIdx: number;
          dishName: string;
          ing: LlmDecomposedIngredient;
        }> = [];

        const usedDishes = new Set<number>();
        for (const origIdx of compositeIndices) {
          const origName = workingItems[origIdx].raw_name;
          const origNorm = vnNorm(origName);
          let matchedDishIdx = decompRes.draft.dishes.findIndex(
            (d, di) => !usedDishes.has(di) && vnNorm(d.dish_name) === origNorm,
          );
          if (matchedDishIdx === -1) {
            matchedDishIdx = decompRes.draft.dishes.findIndex(
              (d, di) =>
                !usedDishes.has(di) &&
                (vnNorm(d.dish_name).includes(origNorm) || origNorm.includes(vnNorm(d.dish_name))),
            );
          }
          if (matchedDishIdx === -1 && decompRes.draft.dishes.length === 1 && compositeIndices.length === 1) {
            matchedDishIdx = 0;
          }
          if (matchedDishIdx >= 0) {
            usedDishes.add(matchedDishIdx);
            for (const ing of decompRes.draft.dishes[matchedDishIdx].ingredients) {
              flatDecomp.push({ origIdx, dishName: origName, ing });
            }
          }
        }

        if (flatDecomp.length > 0) {
          const decompUniqueNames: string[] = [];
          const decompNameIdx = new Map<string, number>();
          for (const entry of flatDecomp) {
            const norm = vnNorm(entry.ing.raw_name);
            if (norm && !decompNameIdx.has(norm)) {
              decompNameIdx.set(norm, decompUniqueNames.length);
              decompUniqueNames.push(entry.ing.raw_name.trim());
            }
          }

          let decompVectors: Array<number[] | null> = decompUniqueNames.map(() => null);
          if (reqData.match_mode === 'hybrid' && decompUniqueNames.length > 0) {
            const embRes = await llm.embed(decompUniqueNames);
            decompVectors = embRes.vectors;
            latencyEmbedMs = (latencyEmbedMs ?? 0) + embRes.latencyMs;
          }

          const tDecompMatch0 = performance.now();
          const decompRpcRows: MatchFoodsRpcRow[][] = await Promise.all(
            flatDecomp.map(async (entry) => {
              const norm = vnNorm(entry.ing.raw_name);
              const uIdx = decompNameIdx.get(norm);
              const vec = uIdx !== undefined ? decompVectors[uIdx] : null;
              const { data, error } = await authedSupabase!.rpc('match_foods', {
                q: entry.ing.raw_name,
                q_emb: vec ? formatPgvector(vec) : null,
                p_state: entry.ing.state === 'na' ? null : entry.ing.state,
                p_mode: reqData.match_mode,
                p_k: 5,
              });
              if (error) {
                throw new HttpError(
                  500,
                  'MATCH_RPC_FAILED',
                  `match_foods (decompose) thất bại cho "${entry.ing.raw_name}": ${error.message}`,
                );
              }
              return (data ?? []) as MatchFoodsRpcRow[];
            }),
          );

          const decompFoodIds = new Set<string>();
          for (const rows of decompRpcRows) {
            for (const row of rows.slice(0, 3)) {
              decompFoodIds.add(row.food_id);
            }
          }
          await fetchFoodsByIds(authedSupabase, decompFoodIds, foodById);
          latencyMatchMs = (latencyMatchMs ?? 0) + Math.round(performance.now() - tDecompMatch0);

          for (let j = 0; j < flatDecomp.length; j++) {
            const entry = flatDecomp[j];
            const parsedDecompItem = buildFoodParsedItem({
              raw_name: entry.ing.raw_name,
              grams: round1(entry.ing.grams),
              state: entry.ing.state,
              confidence: entry.ing.confidence,
              estimated_per_100g: entry.ing.estimated_per_100g,
              rpcRows: decompRpcRows[j] ?? [],
              foodById,
              matchMode: reqData.match_mode,
              extraFlags: ['decomposed'],
              decomposedFrom: entry.dishName,
            });
            const list = decomposedItemsByOrigIdx.get(entry.origIdx) ?? [];
            list.push(parsedDecompItem);
            decomposedItemsByOrigIdx.set(entry.origIdx, list);
          }
        }
      } catch (decompErr) {
        // Nếu phân rã tầng 2 gặp lỗi -> giữ dự phòng tầng 3 (ai_estimate) để không làm hỏng request
        console.warn(
          '[parse] Tier-2 composite decomposition failed, falling back to tier-3:',
          decompErr instanceof Error ? decompErr.message : String(decompErr),
        );
      }
    }

    // 9. Ghép danh sách ParsedItem cuối cùng + đồng bộ pot_ref + tính dinh dưỡng tất định
    const parsedItems: ParsedItem[] = [];
    let resolvedPotRef: PotRef | undefined;
    let fallbackQuestion: string | undefined;

    for (let idx = 0; idx < workingItems.length; idx++) {
      const draftItem = workingItems[idx];

      // 9a. Dòng ăn từ Nồi
      if (draftItem.pot_id && activePotById.has(draftItem.pot_id)) {
        const pot = activePotById.get(draftItem.pot_id)!;
        const { parsedItem, potRef, fallbackQuestion: potQ } = buildPotParsedItem(
          draftItem,
          pot,
          draft.pot_ref,
        );
        parsedItems.push(parsedItem);
        if (!resolvedPotRef) {
          resolvedPotRef = potRef;
        }
        if (potQ && !fallbackQuestion) {
          fallbackQuestion = potQ;
        }
        continue;
      }

      // 9b. Món ghép đã phân rã ở tầng 2 (R2)
      const decomposedList = decomposedItemsByOrigIdx.get(idx);
      if (decomposedList && decomposedList.length > 0) {
        parsedItems.push(...decomposedList);
        continue;
      }

      // 9c. Món DB chuẩn hoặc tầng 1 (khớp mờ) / tầng 3 (ai_estimate)
      const grams = resolveItemGrams(draftItem, portionPrefs, customUnits);
      parsedItems.push(
        buildFoodParsedItem({
          raw_name: draftItem.raw_name,
          qty: draftItem.qty,
          unit: draftItem.unit,
          grams,
          state: draftItem.state,
          confidence: draftItem.confidence,
          estimated_per_100g: draftItem.estimated_per_100g,
          rpcRows: matchRowsPerItem[idx] ?? [],
          foodById,
          matchMode: reqData.match_mode,
          isReceipt: isReceiptRequest,
        }),
      );
    }

    // 10. Gợi ý dầu ăn (R1b) khi intent === 'cook' mà chưa có dầu/mỡ và kiểu nấu !== 'luoc'
    const finalIntent = isReceiptRequest
      ? 'purchase'
      : resolvedPotRef
      ? 'eat_from_pot'
      : draft.intent;
    const inferredMethod = inferCookingMethodFromText(
      draft.transcript ?? reqData.input.text,
    );
    const effectiveCookingMethod: CookingMethod | undefined =
      finalIntent === 'cook'
        ? draft.cooking_method && draft.cooking_method !== 'other'
          ? draft.cooking_method
          : (inferredMethod ?? draft.cooking_method ?? 'other')
        : undefined;

    if (
      finalIntent === 'cook' &&
      effectiveCookingMethod !== 'luoc' &&
      !hasOilItem(parsedItems)
    ) {
      const suggestedOilG = suggestOilGrams(effectiveCookingMethod, defaultOilG);
      if (suggestedOilG > 0) {
        const tOil0 = performance.now();
        const oilItem = await buildOilSuggestionItem(authedSupabase, suggestedOilG);
        latencyMatchMs = (latencyMatchMs ?? 0) + Math.round(performance.now() - tOil0);
        if (oilItem) {
          parsedItems.push(oilItem);
        }
      }
    }

    const receiptEmptyQuestion =
      isReceiptRequest && parsedItems.length === 0
        ? 'Không đọc được dòng thực phẩm nào trên hóa đơn/tem cân. Bạn chụp rõ hơn phần danh sách món giúp mình nhé?'
        : undefined;
    const finalQuestion = draft.question ?? fallbackQuestion ?? receiptEmptyQuestion;
    const finalStoreDetected = isReceiptRequest
      ? (draft.store_detected ?? 'other')
      : draft.store_detected;
    const finalPotName =
      finalIntent === 'cook'
        ? (draft.pot_name?.trim() ||
          parsedItems
            .filter((it) => !it.flags.includes('oil_suggestion'))
            .slice(0, 2)
            .map((it) => it.raw_name)
            .join(' & ') ||
          'Nồi món mới')
        : undefined;

    const latencyTotalMs = Math.round(performance.now() - tTotal0);

    const responsePayload: ParseResponse = {
      request_id: requestId,
      transcript: draft.transcript ?? reqData.input.text?.trim(),
      intent: finalIntent,
      ...(effectiveCookingMethod ? { cooking_method: effectiveCookingMethod } : {}),
      ...(finalPotName ? { pot_name: finalPotName } : {}),
      ...(finalIntent === 'cook' && draft.planned_servings
        ? { planned_servings: draft.planned_servings }
        : {}),
      items: parsedItems,
      ...(draft.label ? { label: draft.label } : {}),
      ...(resolvedPotRef ? { pot_ref: resolvedPotRef } : {}),
      ...(finalStoreDetected ? { store_detected: finalStoreDetected } : {}),
      ...(finalQuestion ? { questions: [finalQuestion] } : {}),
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

    // 11. Ghi log ai_calls + lưu idempotency_keys song song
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

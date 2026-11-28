import {
  MatchRequestSchema,
  type MatchCandidate,
  type MatchQueryResult,
  type MatchResponse,
} from '../_shared/contracts/schemas/parse.ts';
import type { FoodSource, FoodState } from '../_shared/contracts/schemas/domain.ts';
import { createLlmProvider } from '../_shared/llm/index.ts';
import {
  CORS_HEADERS,
  HttpError,
  createAuthedSupabaseClient,
  errorResponse,
  formatPgvector,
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

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST /functions/v1/match');
  }

  const tTotal0 = performance.now();

  try {
    const { supabase } = await createAuthedSupabaseClient(req);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      throw new HttpError(400, 'INVALID_JSON', 'Body không phải JSON hợp lệ');
    }

    const parsed = MatchRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Dữ liệu đầu vào không hợp lệ', parsed.error.issues);
    }

    const { queries, mode, state, states, k } = parsed.data;
    if (states && states.length !== queries.length) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'Độ dài mảng states phải khớp với queries',
      );
    }

    let vectors: Array<number[] | null> = queries.map(() => null);
    let embedMs = 0;

    if (mode === 'hybrid') {
      const llm = createLlmProvider();
      const embedResult = await llm.embed(queries);
      vectors = embedResult.vectors;
      embedMs = embedResult.latencyMs;
    }

    const tMatch0 = performance.now();
    const results: MatchQueryResult[] = await Promise.all(
      queries.map(async (query, idx) => {
        const qState = states ? states[idx] : (state ?? null);
        const vec = vectors[idx];
        const qT0 = performance.now();

        const { data, error } = await supabase.rpc('match_foods', {
          q: query,
          q_emb: vec ? formatPgvector(vec) : null,
          p_state: qState,
          p_mode: mode,
          p_k: k,
        });

        const qLatency = Math.round(performance.now() - qT0);
        if (error) {
          throw new HttpError(
            500,
            'MATCH_RPC_FAILED',
            `match_foods thất bại cho "${query}": ${error.message}`,
          );
        }

        const rows = (data ?? []) as MatchFoodsRpcRow[];
        const candidates: MatchCandidate[] = rows.map((row) => ({
          food_id: row.food_id,
          name_vi: row.name_vi,
          state: row.state,
          source: row.source,
          confidence: Number(row.confidence),
          in_pantry: Boolean(row.in_pantry),
          is_custom: Boolean(row.is_custom),
          score: Number(row.score),
          trgm_sim: Number(row.trgm_sim),
          vec_dist: row.vec_dist === null || row.vec_dist === undefined ? null : Number(row.vec_dist),
        }));

        return {
          query,
          state: qState ?? null,
          candidates,
          latency_ms: qLatency,
        };
      }),
    );

    const matchMs = Math.round(performance.now() - tMatch0);
    const totalMs = Math.round(performance.now() - tTotal0);

    const response: MatchResponse = {
      mode,
      results,
      meta: {
        embed_ms: embedMs,
        match_ms: matchMs,
        total_ms: totalMs,
      },
    };

    return jsonResponse(response, 200);
  } catch (err) {
    if (err instanceof HttpError) {
      return errorResponse(err.status, err.code, err.message, err.details);
    }
    console.error('[match] Unhandled error:', err);
    return errorResponse(
      500,
      'INTERNAL_ERROR',
      err instanceof Error ? err.message : 'Lỗi nội bộ máy chủ',
    );
  }
});

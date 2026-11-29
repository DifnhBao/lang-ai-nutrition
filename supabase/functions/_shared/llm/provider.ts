import type {
  LlmDecomposeDraft,
  LlmRawDraft,
  ParseHint,
  ParseRequest,
} from '../contracts/schemas/parse.ts';

export interface ActivePotContext {
  id: string;
  name: string;
  total_cooked_grams?: number | null;
  planned_servings?: number | null;
  consumed_fraction?: number;
}

export interface PromptContext {
  clientTime: string;
  tz: string;
  hint: ParseHint;
  portionPrefs: Record<string, number>;
  defaultOilG: number;
  pantryNames: string[];
  activePots: ActivePotContext[];
}

export interface DecomposeDishInput {
  dish_name: string;
  qty?: number;
  unit?: string;
  grams: number;
}

export interface LlmParseResult {
  draft: LlmRawDraft;
  model: string;
  escalated: boolean;
  promptTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

export interface LlmDecomposeResult {
  draft: LlmDecomposeDraft;
  model: string;
  promptTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

export interface LlmEmbedResult {
  vectors: number[][];
  latencyMs: number;
}

export interface LlmProvider {
  readonly name: string;
  parse(input: ParseRequest['input'], ctx: PromptContext): Promise<LlmParseResult>;
  decompose(dishes: DecomposeDishInput[], ctx: PromptContext): Promise<LlmDecomposeResult>;
  embed(texts: string[]): Promise<LlmEmbedResult>;
}

/**
 * Chuẩn hóa vector theo chuẩn L2 (khớp với tools/ingest/common.py::l2_normalize).
 * Bắt buộc áp dụng sau khi cắt Matryoshka về EMBED_DIM (768 chiều).
 */
export function l2Normalize(values: ReadonlyArray<number>): number[] {
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    throw new Error('Cannot L2-normalize a zero or non-finite vector');
  }
  return values.map((v) => v / norm);
}

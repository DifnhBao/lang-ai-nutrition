// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
import { z } from 'zod';
import {
  CookingMethodSchema,
  FoodSourceSchema,
  FoodStateSchema,
  ItemFlagSchema,
} from './domain.ts';

export const ParseInputKindSchema = z.enum(['text', 'audio', 'image']);
export type ParseInputKind = z.infer<typeof ParseInputKindSchema>;

export const ParseHintSchema = z.enum([
  'auto',
  'meal',
  'purchase',
  'cook',
  'label',
  'receipt',
]);
export type ParseHint = z.infer<typeof ParseHintSchema>;

export const ParseIntentSchema = z.enum([
  'meal',
  'purchase',
  'cook',
  'eat_from_pot',
  'label',
]);
export type ParseIntent = z.infer<typeof ParseIntentSchema>;

export const MatchModeSchema = z.enum(['hybrid', 'trgm_only']);
export type MatchMode = z.infer<typeof MatchModeSchema>;

export const ParseInputSchema = z
  .object({
    kind: ParseInputKindSchema,
    text: z.string().min(1).max(2000).optional(),
    media_b64: z.string().min(1).optional(),
    mime: z
      .enum(['audio/mp4', 'audio/m4a', 'audio/aac', 'image/jpeg', 'image/png', 'image/webp'])
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.kind === 'text' && !val.text?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'input.text is required when kind is text',
        path: ['text'],
      });
    }
    if ((val.kind === 'audio' || val.kind === 'image') && (!val.media_b64 || !val.mime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'input.media_b64 and input.mime are required for audio/image',
        path: ['media_b64'],
      });
    }
  });
export type ParseInput = z.infer<typeof ParseInputSchema>;

export const ParseRequestSchema = z.object({
  input: ParseInputSchema,
  hint: ParseHintSchema.default('auto'),
  client_time: z.string().min(1),
  tz: z.string().default('Asia/Ho_Chi_Minh'),
  match_mode: MatchModeSchema.default('hybrid'),
});
export type ParseRequest = z.infer<typeof ParseRequestSchema>;

export const NutritionMacrosSchema = z.object({
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carb_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
});
export type NutritionMacros = z.infer<typeof NutritionMacrosSchema>;

export const FoodCandidatePer100gSchema = NutritionMacrosSchema.extend({
  edible_ratio: z.number().gt(0).lte(1),
  cooked_yield_factor: z.number().positive().nullable().optional(),
});
export type FoodCandidatePer100g = z.infer<typeof FoodCandidatePer100gSchema>;

export const FoodCandidateSchema = z.object({
  food_id: z.string().uuid(),
  name_vi: z.string().min(1),
  state: FoodStateSchema,
  source: FoodSourceSchema,
  score: z.number(),
  in_pantry: z.boolean(),
  is_custom: z.boolean(),
  cooked_yield_factor: z.number().positive().nullable().optional(),
  per_100g: FoodCandidatePer100gSchema,
});
export type FoodCandidate = z.infer<typeof FoodCandidateSchema>;

export const ParsedItemSchema = z.object({
  raw_name: z.string().min(1),
  qty: z.number().positive().optional(),
  unit: z.string().min(1).optional(),
  grams: z.number().nonnegative(),
  portion_fraction: z.number().positive().optional(),
  state: FoodStateSchema,
  confidence: z.number().min(0).max(1),
  decomposed_from: z.string().min(1).optional(),
  match: z.object({
    food_id: z.string().uuid().optional(),
    pot_id: z.string().uuid().optional(),
    candidates: z.array(FoodCandidateSchema),
  }),
  nutrition: NutritionMacrosSchema,
  flags: z.array(ItemFlagSchema),
});
export type ParsedItem = z.infer<typeof ParsedItemSchema>;

export const LabelReadingSchema = z.object({
  product_name: z.string().min(1),
  brand: z.string().optional(),
  basis: z.enum(['per_100g', 'per_serving']),
  serving_size_g: z.number().positive().optional(),
  serving_label: z.string().optional(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carb_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});
export type LabelReading = z.infer<typeof LabelReadingSchema>;

export const PotRefSchema = z.object({
  pot_id: z.string().uuid(),
  pot_name: z.string().min(1),
  fraction: z.number().positive().optional(),
  cooked_grams: z.number().positive().optional(),
});
export type PotRef = z.infer<typeof PotRefSchema>;

export const ParseMetaSchema = z.object({
  model: z.string().min(1),
  escalated: z.boolean(),
  latency_ms: z.object({
    llm: z.number().nonnegative(),
    embed: z.number().nonnegative(),
    match: z.number().nonnegative(),
    total: z.number().nonnegative(),
  }),
});
export type ParseMeta = z.infer<typeof ParseMetaSchema>;

export const ParseResponseSchema = z.object({
  request_id: z.string().uuid(),
  transcript: z.string().optional(),
  intent: ParseIntentSchema,
  cooking_method: CookingMethodSchema.optional(),
  pot_name: z.string().min(1).optional(),
  planned_servings: z.number().positive().optional(),
  items: z.array(ParsedItemSchema),
  label: LabelReadingSchema.optional(),
  pot_ref: PotRefSchema.optional(),
  store_detected: z.enum(['bhx', 'maxidi', 'other']).optional(),
  questions: z.array(z.string().min(1)).max(1).optional(),
  meta: ParseMetaSchema,
});
export type ParseResponse = z.infer<typeof ParseResponseSchema>;

export const LlmDraftItemSchema = z.object({
  raw_name: z.string().min(1),
  qty: z.number().positive().optional(),
  unit: z.string().min(1).optional(),
  grams: z.number().nonnegative(),
  state: FoodStateSchema,
  confidence: z.number().min(0).max(1),
  is_composite_dish: z.boolean().optional(),
  pot_id: z.string().uuid().optional(),
  portion_fraction: z.number().positive().optional(),
  estimated_per_100g: NutritionMacrosSchema.optional(),
});
export type LlmDraftItem = z.infer<typeof LlmDraftItemSchema>;

export const LlmRawDraftSchema = z.object({
  transcript: z.string().optional(),
  intent: ParseIntentSchema,
  cooking_method: CookingMethodSchema.optional(),
  pot_name: z.string().min(1).optional(),
  planned_servings: z.number().positive().optional(),
  store_detected: z.enum(['bhx', 'maxidi', 'other']).optional(),
  items: z.array(LlmDraftItemSchema).default([]),
  label: LabelReadingSchema.optional(),
  pot_ref: PotRefSchema.optional(),
  question: z.string().min(1).optional(),
});
export type LlmRawDraft = z.infer<typeof LlmRawDraftSchema>;

export const LlmDecomposedIngredientSchema = z.object({
  raw_name: z.string().min(1),
  grams: z.number().positive(),
  state: FoodStateSchema,
  confidence: z.number().min(0).max(1),
  estimated_per_100g: NutritionMacrosSchema.optional(),
});
export type LlmDecomposedIngredient = z.infer<typeof LlmDecomposedIngredientSchema>;

export const LlmDecomposedDishSchema = z.object({
  dish_name: z.string().min(1),
  ingredients: z.array(LlmDecomposedIngredientSchema).min(1),
});
export type LlmDecomposedDish = z.infer<typeof LlmDecomposedDishSchema>;

export const LlmDecomposeDraftSchema = z.object({
  dishes: z.array(LlmDecomposedDishSchema),
});
export type LlmDecomposeDraft = z.infer<typeof LlmDecomposeDraftSchema>;

export const MatchRequestSchema = z.object({
  queries: z.array(z.string().min(1)).min(1).max(100),
  mode: MatchModeSchema.default('hybrid'),
  state: FoodStateSchema.nullable().optional(),
  states: z.array(FoodStateSchema.nullable()).optional(),
  k: z.number().int().min(1).max(20).default(5),
});
export type MatchRequest = z.infer<typeof MatchRequestSchema>;

export const MatchCandidateSchema = z.object({
  food_id: z.string().uuid(),
  name_vi: z.string().min(1),
  state: FoodStateSchema,
  source: FoodSourceSchema,
  confidence: z.number().min(0).max(1),
  in_pantry: z.boolean(),
  is_custom: z.boolean(),
  score: z.number(),
  trgm_sim: z.number(),
  vec_dist: z.number().nullable(),
});
export type MatchCandidate = z.infer<typeof MatchCandidateSchema>;

export const MatchQueryResultSchema = z.object({
  query: z.string(),
  state: FoodStateSchema.nullable(),
  candidates: z.array(MatchCandidateSchema),
  latency_ms: z.number().nonnegative(),
});
export type MatchQueryResult = z.infer<typeof MatchQueryResultSchema>;

export const MatchResponseSchema = z.object({
  mode: MatchModeSchema,
  results: z.array(MatchQueryResultSchema),
  meta: z.object({
    embed_ms: z.number().nonnegative(),
    match_ms: z.number().nonnegative(),
    total_ms: z.number().nonnegative(),
  }),
});
export type MatchResponse = z.infer<typeof MatchResponseSchema>;

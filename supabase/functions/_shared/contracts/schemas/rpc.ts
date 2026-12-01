// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
import { z } from 'zod';
import {
  CookingMethodSchema,
  FoodKindSchema,
  FoodSourceSchema,
  FoodStateSchema,
  ItemFlagSchema,
  MealInputKindSchema,
  MealSlotSchema,
  PantryStoreSchema,
} from './domain.ts';

export const CommitMealItemInputSchema = z.object({
  food_id: z.string().uuid().nullable().optional(),
  pot_id: z.string().uuid().nullable().optional(),
  display_name: z.string().min(1),
  raw_name: z.string().min(1).nullable().optional(),
  state: FoodStateSchema.default('cooked'),
  grams: z.number().positive().nullable().optional(),
  portion_fraction: z.number().positive().nullable().optional(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carb_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
  source: FoodSourceSchema,
  confidence: z.number().min(0).max(1).default(1),
  flags: z.array(ItemFlagSchema).default([]),
});
export type CommitMealItemInput = z.infer<typeof CommitMealItemInputSchema>;

export const CommitMealPayloadSchema = z.object({
  p_client_id: z.string().uuid(),
  p_eaten_at: z.string().min(1),
  p_meal_slot: MealSlotSchema.nullable().optional(),
  p_input_kind: MealInputKindSchema,
  p_transcript: z.string().nullable().optional(),
  p_was_edited: z.boolean().default(false),
  p_items: z.array(CommitMealItemInputSchema).min(1),
});
export type CommitMealPayload = z.infer<typeof CommitMealPayloadSchema>;

export const CommitPotIngredientInputSchema = z.object({
  food_id: z.string().uuid().nullable().optional(),
  display_name: z.string().min(1),
  raw_name: z.string().min(1).nullable().optional(),
  raw_grams: z.number().positive(),
  edible_grams: z.number().positive(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carb_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
  is_oil_suggestion: z.boolean().default(false),
  oil_edited: z.boolean().optional(),
  source: FoodSourceSchema,
  confidence: z.number().min(0).max(1).default(1),
});
export type CommitPotIngredientInput = z.infer<typeof CommitPotIngredientInputSchema>;

export const CommitPotPayloadSchema = z.object({
  p_client_id: z.string().uuid(),
  p_name: z.string().min(1),
  p_cooking_method: CookingMethodSchema.nullable().optional(),
  p_total_cooked_grams: z.number().positive().nullable().optional(),
  p_planned_servings: z.number().positive().nullable().optional(),
  p_ingredients: z.array(CommitPotIngredientInputSchema).min(1),
});
export type CommitPotPayload = z.infer<typeof CommitPotPayloadSchema>;

export const CommitPotResultSchema = z.object({
  pot_id: z.string().uuid(),
  deduplicated: z.boolean(),
  total_raw_grams: z.number().nonnegative(),
  total_kcal: z.number().nonnegative(),
  total_protein_g: z.number().nonnegative(),
  total_carb_g: z.number().nonnegative(),
  total_fat_g: z.number().nonnegative(),
  ingredient_count: z.number().int().nonnegative().optional(),
  default_oil_updated: z.boolean().optional(),
  new_default_oil_g: z.number().nonnegative().nullable().optional(),
});
export type CommitPotResult = z.infer<typeof CommitPotResultSchema>;

// Mỗi dòng nguyên liệu trong hóa đơn mang một client_id (UUID) riêng
// để không bị đụng unique (user_id, client_id) trên bảng pantry_items.
export const CommitPantryItemInputSchema = z.object({
  client_id: z.string().uuid(),
  food_id: z.string().uuid(),
  raw_label: z.string().nullable().optional(),
  purchased_grams: z.number().positive().nullable().optional(),
  purchased_at: z.string().nullable().optional(),
  learn_receipt_alias: z.boolean().default(false),
});
export type CommitPantryItemInput = z.infer<typeof CommitPantryItemInputSchema>;

export const CommitPantryPayloadSchema = z.object({
  p_store: PantryStoreSchema.nullable().optional(),
  p_items: z.array(CommitPantryItemInputSchema).min(1),
});
export type CommitPantryPayload = z.infer<typeof CommitPantryPayloadSchema>;

export const CommitPantryResultSchema = z.object({
  inserted_count: z.number().int().nonnegative(),
  deduplicated_count: z.number().int().nonnegative(),
  aliases_learned: z.number().int().nonnegative(),
  pantry_item_ids: z.array(z.string().uuid()).optional(),
});
export type CommitPantryResult = z.infer<typeof CommitPantryResultSchema>;

export const CommitCustomFoodInputSchema = z.object({
  name_vi: z.string().min(1),
  kind: FoodKindSchema.default('packaged'),
  state: FoodStateSchema.default('na'),
  kcal_per_100g: z.number().nonnegative(),
  protein_per_100g: z.number().nonnegative(),
  carb_per_100g: z.number().nonnegative(),
  fat_per_100g: z.number().nonnegative(),
  fiber_per_100g: z.number().nonnegative().default(0),
  edible_ratio: z.number().gt(0).lte(1).default(1),
  cooked_yield_factor: z.number().positive().nullable().optional(),
  brand: z.string().nullable().optional(),
  serving_size_g: z.number().positive().nullable().optional(),
  serving_label: z.string().nullable().optional(),
  source: FoodSourceSchema.default('label'),
  confidence: z.number().min(0).max(1).default(1),
});
export type CommitCustomFoodInput = z.infer<typeof CommitCustomFoodInputSchema>;

export const CommitCustomFoodPayloadSchema = z.object({
  p_client_id: z.string().uuid(),
  p_food: CommitCustomFoodInputSchema,
});
export type CommitCustomFoodPayload = z.infer<typeof CommitCustomFoodPayloadSchema>;

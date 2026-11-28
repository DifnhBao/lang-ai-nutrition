// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
import { z } from 'zod';

export const SexSchema = z.enum(['male', 'female']);
export type Sex = z.infer<typeof SexSchema>;

export const ActivityLevelSchema = z.enum([
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
]);
export type ActivityLevel = z.infer<typeof ActivityLevelSchema>;

export const GoalDirectionSchema = z.enum(['gain', 'maintain', 'lose']);
export type GoalDirection = z.infer<typeof GoalDirectionSchema>;

export const PortionPrefsSchema = z
  .object({
    bat_com_g: z.number().positive().default(180),
  })
  .catchall(z.number().positive());
export type PortionPrefs = z.infer<typeof PortionPrefsSchema>;

export const ProfileSchema = z.object({
  user_id: z.string().uuid(),
  display_name: z.string().nullable().optional(),
  sex: SexSchema.nullable().optional(),
  birth_year: z.number().int().min(1930).max(2020).nullable().optional(),
  height_cm: z.number().positive().nullable().optional(),
  weight_kg: z.number().positive().nullable().optional(),
  activity_level: ActivityLevelSchema.nullable().optional(),
  goal_direction: GoalDirectionSchema.default('gain'),
  target_kcal: z.number().int().nonnegative().default(2500),
  target_protein_g: z.number().int().nonnegative().default(140),
  target_carb_g: z.number().int().nonnegative().default(320),
  target_fat_g: z.number().int().nonnegative().default(70),
  target_overridden: z.boolean().default(false),
  portion_prefs: PortionPrefsSchema.default({ bat_com_g: 180 }),
  default_oil_g: z.number().nonnegative().default(10),
  reminder_times: z.array(z.string()).default(['07:30', '12:00', '18:30']),
  tz: z.string().default('Asia/Ho_Chi_Minh'),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const FoodKindSchema = z.enum(['ingredient', 'dish', 'packaged']);
export type FoodKind = z.infer<typeof FoodKindSchema>;

export const FoodStateSchema = z.enum(['raw', 'cooked', 'na']);
export type FoodState = z.infer<typeof FoodStateSchema>;

export const FoodSourceSchema = z.enum([
  'vn_fct',
  'usda',
  'label',
  'ai_estimate',
  'user',
]);
export type FoodSource = z.infer<typeof FoodSourceSchema>;

export const FoodSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid().nullable(),
  name_vi: z.string().min(1),
  name_norm: z.string().optional(),
  kind: FoodKindSchema.default('ingredient'),
  state: FoodStateSchema.default('raw'),
  kcal_per_100g: z.number().nonnegative(),
  protein_per_100g: z.number().nonnegative(),
  carb_per_100g: z.number().nonnegative(),
  fat_per_100g: z.number().nonnegative(),
  fiber_per_100g: z.number().nonnegative().default(0),
  edible_ratio: z.number().gt(0).lte(1).default(1),
  cooked_yield_factor: z.number().positive().nullable().optional(),
  raw_food_id: z.string().uuid().nullable().optional(),
  brand: z.string().nullable().optional(),
  serving_size_g: z.number().positive().nullable().optional(),
  serving_label: z.string().nullable().optional(),
  source: FoodSourceSchema,
  source_ref: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).default(1),
  verified: z.boolean().default(false),
  client_id: z.string().uuid().nullable().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type Food = z.infer<typeof FoodSchema>;

export const FoodAliasKindSchema = z.enum([
  'canonical',
  'synonym',
  'regional',
  'receipt_abbrev',
]);
export type FoodAliasKind = z.infer<typeof FoodAliasKindSchema>;

export const ReceiptStoreSchema = z.enum(['bhx', 'maxidi']);
export type ReceiptStore = z.infer<typeof ReceiptStoreSchema>;

export const PantryStoreSchema = z.enum(['bhx', 'maxidi', 'market', 'other']);
export type PantryStore = z.infer<typeof PantryStoreSchema>;

export const FoodAliasSchema = z.object({
  id: z.string().uuid(),
  food_id: z.string().uuid(),
  owner_id: z.string().uuid().nullable(),
  alias: z.string().min(1),
  alias_norm: z.string().optional(),
  kind: FoodAliasKindSchema.default('synonym'),
  store: ReceiptStoreSchema.nullable().optional(),
  created_at: z.string().optional(),
});
export type FoodAlias = z.infer<typeof FoodAliasSchema>;

export const PortionUnitSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid().nullable(),
  food_id: z.string().uuid().nullable(),
  unit_name: z.string().min(1),
  unit_norm: z.string().optional(),
  grams: z.number().positive(),
});
export type PortionUnit = z.infer<typeof PortionUnitSchema>;

export const PantryItemSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  food_id: z.string().uuid(),
  raw_label: z.string().nullable().optional(),
  purchased_grams: z.number().positive().nullable().optional(),
  store: PantryStoreSchema.nullable().optional(),
  purchased_at: z.string(),
  archived: z.boolean().default(false),
  client_id: z.string().uuid(),
  created_at: z.string().optional(),
});
export type PantryItem = z.infer<typeof PantryItemSchema>;

export const CookingMethodSchema = z.enum([
  'kho',
  'xao',
  'chien',
  'luoc',
  'canh',
  'nuong',
  'other',
]);
export type CookingMethod = z.infer<typeof CookingMethodSchema>;

export const PotStatusSchema = z.enum(['active', 'finished']);
export type PotStatus = z.infer<typeof PotStatusSchema>;

export const PotSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  name: z.string().min(1),
  cooking_method: CookingMethodSchema.nullable().optional(),
  total_raw_grams: z.number().nonnegative().default(0),
  total_cooked_grams: z.number().positive().nullable().optional(),
  planned_servings: z.number().positive().nullable().optional(),
  consumed_fraction: z.number().nonnegative().default(0),
  total_kcal: z.number().nonnegative(),
  total_protein_g: z.number().nonnegative(),
  total_carb_g: z.number().nonnegative(),
  total_fat_g: z.number().nonnegative(),
  status: PotStatusSchema.default('active'),
  cooked_at: z.string(),
  client_id: z.string().uuid(),
  created_at: z.string().optional(),
});
export type Pot = z.infer<typeof PotSchema>;

export const PotIngredientSchema = z.object({
  id: z.string().uuid(),
  pot_id: z.string().uuid(),
  food_id: z.string().uuid().nullable().optional(),
  display_name: z.string().min(1),
  raw_grams: z.number().positive(),
  edible_grams: z.number().positive(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carb_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
  is_oil_suggestion: z.boolean().default(false),
  source: FoodSourceSchema,
  confidence: z.number().min(0).max(1).default(1),
});
export type PotIngredient = z.infer<typeof PotIngredientSchema>;

export const MealSlotSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
export type MealSlot = z.infer<typeof MealSlotSchema>;

export const MealInputKindSchema = z.enum([
  'text',
  'audio',
  'image',
  'quick_repeat',
  'pot',
]);
export type MealInputKind = z.infer<typeof MealInputKindSchema>;

export const ItemFlagSchema = z.enum([
  'ai_estimate',
  'label_read',
  'low_confidence',
  'oil_suggestion',
  'decomposed',
]);
export type ItemFlag = z.infer<typeof ItemFlagSchema>;

export const MealLogSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  eaten_at: z.string(),
  meal_slot: MealSlotSchema.nullable().optional(),
  input_kind: MealInputKindSchema,
  transcript: z.string().nullable().optional(),
  total_kcal: z.number().nonnegative().default(0),
  total_protein_g: z.number().nonnegative().default(0),
  total_carb_g: z.number().nonnegative().default(0),
  total_fat_g: z.number().nonnegative().default(0),
  was_edited: z.boolean().default(false),
  client_id: z.string().uuid(),
  created_at: z.string().optional(),
});
export type MealLog = z.infer<typeof MealLogSchema>;

export const MealLogItemSchema = z.object({
  id: z.string().uuid(),
  meal_log_id: z.string().uuid(),
  food_id: z.string().uuid().nullable().optional(),
  pot_id: z.string().uuid().nullable().optional(),
  display_name: z.string().min(1),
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
export type MealLogItem = z.infer<typeof MealLogItemSchema>;

export const EvalSampleKindSchema = z.enum([
  'text',
  'audio',
  'image_label',
  'image_receipt',
]);
export type EvalSampleKind = z.infer<typeof EvalSampleKindSchema>;

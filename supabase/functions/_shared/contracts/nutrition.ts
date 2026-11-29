// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
import type {
  ActivityLevel,
  CookingMethod,
  FoodState,
  GoalDirection,
  Sex,
} from './schemas/domain.ts';
import type { LabelReading, NutritionMacros } from './schemas/parse.ts';

export interface FoodNutritionInput {
  state: FoodState;
  kcal_per_100g: number;
  protein_per_100g: number;
  carb_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g?: number;
  edible_ratio?: number;
  cooked_yield_factor?: number | null;
}

export interface CalcNutritionOptions {
  /** Trạng thái thực tế người dùng cân/nhập (mặc định bằng trạng thái của bản ghi food) */
  inputState?: FoodState;
  /** Có áp dụng edible_ratio (phần ăn được) hay không. Mặc định true khi input là raw */
  applyEdibleRatio?: boolean;
}

export interface CalculatedNutrition extends NutritionMacros {
  fiber_g: number;
  edible_grams: number;
  effective_grams: number;
  yield_conversion_applied: boolean;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Tính dinh dưỡng tất định từ thông số /100g phần ăn được trong DB.
 * - edible_ratio: tỷ lệ phần ăn được (0 < r <= 1), áp dụng khi khối lượng đầu vào còn vỏ/xương.
 * - cooked_yield_factor = khối lượng chín / khối lượng sống (vd: cơm ~2.5, ức gà luộc ~0.75).
 */
export function calcNutritionForGrams(
  food: FoodNutritionInput,
  grams: number,
  options: CalcNutritionOptions = {},
): CalculatedNutrition {
  if (!Number.isFinite(grams) || grams < 0) {
    throw new Error(`grams must be a non-negative finite number, got ${grams}`);
  }

  const edibleRatio = food.edible_ratio ?? 1;
  if (edibleRatio <= 0 || edibleRatio > 1) {
    throw new Error(`edible_ratio must be in (0, 1], got ${edibleRatio}`);
  }

  const inputState = options.inputState ?? food.state;
  const applyEdible =
    options.applyEdibleRatio ?? (inputState === 'raw' && food.state === 'raw');

  let edibleGrams = applyEdible ? grams * edibleRatio : grams;
  let effectiveGrams = edibleGrams;
  let yieldConversionApplied = false;

  const yieldFactor = food.cooked_yield_factor ?? null;
  if (
    yieldFactor !== null &&
    yieldFactor > 0 &&
    inputState !== 'na' &&
    food.state !== 'na' &&
    inputState !== food.state
  ) {
    if (food.state === 'raw' && inputState === 'cooked') {
      // Bản ghi DB là sống, người dùng cân/ăn phần chín -> quy ngược về gram sống tương đương
      effectiveGrams = edibleGrams / yieldFactor;
      yieldConversionApplied = true;
    } else if (food.state === 'cooked' && inputState === 'raw') {
      // Bản ghi DB là chín, người dùng cân phần sống -> áp edible_ratio rồi nhân hệ số chín
      edibleGrams = (options.applyEdibleRatio ?? true) ? grams * edibleRatio : grams;
      effectiveGrams = edibleGrams * yieldFactor;
      yieldConversionApplied = true;
    }
  }

  const factor = effectiveGrams / 100;

  return {
    kcal: round1(food.kcal_per_100g * factor),
    protein_g: round1(food.protein_per_100g * factor),
    carb_g: round1(food.carb_per_100g * factor),
    fat_g: round1(food.fat_per_100g * factor),
    fiber_g: round1((food.fiber_per_100g ?? 0) * factor),
    edible_grams: round2(edibleGrams),
    effective_grams: round2(effectiveGrams),
    yield_conversion_applied: yieldConversionApplied,
  };
}

export interface PotIngredientSummary extends NutritionMacros {
  raw_grams: number;
  edible_grams?: number;
}

export interface PotTotalsResult extends NutritionMacros {
  total_raw_grams: number;
  total_edible_grams: number;
}

/**
 * Tính tổng khối lượng sống, phần ăn được và tổng kcal/macro của cả Nồi từ danh sách nguyên liệu.
 */
export function calcPotTotals(
  ingredients: ReadonlyArray<PotIngredientSummary>,
): PotTotalsResult {
  let totalRaw = 0;
  let totalEdible = 0;
  let kcal = 0;
  let protein_g = 0;
  let carb_g = 0;
  let fat_g = 0;

  for (const ing of ingredients) {
    if (!Number.isFinite(ing.raw_grams) || ing.raw_grams < 0) {
      throw new Error(`raw_grams must be a non-negative finite number, got ${ing.raw_grams}`);
    }
    const edible = ing.edible_grams ?? ing.raw_grams;
    if (!Number.isFinite(edible) || edible < 0) {
      throw new Error(`edible_grams must be a non-negative finite number, got ${edible}`);
    }
    totalRaw += ing.raw_grams;
    totalEdible += edible;
    kcal += ing.kcal;
    protein_g += ing.protein_g;
    carb_g += ing.carb_g;
    fat_g += ing.fat_g;
  }

  return {
    total_raw_grams: round2(totalRaw),
    total_edible_grams: round2(totalEdible),
    kcal: round1(kcal),
    protein_g: round1(protein_g),
    carb_g: round1(carb_g),
    fat_g: round1(fat_g),
  };
}

export interface PotPortionInput {
  fraction?: number;
  servings?: number;
  planned_servings?: number | null;
  cooked_grams?: number;
  total_cooked_grams?: number | null;
}

export interface PotPortionNutrition extends NutritionMacros {
  fraction: number;
}

/**
 * Tính phần tỷ lệ còn lại của Nồi (clamped về [0, 1]).
 */
export function calcPotRemainingFraction(consumedFraction: number): number {
  if (!Number.isFinite(consumedFraction) || consumedFraction < 0) {
    return 1;
  }
  return Math.max(0, round4(1 - consumedFraction));
}

/**
 * Tính macro khi ăn một phần Nồi theo tỷ lệ, số suất, hoặc gram chín.
 */
export function calcPotPortionNutrition(
  potTotals: NutritionMacros,
  portion: PotPortionInput,
): PotPortionNutrition {
  let fraction: number | undefined;

  if (portion.fraction !== undefined) {
    fraction = portion.fraction;
  } else if (
    portion.cooked_grams !== undefined &&
    portion.total_cooked_grams !== undefined &&
    portion.total_cooked_grams !== null &&
    portion.total_cooked_grams > 0
  ) {
    fraction = portion.cooked_grams / portion.total_cooked_grams;
  } else if (
    portion.servings !== undefined &&
    portion.planned_servings !== undefined &&
    portion.planned_servings !== null &&
    portion.planned_servings > 0
  ) {
    fraction = portion.servings / portion.planned_servings;
  }

  if (fraction === undefined || !Number.isFinite(fraction) || fraction <= 0) {
    throw new Error('Cannot compute pot portion fraction from provided inputs');
  }

  return {
    fraction: round4(fraction),
    kcal: round1(potTotals.kcal * fraction),
    protein_g: round1(potTotals.protein_g * fraction),
    carb_g: round1(potTotals.carb_g * fraction),
    fat_g: round1(potTotals.fat_g * fraction),
  };
}

/**
 * Quy đổi số đọc từ nhãn dinh dưỡng (ảnh ①) về chuẩn trên 100g.
 */
export function normalizeLabelToPer100g(label: LabelReading): NutritionMacros {
  if (label.basis === 'per_100g') {
    return {
      kcal: round2(label.kcal),
      protein_g: round2(label.protein_g),
      carb_g: round2(label.carb_g),
      fat_g: round2(label.fat_g),
    };
  }

  if (!label.serving_size_g || label.serving_size_g <= 0) {
    throw new Error('serving_size_g is required and must be > 0 when basis is per_serving');
  }

  const ratio = 100 / label.serving_size_g;
  return {
    kcal: round2(label.kcal * ratio),
    protein_g: round2(label.protein_g * ratio),
    carb_g: round2(label.carb_g * ratio),
    fat_g: round2(label.fat_g * ratio),
  };
}

export function sumNutrition(items: ReadonlyArray<NutritionMacros>): NutritionMacros {
  let kcal = 0;
  let protein_g = 0;
  let carb_g = 0;
  let fat_g = 0;

  for (const item of items) {
    kcal += item.kcal;
    protein_g += item.protein_g;
    carb_g += item.carb_g;
    fat_g += item.fat_g;
  }

  return {
    kcal: round1(kcal),
    protein_g: round1(protein_g),
    carb_g: round1(carb_g),
    fat_g: round1(fat_g),
  };
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export interface MifflinParams {
  sex: Sex;
  age: number;
  height_cm: number;
  weight_kg: number;
  activity_level: ActivityLevel;
  goal_direction: GoalDirection;
  /** Mức cộng/trừ kcal cho mục tiêu tăng/giảm (mặc định 400 kcal theo PRD F1: +300..+500) */
  goal_delta_kcal?: number;
  /** Protein mục tiêu g/kg cân nặng (mặc định 2.0 theo PRD F1) */
  protein_per_kg?: number;
  /** Tỷ lệ kcal từ fat (mặc định 0.25 = 25% theo PRD F1) */
  fat_kcal_ratio?: number;
}

export interface TargetMacrosResult {
  bmr: number;
  tdee: number;
  target_kcal: number;
  target_protein_g: number;
  target_carb_g: number;
  target_fat_g: number;
}

/**
 * Công thức Mifflin-St Jeor + chia macro theo PRD F1.
 */
export function calcMifflinStJeorTargets(params: MifflinParams): TargetMacrosResult {
  const {
    sex,
    age,
    height_cm,
    weight_kg,
    activity_level,
    goal_direction,
    goal_delta_kcal = 400,
    protein_per_kg = 2.0,
    fat_kcal_ratio = 0.25,
  } = params;

  const base = 10 * weight_kg + 6.25 * height_cm - 5 * age;
  const bmr = Math.round(sex === 'male' ? base + 5 : base - 161);
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[activity_level]);

  let target_kcal = tdee;
  if (goal_direction === 'gain') {
    target_kcal = tdee + Math.abs(goal_delta_kcal);
  } else if (goal_direction === 'lose') {
    target_kcal = Math.max(1200, tdee - Math.abs(goal_delta_kcal));
  }

  const target_protein_g = Math.round(weight_kg * protein_per_kg);
  const target_fat_g = Math.round((target_kcal * fat_kcal_ratio) / 9);
  const remaining_kcal = target_kcal - target_protein_g * 4 - target_fat_g * 9;
  const target_carb_g = Math.max(0, Math.round(remaining_kcal / 4));

  return {
    bmr,
    tdee,
    target_kcal,
    target_protein_g,
    target_carb_g,
    target_fat_g,
  };
}

/**
 * Gợi ý lượng dầu ăn (gram) khi nấu Nồi nếu người dùng chưa nhắc dầu/mỡ.
 */
export function suggestOilGrams(
  method: CookingMethod | null | undefined,
  defaultOilG = 10,
): number {
  const safeDefault = Math.max(0, defaultOilG);
  switch (method) {
    case 'luoc':
    case 'canh':
      return 0;
    case 'chien':
      return Math.max(safeDefault, 15);
    case 'kho':
    case 'xao':
      return safeDefault;
    case 'nuong':
    case 'other':
    default:
      return Math.min(safeDefault, 5);
  }
}

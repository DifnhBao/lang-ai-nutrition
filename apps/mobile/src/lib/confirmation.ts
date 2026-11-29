import {
  calcNutritionForGrams,
  calcPotPortionNutrition,
  round1,
  round2,
  round4,
  sumNutrition,
} from '../shared/nutrition';
import type { FoodSource, FoodState, ItemFlag } from '../shared/schemas/domain';
import type {
  FoodCandidate,
  NutritionMacros,
  ParsedItem,
} from '../shared/schemas/parse';
import type {
  CommitCustomFoodInput,
  CommitMealItemInput,
  CommitPotIngredientInput,
} from '../shared/schemas/rpc';
import type { PotWithIngredients } from './api';

export interface EditableMealItem {
  localId: string;
  raw_name: string;
  display_name: string;
  grams: number;
  gramsText: string;
  initialGrams: number;
  state: FoodState;
  selectedFoodId: string | null;
  potId: string | null;
  portionFraction: number | null;
  potTotals: NutritionMacros | null;
  potTotalCookedGrams: number | null;
  potPlannedServings: number | null;
  decomposedFrom: string | null;
  isOilSuggestion: boolean;
  oilEdited: boolean;
  edibleRatio: number;
  candidates: FoodCandidate[];
  aiEstimatePer100g: NutritionMacros | null;
  source: FoodSource;
  confidence: number;
  flags: ItemFlag[];
  nutrition: NutritionMacros;
  yieldApplied: boolean;
}

function getCandidateById(
  candidates: ReadonlyArray<FoodCandidate>,
  foodId: string | null,
): FoodCandidate | undefined {
  if (!foodId) return undefined;
  return candidates.find((c) => c.food_id === foodId);
}

/**
 * Định dạng gọn tỷ lệ phần Nồi (vd: 0.3333 -> "1/3 nồi", 0.5 -> "1/2 nồi", 0.2778 -> "28% nồi").
 */
export function formatPotFractionLabel(fraction: number | null): string {
  if (!fraction || fraction <= 0) return '';
  if (Math.abs(fraction - 0.5) < 0.01) return '1/2 nồi';
  if (Math.abs(fraction - 1 / 3) < 0.01) return '1/3 nồi';
  if (Math.abs(fraction - 2 / 3) < 0.01) return '2/3 nồi';
  if (Math.abs(fraction - 0.25) < 0.01) return '1/4 nồi';
  if (Math.abs(fraction - 0.75) < 0.01) return '3/4 nồi';
  if (Math.abs(fraction - 0.2) < 0.01) return '1/5 nồi';
  return `${Math.round(fraction * 100)}% nồi`;
}

/**
 * Tính lại kcal/P/C/F tức thì ngay trên máy (không gọi AI),
 * dùng calcNutritionForGrams với cooked_yield_factor & edible_ratio từ candidate.
 */
export function recalculateEditableItem(
  item: EditableMealItem,
  nextGrams: number,
  nextState: FoodState,
  nextFoodId: string | null,
): { nutrition: NutritionMacros; yieldApplied: boolean } {
  const safeGrams = Number.isFinite(nextGrams) && nextGrams >= 0 ? nextGrams : 0;
  const candidate = getCandidateById(item.candidates, nextFoodId);

  if (candidate) {
    const cookedYield =
      candidate.cooked_yield_factor ?? candidate.per_100g.cooked_yield_factor ?? null;
    const calc = calcNutritionForGrams(
      {
        state: candidate.state,
        kcal_per_100g: candidate.per_100g.kcal,
        protein_per_100g: candidate.per_100g.protein_g,
        carb_per_100g: candidate.per_100g.carb_g,
        fat_per_100g: candidate.per_100g.fat_g,
        edible_ratio: candidate.per_100g.edible_ratio,
        cooked_yield_factor: cookedYield,
      },
      safeGrams,
      { inputState: nextState },
    );

    return {
      nutrition: {
        kcal: calc.kcal,
        protein_g: calc.protein_g,
        carb_g: calc.carb_g,
        fat_g: calc.fat_g,
      },
      yieldApplied: calc.yield_conversion_applied,
    };
  }

  // Trường hợp ai_estimate (chưa khớp food_id nào) -> tỷ lệ tuyến tính theo gram
  const est = item.aiEstimatePer100g ?? {
    kcal: 0,
    protein_g: 0,
    carb_g: 0,
    fat_g: 0,
  };
  const factor = safeGrams / 100;
  return {
    nutrition: {
      kcal: round1(est.kcal * factor),
      protein_g: round1(est.protein_g * factor),
      carb_g: round1(est.carb_g * factor),
      fat_g: round1(est.fat_g * factor),
    },
    yieldApplied: false,
  };
}

export function buildEditableItemsFromParse(
  parsedItems: ReadonlyArray<ParsedItem>,
  activePotsById?: ReadonlyMap<string, PotWithIngredients>,
): EditableMealItem[] {
  return parsedItems.map((item, idx) => {
    const potId = item.match.pot_id ?? null;
    const grams = round1(item.grams);

    if (potId) {
      const pot = activePotsById?.get(potId);
      const frac = item.portion_fraction ?? null;
      const potTotals: NutritionMacros | null = pot
        ? {
            kcal: pot.total_kcal,
            protein_g: pot.total_protein_g,
            carb_g: pot.total_carb_g,
            fat_g: pot.total_fat_g,
          }
        : frac && frac > 0
          ? {
              kcal: round1(item.nutrition.kcal / frac),
              protein_g: round1(item.nutrition.protein_g / frac),
              carb_g: round1(item.nutrition.carb_g / frac),
              fat_g: round1(item.nutrition.fat_g / frac),
            }
          : null;

      return {
        localId: `pot-${idx}-${potId}`,
        raw_name: item.raw_name,
        display_name: pot?.name ?? item.raw_name,
        grams,
        gramsText: grams > 0 ? String(grams) : '',
        initialGrams: grams,
        state: 'cooked',
        selectedFoodId: null,
        potId,
        portionFraction: frac,
        potTotals,
        potTotalCookedGrams: pot?.total_cooked_grams ?? null,
        potPlannedServings: pot?.planned_servings ?? null,
        decomposedFrom: null,
        isOilSuggestion: false,
        oilEdited: false,
        edibleRatio: 1,
        candidates: [],
        aiEstimatePer100g: null,
        source: 'user',
        confidence: item.confidence,
        flags: [...item.flags],
        nutrition: { ...item.nutrition },
        yieldApplied: false,
      };
    }

    const selectedFoodId = item.match.food_id ?? null;
    const selectedCand = getCandidateById(item.match.candidates, selectedFoodId);
    const isAiEstimate = item.flags.includes('ai_estimate') || !selectedCand;
    const isOilSuggestion = item.flags.includes('oil_suggestion');

    const aiEstimatePer100g: NutritionMacros | null =
      isAiEstimate && item.grams > 0
        ? {
            kcal: (item.nutrition.kcal * 100) / item.grams,
            protein_g: (item.nutrition.protein_g * 100) / item.grams,
            carb_g: (item.nutrition.carb_g * 100) / item.grams,
            fat_g: (item.nutrition.fat_g * 100) / item.grams,
          }
        : null;

    const base: EditableMealItem = {
      localId: `row-${idx}-${selectedFoodId ?? item.raw_name}`,
      raw_name: item.raw_name,
      display_name: selectedCand ? selectedCand.name_vi : item.raw_name,
      grams,
      gramsText: String(grams),
      initialGrams: grams,
      state: item.state,
      selectedFoodId,
      potId: null,
      portionFraction: null,
      potTotals: null,
      potTotalCookedGrams: null,
      potPlannedServings: null,
      decomposedFrom: item.decomposed_from ?? null,
      isOilSuggestion,
      oilEdited: false,
      edibleRatio: selectedCand?.per_100g.edible_ratio ?? 1,
      candidates: item.match.candidates.slice(0, 3),
      aiEstimatePer100g,
      source: selectedCand ? selectedCand.source : 'ai_estimate',
      confidence: item.confidence,
      flags: [...item.flags],
      nutrition: { ...item.nutrition },
      yieldApplied: false,
    };

    if (selectedCand) {
      const recalc = recalculateEditableItem(base, grams, item.state, selectedFoodId);
      base.nutrition = recalc.nutrition;
      base.yieldApplied = recalc.yieldApplied;
    }

    return base;
  });
}

export function updateItemGrams(
  item: EditableMealItem,
  gramsText: string,
): EditableMealItem {
  const normalized = gramsText.replace(',', '.');
  const parsed = Number(normalized);
  const validGrams =
    normalized.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

  // Nếu là dòng ăn từ Nồi có tổng gram chín -> tính lại tỷ lệ và macro tức thì
  if (item.potId && item.potTotals && item.potTotalCookedGrams && item.potTotalCookedGrams > 0) {
    if (validGrams <= 0) {
      return {
        ...item,
        gramsText,
        grams: 0,
        portionFraction: null,
        nutrition: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
      };
    }
    const portion = calcPotPortionNutrition(item.potTotals, {
      cooked_grams: validGrams,
      total_cooked_grams: item.potTotalCookedGrams,
    });
    return {
      ...item,
      gramsText,
      grams: round1(validGrams),
      portionFraction: portion.fraction,
      nutrition: {
        kcal: portion.kcal,
        protein_g: portion.protein_g,
        carb_g: portion.carb_g,
        fat_g: portion.fat_g,
      },
    };
  }

  const recalc = recalculateEditableItem(
    item,
    validGrams,
    item.state,
    item.selectedFoodId,
  );
  const roundedGrams = round1(validGrams);
  const oilEdited = item.isOilSuggestion
    ? Math.abs(roundedGrams - item.initialGrams) >= 0.1
    : item.oilEdited;

  return {
    ...item,
    gramsText,
    grams: roundedGrams,
    oilEdited,
    nutrition: recalc.nutrition,
    yieldApplied: recalc.yieldApplied,
  };
}

export function updatePotItemFraction(
  item: EditableMealItem,
  nextFraction: number,
): EditableMealItem {
  if (!item.potId || !item.potTotals || !Number.isFinite(nextFraction) || nextFraction <= 0) {
    return item;
  }

  const clamped = Math.max(0.05, Math.min(2, nextFraction));
  const portion = calcPotPortionNutrition(item.potTotals, { fraction: clamped });
  const nextGrams =
    item.potTotalCookedGrams && item.potTotalCookedGrams > 0
      ? round1(item.potTotalCookedGrams * portion.fraction)
      : 0;

  return {
    ...item,
    portionFraction: round4(portion.fraction),
    grams: nextGrams,
    gramsText: nextGrams > 0 ? String(nextGrams) : '',
    nutrition: {
      kcal: portion.kcal,
      protein_g: portion.protein_g,
      carb_g: portion.carb_g,
      fat_g: portion.fat_g,
    },
  };
}

export function toggleItemState(
  item: EditableMealItem,
  nextState: FoodState,
): EditableMealItem {
  if (item.potId) return item;
  const recalc = recalculateEditableItem(
    item,
    item.grams,
    nextState,
    item.selectedFoodId,
  );
  return {
    ...item,
    state: nextState,
    nutrition: recalc.nutrition,
    yieldApplied: recalc.yieldApplied,
  };
}

export function selectItemCandidate(
  item: EditableMealItem,
  candidate: FoodCandidate,
): EditableMealItem {
  const nextFlags = item.flags.filter(
    (f) => f !== 'ai_estimate' && f !== 'low_confidence',
  );
  const nextItem: EditableMealItem = {
    ...item,
    display_name: candidate.name_vi,
    selectedFoodId: candidate.food_id,
    source: candidate.source,
    edibleRatio: candidate.per_100g.edible_ratio,
    flags: nextFlags,
  };
  const recalc = recalculateEditableItem(
    nextItem,
    nextItem.grams,
    nextItem.state,
    candidate.food_id,
  );
  return {
    ...nextItem,
    nutrition: recalc.nutrition,
    yieldApplied: recalc.yieldApplied,
  };
}

export function toCommitMealItems(
  items: ReadonlyArray<EditableMealItem>,
): CommitMealItemInput[] {
  return items.map((item) => ({
    food_id: item.potId ? null : item.selectedFoodId,
    pot_id: item.potId,
    display_name: item.display_name,
    raw_name: item.raw_name,
    state: item.state,
    grams: item.grams > 0 ? item.grams : null,
    portion_fraction: item.potId ? item.portionFraction : null,
    kcal: item.nutrition.kcal,
    protein_g: item.nutrition.protein_g,
    carb_g: item.nutrition.carb_g,
    fat_g: item.nutrition.fat_g,
    source: item.potId ? 'user' : item.source,
    confidence: item.confidence,
    flags: item.flags,
  }));
}

export function toCommitPotIngredients(
  items: ReadonlyArray<EditableMealItem>,
): CommitPotIngredientInput[] {
  return items.map((item) => {
    const rawGrams = round2(item.grams);
    const edibleGrams =
      item.state === 'raw' ? round2(rawGrams * item.edibleRatio) : rawGrams;

    return {
      food_id: item.selectedFoodId,
      display_name: item.display_name,
      raw_name: item.raw_name,
      raw_grams: rawGrams,
      edible_grams: edibleGrams > 0 ? edibleGrams : rawGrams,
      kcal: item.nutrition.kcal,
      protein_g: item.nutrition.protein_g,
      carb_g: item.nutrition.carb_g,
      fat_g: item.nutrition.fat_g,
      is_oil_suggestion: item.isOilSuggestion,
      oil_edited: item.isOilSuggestion ? item.oilEdited : false,
      source: item.source,
      confidence: item.confidence,
    };
  });
}

function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return 'Món riêng';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Quy đổi 1 nhóm nguyên liệu phân rã (vd "bún bò") thành payload lưu món riêng (kind = 'dish').
 */
export function buildCustomFoodFromDecomposedGroup(
  dishName: string,
  groupItems: ReadonlyArray<EditableMealItem>,
): CommitCustomFoodInput {
  const totalGrams = round1(groupItems.reduce((acc, it) => acc + Math.max(0, it.grams), 0));
  if (totalGrams <= 0) {
    throw new Error('Tổng khối lượng món ghép phải > 0g.');
  }
  const totals = sumNutrition(groupItems.map((it) => it.nutrition));
  const ratio = 100 / totalGrams;

  return {
    name_vi: capitalizeFirst(dishName),
    kind: 'dish',
    state: 'cooked',
    kcal_per_100g: round2(totals.kcal * ratio),
    protein_per_100g: round2(totals.protein_g * ratio),
    carb_per_100g: round2(totals.carb_g * ratio),
    fat_per_100g: round2(totals.fat_g * ratio),
    fiber_per_100g: 0,
    edible_ratio: 1,
    cooked_yield_factor: null,
    brand: null,
    serving_size_g: totalGrams,
    serving_label: `1 phần (${Math.round(totalGrams)}g)`,
    source: 'user',
    confidence: 0.9,
  };
}

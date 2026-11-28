import { calcNutritionForGrams, round1 } from '../shared/nutrition';
import type { FoodSource, FoodState, ItemFlag } from '../shared/schemas/domain';
import type {
  FoodCandidate,
  NutritionMacros,
  ParsedItem,
} from '../shared/schemas/parse';
import type { CommitMealItemInput } from '../shared/schemas/rpc';

export interface EditableMealItem {
  localId: string;
  raw_name: string;
  display_name: string;
  grams: number;
  gramsText: string;
  state: FoodState;
  selectedFoodId: string | null;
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
): EditableMealItem[] {
  return parsedItems.map((item, idx) => {
    const selectedFoodId = item.match.food_id ?? null;
    const selectedCand = getCandidateById(item.match.candidates, selectedFoodId);
    const isAiEstimate = item.flags.includes('ai_estimate') || !selectedCand;

    const aiEstimatePer100g: NutritionMacros | null =
      isAiEstimate && item.grams > 0
        ? {
            kcal: (item.nutrition.kcal * 100) / item.grams,
            protein_g: (item.nutrition.protein_g * 100) / item.grams,
            carb_g: (item.nutrition.carb_g * 100) / item.grams,
            fat_g: (item.nutrition.fat_g * 100) / item.grams,
          }
        : null;

    const grams = round1(item.grams);
    const base: EditableMealItem = {
      localId: `row-${idx}-${selectedFoodId ?? item.raw_name}`,
      raw_name: item.raw_name,
      display_name: selectedCand ? selectedCand.name_vi : item.raw_name,
      grams,
      gramsText: String(grams),
      state: item.state,
      selectedFoodId,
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

  const recalc = recalculateEditableItem(
    item,
    validGrams,
    item.state,
    item.selectedFoodId,
  );
  return {
    ...item,
    gramsText,
    grams: round1(validGrams),
    nutrition: recalc.nutrition,
    yieldApplied: recalc.yieldApplied,
  };
}

export function toggleItemState(
  item: EditableMealItem,
  nextState: FoodState,
): EditableMealItem {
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
    food_id: item.selectedFoodId,
    pot_id: null,
    display_name: item.display_name,
    raw_name: item.raw_name,
    state: item.state,
    grams: item.grams > 0 ? item.grams : null,
    portion_fraction: null,
    kcal: item.nutrition.kcal,
    protein_g: item.nutrition.protein_g,
    carb_g: item.nutrition.carb_g,
    fat_g: item.nutrition.fat_g,
    source: item.source,
    confidence: item.confidence,
    flags: item.flags,
  }));
}

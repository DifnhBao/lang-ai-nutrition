import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcMifflinStJeorTargets,
  calcNutritionForGrams,
  calcPotPortionNutrition,
  calcPotRemainingFraction,
  calcPotTotals,
  normalizeLabelToPer100g,
  suggestOilGrams,
  sumNutrition,
} from '../src/nutrition.ts';

describe('calcNutritionForGrams', () => {
  const chickenBreastRaw = {
    state: 'raw' as const,
    kcal_per_100g: 120,
    protein_per_100g: 22.5,
    carb_per_100g: 0,
    fat_per_100g: 2.6,
    edible_ratio: 1,
    cooked_yield_factor: 0.75,
  };

  it('computes nutrition directly for same state (raw -> raw)', () => {
    const res = calcNutritionForGrams(chickenBreastRaw, 200);
    assert.equal(res.kcal, 240);
    assert.equal(res.protein_g, 45);
    assert.equal(res.fat_g, 5.2);
    assert.equal(res.yield_conversion_applied, false);
  });

  it('applies edible_ratio for bone-in raw food', () => {
    const chickenThighBoneIn = {
      state: 'raw' as const,
      kcal_per_100g: 180,
      protein_per_100g: 19,
      carb_per_100g: 0,
      fat_per_100g: 11,
      edible_ratio: 0.7,
    };
    const res = calcNutritionForGrams(chickenThighBoneIn, 200);
    assert.equal(res.edible_grams, 140);
    assert.equal(res.kcal, 252);
    assert.equal(res.protein_g, 26.6);
  });

  it('converts cooked grams back to raw equivalent via cooked_yield_factor', () => {
    // 150g cooked chicken breast with yield 0.75 -> 200g raw equivalent
    const res = calcNutritionForGrams(chickenBreastRaw, 150, {
      inputState: 'cooked',
    });
    assert.equal(res.effective_grams, 200);
    assert.equal(res.kcal, 240);
    assert.equal(res.protein_g, 45);
    assert.equal(res.yield_conversion_applied, true);
  });

  it('converts raw grams to cooked equivalent when DB food is cooked', () => {
    const cookedRice = {
      state: 'cooked' as const,
      kcal_per_100g: 130,
      protein_per_100g: 2.7,
      carb_per_100g: 28,
      fat_per_100g: 0.3,
      edible_ratio: 1,
      cooked_yield_factor: 2.5,
    };
    // 100g raw rice -> 250g cooked rice -> 325 kcal
    const res = calcNutritionForGrams(cookedRice, 100, { inputState: 'raw' });
    assert.equal(res.effective_grams, 250);
    assert.equal(res.kcal, 325);
    assert.equal(res.yield_conversion_applied, true);
  });
});

describe('calcPotTotals & calcPotPortionNutrition', () => {
  const pot = { kcal: 1800, protein_g: 120, carb_g: 30, fat_g: 120 };

  it('computes total raw grams, edible grams, and macros for a pot of thit kho trung', () => {
    // 1000g ba chỉ sống + 6 quả trứng vịt sống (420g, edible 0.88 = 369.6g) + 15g dầu ăn
    const pork = calcNutritionForGrams(
      {
        state: 'raw',
        kcal_per_100g: 260,
        protein_per_100g: 16.5,
        carb_per_100g: 0,
        fat_per_100g: 21.5,
        edible_ratio: 1,
      },
      1000,
    );
    const duckEggs = calcNutritionForGrams(
      {
        state: 'raw',
        kcal_per_100g: 185,
        protein_per_100g: 12.8,
        carb_per_100g: 1.4,
        fat_per_100g: 13.8,
        edible_ratio: 0.88,
      },
      420,
    );
    const oil = calcNutritionForGrams(
      {
        state: 'na',
        kcal_per_100g: 900,
        protein_per_100g: 0,
        carb_per_100g: 0,
        fat_per_100g: 100,
        edible_ratio: 1,
      },
      15,
    );

    const totals = calcPotTotals([
      { raw_grams: 1000, ...pork },
      { raw_grams: 420, ...duckEggs },
      { raw_grams: 15, ...oil },
    ]);

    assert.equal(totals.total_raw_grams, 1435);
    assert.equal(totals.total_edible_grams, 1384.6);
    assert.equal(totals.kcal, 3418.8);
    assert.equal(totals.protein_g, 212.3);
    assert.equal(totals.carb_g, 5.2);
    assert.equal(totals.fat_g, 281);
  });

  it('calculates by direct fraction (1/3)', () => {
    const res = calcPotPortionNutrition(pot, { fraction: 1 / 3 });
    assert.equal(res.fraction, 0.3333);
    assert.equal(res.kcal, 600);
    assert.equal(res.protein_g, 40);
    assert.equal(res.carb_g, 10);
    assert.equal(res.fat_g, 40);
  });

  it('calculates by cooked_grams / total_cooked_grams (250/900 and 250/1000)', () => {
    const res1000 = calcPotPortionNutrition(pot, {
      cooked_grams: 250,
      total_cooked_grams: 1000,
    });
    assert.equal(res1000.fraction, 0.25);
    assert.equal(res1000.kcal, 450);
    assert.equal(res1000.protein_g, 30);

    const res900 = calcPotPortionNutrition(pot, {
      cooked_grams: 250,
      total_cooked_grams: 900,
    });
    assert.equal(res900.fraction, 0.2778);
    assert.equal(res900.kcal, 500);
    assert.equal(res900.protein_g, 33.3);
    assert.equal(res900.carb_g, 8.3);
    assert.equal(res900.fat_g, 33.3);
  });

  it('calculates by servings / planned_servings', () => {
    const res = calcPotPortionNutrition(pot, {
      servings: 1,
      planned_servings: 4,
    });
    assert.equal(res.fraction, 0.25);
    assert.equal(res.kcal, 450);
  });

  it('throws on invalid or missing portion inputs', () => {
    assert.throws(() => calcPotPortionNutrition(pot, {}), /Cannot compute pot portion fraction/);
    assert.throws(
      () => calcPotPortionNutrition(pot, { cooked_grams: 250, total_cooked_grams: null }),
      /Cannot compute pot portion fraction/,
    );
    assert.throws(
      () => calcPotPortionNutrition(pot, { fraction: 0 }),
      /Cannot compute pot portion fraction/,
    );
  });

  it('computes remaining pot fraction clamped to [0, 1]', () => {
    assert.equal(calcPotRemainingFraction(0), 1);
    assert.equal(calcPotRemainingFraction(0.3333), 0.6667);
    assert.equal(calcPotRemainingFraction(1.25), 0);
  });
});

describe('normalizeLabelToPer100g', () => {
  it('converts per_serving whey scoop (30g) to per_100g', () => {
    const per100 = normalizeLabelToPer100g({
      product_name: 'Whey Gold Standard',
      basis: 'per_serving',
      serving_size_g: 30,
      serving_label: '1 muỗng (30g)',
      kcal: 120,
      protein_g: 24,
      carb_g: 3,
      fat_g: 1.5,
      confidence: 0.98,
    });
    assert.equal(per100.kcal, 400);
    assert.equal(per100.protein_g, 80);
    assert.equal(per100.carb_g, 10);
    assert.equal(per100.fat_g, 5);
  });

  it('passes through per_100g directly', () => {
    const per100 = normalizeLabelToPer100g({
      product_name: 'Yến mạch cán dẹt',
      basis: 'per_100g',
      kcal: 389,
      protein_g: 16.9,
      carb_g: 66.3,
      fat_g: 6.9,
      confidence: 0.95,
    });
    assert.equal(per100.kcal, 389);
    assert.equal(per100.protein_g, 16.9);
  });
});

describe('calcMifflinStJeorTargets & helpers', () => {
  it('computes male bulking targets per PRD F1', () => {
    const targets = calcMifflinStJeorTargets({
      sex: 'male',
      age: 24,
      height_cm: 175,
      weight_kg: 65,
      activity_level: 'active',
      goal_direction: 'gain',
    });
    // BMR = 10*65 + 6.25*175 - 5*24 + 5 = 650 + 1093.75 - 120 + 5 = 1628.75 -> 1629
    assert.equal(targets.bmr, 1629);
    // TDEE = round(1629 * 1.725) = 2810
    assert.equal(targets.tdee, 2810);
    // Target = 2810 + 400 = 3210
    assert.equal(targets.target_kcal, 3210);
    // Protein = 65 * 2.0 = 130g
    assert.equal(targets.target_protein_g, 130);
    // Fat = round((3210 * 0.25) / 9) = 89g
    assert.equal(targets.target_fat_g, 89);
    // Carb = round((3210 - 130*4 - 89*9) / 4) = round(1889/4) = 472g
    assert.equal(targets.target_carb_g, 472);
  });

  it('sums nutrition across items accurately', () => {
    const total = sumNutrition([
      { kcal: 234.5, protein_g: 4.8, carb_g: 50.4, fat_g: 0.5 },
      { kcal: 240, protein_g: 45, carb_g: 0, fat_g: 5.2 },
    ]);
    assert.deepEqual(total, {
      kcal: 474.5,
      protein_g: 49.8,
      carb_g: 50.4,
      fat_g: 5.7,
    });
  });

  it('suggests oil grams based on cooking method and user default', () => {
    assert.equal(suggestOilGrams('luoc', 10), 0);
    assert.equal(suggestOilGrams('canh', 10), 0);
    assert.equal(suggestOilGrams('kho', 12), 12);
    assert.equal(suggestOilGrams('xao', 15), 15);
    assert.equal(suggestOilGrams('chien', 10), 15);
    assert.equal(suggestOilGrams('chien', 20), 20);
    assert.equal(suggestOilGrams('nuong', 10), 5);
    assert.equal(suggestOilGrams('other', 3), 3);
    assert.equal(suggestOilGrams(null, 10), 5);
    assert.equal(suggestOilGrams('kho', 0), 0);
  });
});

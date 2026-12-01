import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMealCardPresentation,
  computeDaySummaryViewModel,
  DEFAULT_OVER_TARGET_KCAL,
  formatMealItemPortion,
} from '../src/lib/homePresentation.ts';
import {
  resolveFoodIllustration,
  resolvePotIllustration,
} from '../src/assets/illustrationResolver.ts';

const SAMPLE_PROFILE = {
  target_kcal: 2480,
  target_protein_g: 140,
  target_carb_g: 300,
  target_fat_g: 70,
};

function resolveItemAssetForTest(item) {
  if (item.pot_id) {
    return resolvePotIllustration(item.display_name).assetId;
  }
  return resolveFoodIllustration({
    name: item.display_name,
    state: item.state,
    source: item.source,
  }).assetId;
}

test('computeDaySummaryViewModel: not eaten (0 kcal) and partial progress (Reference 01 case)', () => {
  const emptyVm = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
    showEatenMode: false,
  });
  assert.equal(emptyVm.hasTarget, true);
  assert.equal(emptyVm.status, 'empty');
  assert.equal(emptyVm.remainingKcal, 2480);
  assert.equal(emptyVm.overByKcal, 0);
  assert.equal(emptyVm.rightHeading, 'Đã nạp');
  assert.equal(emptyVm.rightPrimaryValue, '0');
  assert.equal(emptyVm.rightTargetSuffix, '/ 2.480 kcal');
  assert.deepEqual(
    emptyVm.macros.map((m) => [m.label, m.valueText]),
    [
      ['Đạm', '0 g'],
      ['Tinh bột', '0 g'],
      ['Chất béo', '0 g'],
    ],
  );

  // Reference 01 numbers: 1.798 / 2.480 kcal -> remaining 682
  const partialVm = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 1798, protein_g: 112, carb_g: 198, fat_g: 52 },
    showEatenMode: false,
  });
  assert.equal(partialVm.status, 'progress');
  assert.equal(partialVm.remainingKcal, 682);
  assert.equal(partialVm.pct, 73);
  assert.equal(partialVm.ringDisplayMode, 'remaining');
  assert.equal(partialVm.rightPrimaryValue, '1.798');
  assert.deepEqual(
    partialVm.macros.map((m) => [m.label, m.valueText, m.current, m.target]),
    [
      ['Đạm', '112 g', 112, 140],
      ['Tinh bột', '198 g', 198, 300],
      ['Chất béo', '52 g', 52, 70],
    ],
  );

  // Toggled view mode: ring shows eaten, right shows remaining & current/target macros (semantically aligned with bars)
  const toggledVm = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 1798, protein_g: 112, carb_g: 198, fat_g: 52 },
    showEatenMode: true,
  });
  assert.equal(toggledVm.ringDisplayMode, 'eaten');
  assert.equal(toggledVm.rightHeading, 'Còn thiếu');
  assert.equal(toggledVm.rightPrimaryValue, '682');
  assert.deepEqual(
    toggledVm.macros.map((m) => m.valueText),
    ['112/140g', '198/300g', '52/70g'],
  );
});

test('computeDaySummaryViewModel: exact +80 kcal over-target threshold boundaries (+79, +80, +81)', () => {
  assert.equal(DEFAULT_OVER_TARGET_KCAL, 80);

  // Exactly at target (0 over) -> complete
  const atTarget = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 2480, protein_g: 140, carb_g: 300, fat_g: 70 },
    showEatenMode: false,
  });
  assert.equal(atTarget.status, 'complete');
  assert.equal(atTarget.isOverTarget, false);

  // Immediately below threshold (+79 kcal) -> complete
  const belowBoundary = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 2559, protein_g: 145, carb_g: 310, fat_g: 72 },
    showEatenMode: false,
  });
  assert.equal(belowBoundary.status, 'complete');
  assert.equal(belowBoundary.overByKcal, 79);
  assert.equal(belowBoundary.isOverTarget, false);

  // Exactly on threshold (+80 kcal) -> complete (not yet over)
  const onBoundary = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 2560, protein_g: 145, carb_g: 310, fat_g: 72 },
    showEatenMode: false,
  });
  assert.equal(onBoundary.status, 'complete');
  assert.equal(onBoundary.overByKcal, 80);
  assert.equal(onBoundary.isOverTarget, false);

  // Immediately above threshold (+81 kcal) -> over
  const aboveBoundary = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 2561, protein_g: 145, carb_g: 310, fat_g: 72 },
    showEatenMode: false,
  });
  assert.equal(aboveBoundary.status, 'over');
  assert.equal(aboveBoundary.overByKcal, 81);
  assert.equal(aboveBoundary.isOverTarget, true);

  // Toggled view mode when over target
  const aboveToggled = computeDaySummaryViewModel({
    profile: SAMPLE_PROFILE,
    totals: { kcal: 2720, protein_g: 155, carb_g: 330, fat_g: 80 },
    showEatenMode: true,
  });
  assert.equal(aboveToggled.status, 'over');
  assert.equal(aboveToggled.rightHeading, 'Vượt mục tiêu');
  assert.equal(aboveToggled.rightPrimaryValue, '+240');
});

test('computeDaySummaryViewModel: missing profile, target = 0, invalid inputs, and large numbers', () => {
  // Missing profile -> NEVER fabricates default 2.500 kcal target
  const noProfile = computeDaySummaryViewModel({
    profile: null,
    totals: { kcal: 480, protein_g: 30, carb_g: 55, fat_g: 14 },
    showEatenMode: false,
  });
  assert.equal(noProfile.hasTarget, false);
  assert.equal(noProfile.status, 'unset');
  assert.equal(noProfile.targetKcal, 0);
  assert.equal(noProfile.rightPrimaryValue, '480');
  assert.equal(noProfile.rightTargetSuffix, 'kcal · Chưa đặt mục tiêu');
  assert.equal(noProfile.macros[0].valueText, '30 g');

  // Profile load error -> distinguishes error from "unset goal"
  const profileLoadError = computeDaySummaryViewModel({
    profile: null,
    totals: { kcal: 480, protein_g: 30, carb_g: 55, fat_g: 14 },
    showEatenMode: false,
    hasProfileError: true,
  });
  assert.equal(profileLoadError.hasTarget, false);
  assert.equal(profileLoadError.rightTargetSuffix, 'kcal · Không tải được mục tiêu');

  // Target = 0 -> safe unset state, no division by zero
  const zeroTarget = computeDaySummaryViewModel({
    profile: { target_kcal: 0, target_protein_g: 0, target_carb_g: 0, target_fat_g: 0 },
    totals: { kcal: 500, protein_g: 40, carb_g: 50, fat_g: 15 },
    showEatenMode: true,
  });
  assert.equal(zeroTarget.hasTarget, false);
  assert.equal(zeroTarget.status, 'unset');
  assert.equal(Number.isFinite(zeroTarget.pct), true);
  assert.equal(zeroTarget.macros[0].valueText, '40 g');

  // NaN / negative totals + large numbers
  const largeNumbers = computeDaySummaryViewModel({
    profile: { target_kcal: 12500, target_protein_g: 450, target_carb_g: 1200, target_fat_g: 250 },
    totals: { kcal: 10850, protein_g: 390, carb_g: 1020, fat_g: Number.NaN },
    showEatenMode: false,
  });
  assert.equal(largeNumbers.rightPrimaryValue, '10.850');
  assert.equal(largeNumbers.rightTargetSuffix, '/ 12.500 kcal');
  assert.equal(largeNumbers.macros[2].current, 0);
  assert.equal(largeNumbers.macros[2].valueText, '0 g');
});

test('buildMealCardPresentation: single item, multi-item meals, pots, ai_estimate, and empty items', () => {
  // 1. Single dish meal -> exact dish illustration, no count badge
  const singleDish = buildMealCardPresentation(
    {
      id: 'm1',
      eaten_at: '2026-11-29T00:30:00Z', // 07:30 VN
      meal_slot: 'breakfast',
      total_kcal: 482,
      total_protein_g: 28,
      total_carb_g: 62,
      total_fat_g: 12,
      meal_log_items: [
        {
          id: 'i1',
          pot_id: null,
          display_name: 'Phở bò',
          state: 'cooked',
          grams: 450,
          portion_fraction: null,
          kcal: 482,
          source: 'vn_fct',
          flags: [],
        },
      ],
    },
    resolveItemAssetForTest,
  );
  assert.equal(singleDish.slotLabel, 'Bữa sáng');
  assert.equal(singleDish.timeLabel, '07:30');
  assert.equal(singleDish.itemSummary, 'Phở bò');
  assert.equal(singleDish.kcalText, '482 kcal');
  assert.equal(singleDish.assetId, 'dish_pho_bo');
  assert.equal(singleDish.itemCountBadge, null);
  assert.equal(singleDish.hasAiEstimate, false);

  // 2. Multi-item meal with primary complete dish (Phở bò + Trà đá) -> dish_pho_bo + badge 2
  const dishPlusDrink = buildMealCardPresentation(
    {
      id: 'm2',
      eaten_at: '2026-11-29T05:10:00Z', // 12:10 VN
      meal_slot: 'lunch',
      total_kcal: 629,
      total_protein_g: 32,
      total_carb_g: 82,
      total_fat_g: 18,
      meal_log_items: [
        {
          id: 'i2a',
          pot_id: null,
          display_name: 'Bún bò Huế',
          state: 'cooked',
          grams: 450,
          portion_fraction: null,
          kcal: 624,
          source: 'vn_fct',
          flags: [],
        },
        {
          id: 'i2b',
          pot_id: null,
          display_name: 'Trà đá',
          state: 'na',
          grams: 250,
          portion_fraction: null,
          kcal: 5,
          source: 'user',
          flags: [],
        },
      ],
    },
    resolveItemAssetForTest,
  );
  assert.equal(dishPlusDrink.slotLabel, 'Bữa trưa');
  assert.equal(dishPlusDrink.timeLabel, '12:10');
  assert.equal(dishPlusDrink.itemSummary, 'Bún bò Huế, Trà đá');
  assert.equal(dishPlusDrink.assetId, 'dish_bun_bo_hue');
  assert.equal(dishPlusDrink.itemCountBadge, 2);

  // 3. Multi-item home meal made of individual ingredients (Cơm trắng + Ức gà luộc + Chuối)
  // -> uses neutral fallback_meal_bowl + badge 3 (never misleads user with just banana or just rice!)
  const multiIngredients = buildMealCardPresentation(
    {
      id: 'm3',
      eaten_at: '2026-11-29T11:45:00Z', // 18:45 VN
      meal_slot: 'dinner',
      total_kcal: 746,
      total_protein_g: 52,
      total_carb_g: 95,
      total_fat_g: 14,
      meal_log_items: [
        {
          id: 'i3a',
          pot_id: null,
          display_name: 'Cơm trắng',
          state: 'cooked',
          grams: 200,
          portion_fraction: null,
          kcal: 260,
          source: 'vn_fct',
          flags: [],
        },
        {
          id: 'i3b',
          pot_id: null,
          display_name: 'Ức gà luộc',
          state: 'cooked',
          grams: 180,
          portion_fraction: null,
          kcal: 297,
          source: 'usda',
          flags: [],
        },
        {
          id: 'i3c',
          pot_id: null,
          display_name: 'Chuối tiêu',
          state: 'raw',
          grams: 120,
          portion_fraction: null,
          kcal: 110,
          source: 'ai_estimate',
          flags: ['ai_estimate'],
        },
      ],
    },
    resolveItemAssetForTest,
  );
  assert.equal(multiIngredients.itemSummary, 'Cơm trắng, Ức gà luộc +1 món');
  assert.equal(multiIngredients.itemSummaryNames, 'Cơm trắng, Ức gà luộc');
  assert.equal(multiIngredients.extraItemsLabel, '+1 món');
  assert.equal(multiIngredients.assetId, 'fallback_meal_bowl');
  assert.equal(multiIngredients.itemCountBadge, 3);
  assert.equal(multiIngredients.hasAiEstimate, true);

  // 4. Meal with pot item (Thịt ba chỉ kho trứng vịt + Cơm trắng — dữ liệu thực tế trên S23 FE)
  // -> pot_thit_kho_trung + badge 2, giữ nguyên tên món đầy đủ không bị cắt +N món
  const potMeal = buildMealCardPresentation(
    {
      id: 'm4',
      eaten_at: '2026-11-29T07:42:00Z',
      meal_slot: 'lunch',
      total_kcal: 1608,
      total_protein_g: 81,
      total_carb_g: 103,
      total_fat_g: 95,
      meal_log_items: [
        {
          id: 'i4a',
          pot_id: 'pot-1',
          display_name: 'Thịt ba chỉ kho trứng vịt',
          state: 'cooked',
          grams: null,
          portion_fraction: 0.33,
          kcal: 1140,
          source: 'user',
          flags: [],
        },
        {
          id: 'i4b',
          pot_id: null,
          display_name: 'Cơm trắng',
          state: 'cooked',
          grams: 360,
          portion_fraction: null,
          kcal: 468,
          source: 'vn_fct',
          flags: [],
        },
      ],
    },
    resolveItemAssetForTest,
  );
  assert.equal(potMeal.assetId, 'pot_thit_kho_trung');
  assert.equal(potMeal.itemCountBadge, 2);
  assert.equal(potMeal.itemSummary, 'Thịt ba chỉ kho trứng vịt, Cơm trắng');
  assert.equal(potMeal.itemSummaryNames, 'Thịt ba chỉ kho trứng vịt, Cơm trắng');
  assert.equal(potMeal.extraItemsLabel, null);
  assert.equal(potMeal.kcalText, '1.608 kcal');
  assert.equal(formatMealItemPortion({ grams: null, portion_fraction: 0.33 }), '33% nồi');
  assert.equal(formatMealItemPortion({ grams: 180, portion_fraction: null }), '180g');

  // 5. Empty items edge case -> never guesses food name from kcal
  const emptyMeal = buildMealCardPresentation(
    {
      id: 'm5',
      eaten_at: 'invalid-date',
      meal_slot: null,
      total_kcal: 500,
      total_protein_g: 25,
      total_carb_g: 50,
      total_fat_g: 20,
      meal_log_items: [],
    },
    resolveItemAssetForTest,
  );
  assert.equal(emptyMeal.slotLabel, 'Bữa ăn');
  assert.equal(emptyMeal.timeLabel, '');
  assert.equal(emptyMeal.itemSummary, 'Chưa có chi tiết món');
  assert.equal(emptyMeal.assetId, 'fallback_meal_bowl');
  assert.equal(emptyMeal.itemCountBadge, null);
});

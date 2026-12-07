import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildConfirmationDisplayBlocks,
  buildConfirmationHeaderCopy,
  buildConfirmationItemCountLabel,
  buildConfirmationNutritionSummary,
  buildInitialExpandedRows,
  buildNextExpandedRowsForToggleAll,
  buildQuickStepperPresentation,
  computeExpandAllButtonState,
  evaluateConfirmationSubmitAction,
  formatFoodSourceLabel,
  getPantryHint,
  formatPotFractionCompact,
  resolveConfirmationItemIllustration,
  resolveConfirmationSessionUpdate,
} from '../src/lib/confirmationPresentation.ts';
import {
  resolveFoodIllustration,
  resolvePotIllustration,
} from '../src/assets/illustrationResolver.ts';
import {
  completeBottomSheetAnimation,
  createInitialBottomSheetLifecycle,
  requestBottomSheetVisibility,
} from '../src/components/ui/bottomSheetLifecycle.ts';

test('buildConfirmationHeaderCopy: returns accurate Vietnamese title, subtitle, tag and CTA for each intent/state', () => {
  const skelText = buildConfirmationHeaderCopy({
    isSkeleton: true,
    inputKind: 'text',
    intent: null,
    hasPotItem: false,
  });
  assert.equal(skelText.mode, 'skeleton');
  assert.equal(skelText.title, 'Đang phân tích...');
  assert.equal(skelText.modeTag, null);

  const skelAudio = buildConfirmationHeaderCopy({
    isSkeleton: true,
    inputKind: 'audio',
    intent: null,
    hasPotItem: false,
  });
  assert.equal(skelAudio.title, 'Đang nghe & phân tích...');

  const meal = buildConfirmationHeaderCopy({
    isSkeleton: false,
    inputKind: 'audio',
    intent: 'meal',
    hasPotItem: false,
  });
  assert.equal(meal.mode, 'meal');
  assert.equal(meal.title, 'Đã phân tích bữa ăn');
  assert.equal(meal.subtitle, 'Kiểm tra và điều chỉnh thông tin trước khi lưu.');
  assert.equal(meal.modeTag, null);
  assert.equal(meal.primaryCtaLabel, 'Xác nhận bữa ăn');

  const eatPot = buildConfirmationHeaderCopy({
    isSkeleton: false,
    inputKind: 'audio',
    intent: 'meal',
    hasPotItem: true,
  });
  assert.equal(eatPot.mode, 'eat_from_pot');
  assert.equal(eatPot.modeTag, 'Ăn từ Nồi');
  assert.equal(eatPot.primaryCtaLabel, 'Xác nhận bữa ăn');

  const cook = buildConfirmationHeaderCopy({
    isSkeleton: false,
    inputKind: 'text',
    intent: 'cook',
    hasPotItem: false,
  });
  assert.equal(cook.mode, 'cook');
  assert.equal(cook.title, 'Tạo Nồi mới');
  assert.equal(cook.modeTag, 'Nấu mẻ');
  assert.equal(cook.primaryCtaLabel, 'Tạo Nồi mới');
});

test('buildConfirmationNutritionSummary: preserves real total kcal and computes 4-4-9 energy share safely', () => {
  // Real meal where DB total kcal (629) intentionally differs slightly from 4-4-9 sum (618)
  const vm = buildConfirmationNutritionSummary({
    kcal: 629,
    protein_g: 32,
    carb_g: 82,
    fat_g: 18,
  });
  // Total kcal MUST come from totals.kcal, NEVER overridden by 4-4-9
  assert.equal(vm.totalKcal, 629);
  assert.equal(vm.totalKcalText, '629');
  // 32*4 = 128, 82*4 = 328, 18*9 = 162 -> total = 618
  assert.equal(vm.macroEnergyTotal, 618);
  assert.equal(vm.hasEnergyBreakdown, true);
  assert.equal(vm.compactLine, '629 kcal · Đạm 32g · TB 82g · Béo 18g');

  assert.deepEqual(
    vm.macros.map((m) => [m.kind, m.gramsText, m.energyKcal, m.sharePct]),
    [
      ['protein', '32 g', 128, 21],
      ['carb', '82 g', 328, 53],
      ['fat', '18 g', 162, 26],
    ],
  );
  for (const m of vm.macros) {
    assert.ok(m.accessibilityLabel.includes('tỷ trọng năng lượng'));
    assert.ok(!m.accessibilityLabel.includes('mục tiêu'));
  }

  // Large pot totals format with Vietnamese thousands separator
  const potVm = buildConfirmationNutritionSummary({
    kcal: 3420.4,
    protein_g: 186,
    carb_g: 28,
    fat_g: 284,
  });
  assert.equal(potVm.totalKcalText, '3.420');
  assert.equal(potVm.macros[0].gramsText, '186 g');
});

test('buildConfirmationNutritionSummary: handles 0, negative, NaN, Infinity and nullish totals without NaN/Infinity', () => {
  const zeroVm = buildConfirmationNutritionSummary({
    kcal: 0,
    protein_g: 0,
    carb_g: 0,
    fat_g: 0,
  });
  assert.equal(zeroVm.totalKcal, 0);
  assert.equal(zeroVm.totalKcalText, '0');
  assert.equal(zeroVm.macroEnergyTotal, 0);
  assert.equal(zeroVm.hasEnergyBreakdown, false);
  for (const m of zeroVm.macros) {
    assert.equal(m.sharePct, 0);
    assert.equal(Number.isFinite(m.energyKcal), true);
  }

  const invalidVm = buildConfirmationNutritionSummary({
    kcal: Number.NaN,
    protein_g: -5,
    carb_g: Number.POSITIVE_INFINITY,
    fat_g: Number.NaN,
  });
  assert.equal(invalidVm.totalKcal, 0);
  assert.equal(invalidVm.totalKcalText, '0');
  assert.equal(invalidVm.hasEnergyBreakdown, false);
  for (const m of invalidVm.macros) {
    assert.equal(m.grams, 0);
    assert.equal(m.sharePct, 0);
  }

  const nullVm = buildConfirmationNutritionSummary(null);
  assert.equal(nullVm.totalKcalText, '0');
});

test('formatFoodSourceLabel: renders everyday Vietnamese labels without leaking internal terms and distinguishes all 4 source categories', () => {
  const vnFct = formatFoodSourceLabel('vn_fct');
  const usda = formatFoodSourceLabel('usda');
  const label = formatFoodSourceLabel('label');
  const user = formatFoodSourceLabel('user');
  const ai = formatFoodSourceLabel('ai_estimate');
  const pot = formatFoodSourceLabel('user', { isPotRow: true });
  const oil = formatFoodSourceLabel('vn_fct', { isOilSuggestion: true });

  // No internal technical jargon
  for (const text of [vnFct, usda, label, user, ai, pot, oil]) {
    assert.ok(!/vn_fct|vn fct|usda|fdc/i.test(text), `Leaked internal term in: ${text}`);
  }

  // Distinct categories for DB, label, user, AI estimate
  assert.equal(vnFct, usda);
  assert.notEqual(vnFct, label);
  assert.notEqual(vnFct, user);
  assert.notEqual(vnFct, ai);
  assert.notEqual(label, user);
  assert.notEqual(label, ai);
  assert.notEqual(user, ai);
  assert.ok(pot.includes('Nồi'));
  assert.ok(oil.includes('gợi ý'));
});

test('buildQuickStepperPresentation: preserves exact step deltas and minimums for normal, oil, pot-fraction and pot-cooked-grams', () => {
  const normal = buildQuickStepperPresentation({
    display_name: 'Ức gà luộc',
    grams: 200,
    potId: null,
    portionFraction: null,
    potTotalCookedGrams: null,
    isOilSuggestion: false,
  });
  assert.equal(normal.mode, 'grams');
  assert.equal(normal.valueLabel, '200g');
  assert.equal(normal.stepDelta, 50);
  assert.equal(normal.minValue, 10);

  const oil = buildQuickStepperPresentation({
    display_name: 'Dầu ăn thực vật',
    grams: 10,
    potId: null,
    portionFraction: null,
    potTotalCookedGrams: null,
    isOilSuggestion: true,
  });
  assert.equal(oil.mode, 'grams');
  assert.equal(oil.valueLabel, '10g');
  assert.equal(oil.stepDelta, 5);
  assert.equal(oil.minValue, 1);

  const potFraction = buildQuickStepperPresentation({
    display_name: 'Thịt kho trứng',
    grams: 0,
    potId: 'pot-1',
    portionFraction: 1 / 3,
    potTotalCookedGrams: null,
    isOilSuggestion: false,
  });
  assert.equal(potFraction.mode, 'pot_fraction');
  assert.equal(potFraction.valueLabel, '1/3');
  assert.equal(potFraction.stepDelta, 5);
  assert.equal(potFraction.minValue, 5);

  const potCookedGrams = buildQuickStepperPresentation({
    display_name: 'Cá kho tộ',
    grams: 250,
    potId: 'pot-2',
    portionFraction: 250 / 900,
    potTotalCookedGrams: 900,
    isOilSuggestion: false,
  });
  assert.equal(potCookedGrams.mode, 'pot_grams');
  assert.equal(potCookedGrams.valueLabel, '250g');
  assert.equal(potCookedGrams.stepDelta, 50);
  assert.equal(potCookedGrams.minValue, 10);

  assert.equal(formatPotFractionCompact(0.5), '1/2');
  assert.equal(formatPotFractionCompact(0.25), '1/4');
  assert.equal(formatPotFractionCompact(0.35), '35%');
  assert.equal(formatPotFractionCompact(null), '0%');
});

test('D15 expand-all / collapse-all state machine and initial auto-expand rules', () => {
  const ids = ['a', 'b', 'c'];

  // Hidden in skeleton, empty, or keyboardOpen
  assert.equal(
    computeExpandAllButtonState({ itemIds: ids, expandedRows: {}, isSkeleton: true, keyboardOpen: false }).visible,
    false,
  );
  assert.equal(
    computeExpandAllButtonState({ itemIds: [], expandedRows: {}, isSkeleton: false, keyboardOpen: false }).visible,
    false,
  );
  assert.equal(
    computeExpandAllButtonState({ itemIds: ids, expandedRows: {}, isSkeleton: false, keyboardOpen: true }).visible,
    false,
  );

  // None expanded -> Chỉnh chi tiết (expand_all)
  const noneOpen = computeExpandAllButtonState({
    itemIds: ids,
    expandedRows: {},
    isSkeleton: false,
    keyboardOpen: false,
  });
  assert.equal(noneOpen.visible, true);
  assert.equal(noneOpen.label, 'Chỉnh chi tiết');
  assert.equal(noneOpen.nextAction, 'expand_all');

  // Partially expanded -> Chỉnh chi tiết (opens remaining rows)
  const partialOpen = computeExpandAllButtonState({
    itemIds: ids,
    expandedRows: { b: true },
    isSkeleton: false,
    keyboardOpen: false,
  });
  assert.equal(partialOpen.label, 'Chỉnh chi tiết');
  assert.equal(partialOpen.nextAction, 'expand_all');
  assert.deepEqual(buildNextExpandedRowsForToggleAll(ids, { b: true }), {
    a: true,
    b: true,
    c: true,
  });

  // All expanded -> Thu gọn chi tiết (collapses all)
  const allOpen = computeExpandAllButtonState({
    itemIds: ids,
    expandedRows: { a: true, b: true, c: true },
    isSkeleton: false,
    keyboardOpen: false,
  });
  assert.equal(allOpen.allExpanded, true);
  assert.equal(allOpen.label, 'Thu gọn chi tiết');
  assert.equal(allOpen.nextAction, 'collapse_all');
  assert.deepEqual(buildNextExpandedRowsForToggleAll(ids, { a: true, b: true, c: true }), {});

  // Auto-expand on parse load ONLY for ai_estimate and low_confidence
  const auto = buildInitialExpandedRows([
    { localId: 'ok', flags: [] },
    { localId: 'ai', flags: ['ai_estimate'] },
    { localId: 'low', flags: ['low_confidence'] },
    { localId: 'oil', flags: ['oil_suggestion'] },
  ]);
  assert.deepEqual(auto, { ai: true, low: true });
});

test('buildConfirmationDisplayBlocks: groups decomposed dishes separately while merging consecutive regular items', () => {
  const makeRow = (localId, decomposedFrom = null, flags = []) => ({
    localId,
    display_name: localId,
    grams: 100,
    state: 'cooked',
    potId: null,
    portionFraction: null,
    potTotalCookedGrams: null,
    decomposedFrom,
    isOilSuggestion: false,
    source: 'vn_fct',
    flags,
    nutrition: { kcal: 100, protein_g: 10, carb_g: 10, fat_g: 2 },
  });

  const blocks = buildConfirmationDisplayBlocks([
    makeRow('r1'),
    makeRow('r2'),
    makeRow('d1', 'Bún bò Huế', ['decomposed']),
    makeRow('d2', 'bún bò huế', ['decomposed']),
    makeRow('r3'),
  ]);

  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].kind, 'single_group');
  assert.deepEqual(blocks[0].rows.map((r) => r.localId), ['r1', 'r2']);
  assert.equal(blocks[1].kind, 'decomposed_group');
  assert.equal(blocks[1].dishName, 'Bún bò Huế');
  assert.deepEqual(blocks[1].rows.map((r) => r.localId), ['d1', 'd2']);
  assert.equal(blocks[2].kind, 'single_group');
  assert.deepEqual(blocks[2].rows.map((r) => r.localId), ['r3']);
});

test('V03 Illustration consistency in Confirmation: respects user-selected raw/cooked state across all 10 verified cases while preserving global resolver & D11', () => {
  const resolvers = {
    resolveFood: (query) => resolveFoodIllustration(query).assetId,
    resolvePot: (name) => resolvePotIllustration(name).assetId,
  };
  const resolveItem = (params) => resolveConfirmationItemIllustration(params, resolvers);

  // 1. Ức gà phi lê: raw / cooked
  assert.equal(
    resolveItem({ name: 'Ức gà phi lê', state: 'raw', source: 'usda' }),
    'ing_chicken_breast',
  );
  assert.equal(
    resolveItem({ name: 'Ức gà phi lê', state: 'cooked', source: 'usda' }),
    'ing_chicken_breast_cooked',
  );

  // 2. Ức gà luộc chuyển sang raw (V03 fix: ưu tiên trạng thái raw người dùng chọn)
  assert.equal(
    resolveItem({ name: 'Ức gà luộc', state: 'raw', source: 'usda' }),
    'ing_chicken_breast',
  );
  // Global locked resolver vẫn giữ nguyên hành vi cũ (không sửa illustrationResolver.ts)
  assert.equal(
    resolveFoodIllustration({ name: 'Ức gà luộc', state: 'raw', source: 'usda' }).assetId,
    'ing_chicken_breast_cooked',
  );

  // 3. Thịt ba chỉ chín chuyển sang raw (và thịt nạc vai chín -> ing_pork_lean)
  assert.equal(
    resolveItem({ name: 'Thịt ba chỉ chín', state: 'raw', source: 'vn_fct' }),
    'ing_pork_belly',
  );
  assert.equal(
    resolveItem({ name: 'Thịt nạc vai heo chín', state: 'raw', source: 'usda' }),
    'ing_pork_lean',
  );
  assert.equal(
    resolveItem({ name: 'Thịt ba chỉ', state: 'cooked', source: 'vn_fct' }),
    'ing_pork_cooked',
  );

  // 4. Rau muống luộc chuyển sang raw
  assert.equal(
    resolveItem({ name: 'Rau muống luộc', state: 'raw', source: 'vn_fct' }),
    'ing_leafy_greens',
  );
  assert.equal(
    resolveItem({ name: 'Rau muống sống', state: 'cooked', source: 'vn_fct' }),
    'ing_leafy_greens_boiled',
  );

  // 5. Cá hồi áp chảo (D11.3: không dùng cá sống đại diện cho cá chín; vẫn fallback an toàn)
  assert.equal(
    resolveItem({ name: 'Cá hồi áp chảo', state: 'cooked', source: 'usda' }),
    'fallback_protein_group',
  );
  assert.equal(
    resolveItem({ name: 'Cá hồi áp chảo', state: 'raw', source: 'usda' }),
    'fallback_protein_group',
  );
  // Tôm luộc chuyển sang raw -> D11.2 fallback_protein_group (không hiện tôm chín đỏ cam)
  assert.equal(
    resolveItem({ name: 'Tôm luộc', state: 'raw', source: 'usda' }),
    'fallback_protein_group',
  );
  assert.equal(
    resolveItem({ name: 'Tôm thẻ tươi', state: 'raw', source: 'vn_fct' }),
    'fallback_protein_group',
  );

  // 6. Cơm trắng & Gạo tẻ (đảo chiều nhất quán cả 2 hướng)
  assert.equal(
    resolveItem({ name: 'Cơm trắng', state: 'cooked', source: 'vn_fct' }),
    'ing_white_rice',
  );
  assert.equal(
    resolveItem({ name: 'Cơm trắng', state: 'raw', source: 'vn_fct' }),
    'ing_rice_grain',
  );
  assert.equal(
    resolveItem({ name: 'Gạo tẻ', state: 'raw', source: 'vn_fct' }),
    'ing_rice_grain',
  );
  assert.equal(
    resolveItem({ name: 'Gạo tẻ', state: 'cooked', source: 'vn_fct' }),
    'ing_white_rice',
  );

  // 7. Món Nồi
  assert.equal(
    resolveItem({ name: 'Thịt ba chỉ kho trứng vịt', state: 'cooked', source: 'user', isPot: true }),
    'pot_thit_kho_trung',
  );
  assert.equal(
    resolveItem({ name: 'Cá kho tộ', state: 'cooked', source: 'user', isPot: true }),
    'pot_ca_kho_to',
  );
  assert.equal(resolvePotIllustration('Cá kho tộ').assetId, 'pot_ca_kho_to');

  // 8. Món ghép & Composite Dish Guard (không bị phá vỡ dù đổi state)
  assert.equal(
    resolveItem({ name: 'Canh gà', state: 'raw', source: 'vn_fct' }),
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveItem({ name: 'Mì tôm', state: 'cooked', source: 'vn_fct' }),
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveItem({ name: 'Salad ức gà', state: 'raw', source: 'vn_fct' }),
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveItem({ name: 'Bún bò Huế', state: 'cooked', source: 'vn_fct' }),
    'dish_bun_bo_hue',
  );

  // 9. AI estimate
  assert.equal(
    resolveItem({ name: 'xúc xích', state: 'cooked', source: 'ai_estimate' }),
    'fallback_meal_bowl',
  );

  // 10. Sản phẩm đóng gói & nhãn M5
  assert.equal(
    resolveItem({ name: 'Sữa chua không đường', state: 'na', source: 'label' }),
    'fallback_packaged_item',
  );
  assert.equal(
    resolveItem({ name: 'Whey protein', state: 'na', source: 'usda' }),
    'ing_whey_protein',
  );
  assert.equal(
    resolveItem({ name: 'Sữa tươi không đường', state: 'na', source: 'vn_fct' }),
    'ing_milk_carton',
  );
});

test('V03 switches fried egg artwork in both directions with the original display name', () => {
  const resolvers = {
    resolveFood: (query) => resolveFoodIllustration(query).assetId,
    resolvePot: (name) => resolvePotIllustration(name).assetId,
  };
  const egg = { name: 'Trứng gà ốp la', source: 'usda' };
  for (const [state, asset] of [
    ['cooked', 'ing_egg_fried'],
    ['raw', 'ing_eggs'],
    ['cooked', 'ing_egg_fried'],
  ]) {
    assert.equal(resolveConfirmationItemIllustration({ ...egg, state }, resolvers), asset);
  }
});

test('V01 row layout allows all three macro labels to wrap without truncation', () => {
  const row = readFileSync(new URL('../src/components/ConfirmationItemRow.tsx', import.meta.url), 'utf8');
  const macroText = row.match(/style=\{styles\.macroStrip\}[\s\S]*?(<Text\b[\s\S]*?)<\/Pressable>/)?.[1];
  assert.ok(macroText, 'Expected macro labels in the compact food row');
  for (const field of ['protein_g', 'carb_g', 'fat_g']) {
    assert.ok(macroText.includes(`row.nutrition.${field}`), field);
  }
  assert.doesNotMatch(macroText, /numberOfLines|ellipsizeMode|adjustsFontSizeToFit/);
  assert.match(row, /macroStrip:\s*\{[^}]*flexWrap:\s*'wrap'/);
});

test('V02 buildConfirmationItemCountLabel: formats dynamic meal/cook counts and hides in skeleton or empty state', () => {
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 4, isCookMode: false, isSkeleton: false }),
    'Thực phẩm — 4 món',
  );
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 1, isCookMode: false, isSkeleton: false }),
    'Thực phẩm — 1 món',
  );
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 3, isCookMode: true, isSkeleton: false }),
    'Nguyên liệu — 3 món',
  );
  // Skeleton & empty state must return null
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 4, isCookMode: false, isSkeleton: true }),
    null,
  );
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 0, isCookMode: false, isSkeleton: false }),
    null,
  );
  assert.equal(
    buildConfirmationItemCountLabel({ itemCount: 0, isCookMode: true, isSkeleton: false }),
    null,
  );
});

test('Modal handoff lifecycle: Confirmation closes cleanly and notifies onDismissed strictly once before next modal opens', () => {
  let state = createInitialBottomSheetLifecycle(false);

  // Open Confirmation after Voice dismissed
  const openRes = requestBottomSheetVisibility(state, true);
  assert.equal(openRes.action, 'start_open');
  state = openRes.nextState;
  state = completeBottomSheetAnimation(state, { kind: 'open', token: state.token, finished: true }).nextState;
  assert.equal(state.phase, 'open');
  assert.equal(state.mounted, true);

  // User cancels or saves -> close starts (mounted stays true during 190ms close animation so snapshot is preserved)
  const closeRes = requestBottomSheetVisibility(state, false);
  assert.equal(closeRes.action, 'start_close');
  assert.equal(closeRes.nextState.mounted, true);
  state = closeRes.nextState;

  // Close finishes -> onDismissed notifies strictly once and unmounts native Modal
  const doneClose = completeBottomSheetAnimation(state, { kind: 'close', token: state.token, finished: true });
  assert.equal(doneClose.shouldNotifyDismissed, true);
  assert.equal(doneClose.nextState.mounted, false);
  assert.equal(doneClose.nextState.phase, 'dismissed');
  state = doneClose.nextState;

  // Next Confirmation session opens cleanly with incremented token
  const reopenRes = requestBottomSheetVisibility(state, true);
  assert.equal(reopenRes.action, 'start_open');
  assert.equal(reopenRes.nextState.mounted, true);
  assert.ok(reopenRes.nextState.token > state.token);
});

test('Busy lock, synchronous duplicate submit guard, and session snapshot/reset rules', () => {
  // Busy lock blocks double submit both via React `saving` and synchronous `syncLocked`
  assert.deepEqual(
    evaluateConfirmationSubmitAction({ saving: true, syncLocked: false, itemCount: 2 }),
    { allowed: false, reason: 'busy' },
  );
  assert.deepEqual(
    evaluateConfirmationSubmitAction({ saving: false, syncLocked: true, itemCount: 2 }),
    { allowed: false, reason: 'busy' },
  );
  // Empty items blocked with reason='empty' (so validation error can display without locking guard)
  assert.deepEqual(
    evaluateConfirmationSubmitAction({ saving: false, syncLocked: false, itemCount: 0 }),
    { allowed: false, reason: 'empty' },
  );
  assert.deepEqual(
    evaluateConfirmationSubmitAction({ saving: false, syncLocked: false, itemCount: 3 }),
    { allowed: true, reason: 'ok' },
  );

  const parseA = { request_id: 'a' };
  const parseB = { request_id: 'b' };

  // Closing (visible=false) keeps snapshot so 190ms slide-down never flashes empty state
  assert.equal(
    resolveConfirmationSessionUpdate({
      visible: false,
      loading: false,
      parseResult: null,
      lastAppliedParse: parseA,
    }),
    'keep_snapshot',
  );

  // Opening skeleton for text parse resets cleanly
  assert.equal(
    resolveConfirmationSessionUpdate({
      visible: true,
      loading: true,
      parseResult: null,
      lastAppliedParse: parseA,
    }),
    'enter_skeleton',
  );

  // Applying same parse object does not wipe user edits
  assert.equal(
    resolveConfirmationSessionUpdate({
      visible: true,
      loading: false,
      parseResult: parseA,
      lastAppliedParse: parseA,
    }),
    'noop',
  );

  // New parse result resets state for the new Confirmation session
  assert.equal(
    resolveConfirmationSessionUpdate({
      visible: true,
      loading: false,
      parseResult: parseB,
      lastAppliedParse: parseA,
    }),
    'apply_parse',
  );
});

test('candidate changes distinguish the selected pantry food from other pantry suggestions', () => {
  const row = { potId: null, isOilSuggestion: false, selectedFoodId: 'a',
    candidates: [{ food_id: 'a', in_pantry: true }, { food_id: 'b', in_pantry: false }] };
  assert.equal(getPantryHint(row), 'Trong Tủ đồ');
  assert.equal(getPantryHint({ ...row, selectedFoodId: 'b' }), 'Có gợi ý trong Tủ đồ');
  assert.equal(getPantryHint({ ...row, candidates: [] }), null);
  assert.equal(getPantryHint({ ...row, potId: 'pot' }), null);
  assert.equal(getPantryHint({ ...row, isOilSuggestion: true }), null);
});

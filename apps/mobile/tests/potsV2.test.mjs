import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { resolvePotIllustration } from '../src/assets/illustrationResolver.ts';
import {
  completeBottomSheetAnimation,
  createInitialBottomSheetLifecycle,
  requestBottomSheetVisibility,
} from '../src/components/ui/bottomSheetLifecycle.ts';

// Metro resolves extensionless TS imports. Use the same generated shared file in Node.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      specifier === '../shared/nutrition' && context.parentURL?.endsWith('/potPresentation.ts')
        ? '../shared/nutrition.ts'
        : specifier,
      context,
    );
  },
});
const {
  applyPotUpdate,
  buildPotMealInput,
  getPotFractionChoices,
  getPotListView,
  getPotPortionDefaults,
  getPotPortionPreview,
  getPotPortionSelection,
  getPotSummary,
  parseCookedPotWeight,
  requestPotSheet,
} = await import('../src/lib/potPresentation.ts');
hooks.deregister();

const pot = {
  id: 'a-pot',
  name: 'Cá kho tộ',
  status: 'active',
  consumed_fraction: 0.3349,
  planned_servings: 6,
  total_raw_grams: 1250,
  total_cooked_grams: 900,
  total_kcal: 960,
  total_protein_g: 90,
  total_carb_g: 60,
  total_fat_g: 40,
};

test('Pots list uses the active count on either tab and distinguishes loading, empty and failure', () => {
  const finished = { ...pot, id: 'another-pot', status: 'finished' };
  const lists = { active: [pot], finished: [finished] };
  assert.deepEqual(getPotListView(lists, 'active', null), { items: [pot], activeCount: 1, state: 'list' });
  assert.deepEqual(getPotListView(lists, 'finished', null), { items: [finished], activeCount: 1, state: 'list' });
  assert.deepEqual(getPotListView(null, 'active', null), { items: [], activeCount: undefined, state: 'loading' });
  assert.equal(getPotListView(null, 'finished', 'Offline').state, 'error');
  assert.equal(getPotListView({ active: [pot], finished: [] }, 'finished', 'Offline').state, 'error');
  assert.equal(getPotListView({ active: [pot], finished: [] }, 'finished', null, true).state, 'loading');
  assert.equal(getPotListView(lists, 'active', 'Offline').state, 'list');
  for (const tab of ['active', 'finished']) {
    assert.deepEqual(getPotListView({ active: [], finished: [] }, tab, null), {
      items: [], activeCount: 0, state: 'empty',
    });
  }
});

test('an API result moves a finished or reopened pot once and keeps weight edits in place', () => {
  const other = { ...pot, id: 'other' };
  const lists = { active: [other, pot], finished: [] };
  const weighed = { ...pot, total_cooked_grams: 900.5 };
  const weighedLists = applyPotUpdate(lists, weighed);
  assert.deepEqual(weighedLists, { active: [other, weighed], finished: [] });
  const finished = { ...weighed, status: 'finished' };
  const finishedLists = applyPotUpdate(weighedLists, finished);
  assert.deepEqual(finishedLists, { active: [other], finished: [finished] });
  assert.equal(getPotListView(finishedLists, 'finished', null).activeCount, 1);
  const reopened = applyPotUpdate(finishedLists, weighed);
  assert.deepEqual(reopened, { active: [weighed, other], finished: [] });
  assert.equal(getPotListView(reopened, 'active', null).activeCount, 2);
  assert.deepEqual(applyPotUpdate(finishedLists, finished), finishedLists);
});

test('card uses the underlying remaining fraction for parts and labels total and per-serving kcal separately', () => {
  const summary = getPotSummary(pot);
  assert.equal(summary.remainingFraction, 0.6651);
  assert.equal(summary.remainingPct, 67);
  assert.equal(summary.servingsRemaining, 6 * 0.6651);
  assert.equal(summary.totalKcal, 960);
  assert.equal(summary.kcalPerServing, 160);
  assert.equal(summary.rawGrams, 1250);
  assert.equal(summary.cookedGrams, 900);
});

test('card suppresses missing or invalid measurements and keeps valid zero kcal', () => {
  for (const invalid of [null, undefined, 0, -1, NaN, Infinity]) {
    const summary = getPotSummary({
      ...pot, planned_servings: invalid, total_cooked_grams: invalid, total_raw_grams: invalid,
      total_kcal: 0,
    });
    assert.equal(summary.plannedServings, null);
    assert.equal(summary.servingsRemaining, null);
    assert.equal(summary.kcalPerServing, null);
    assert.equal(summary.rawGrams, null);
    assert.equal(summary.cookedGrams, null);
    assert.equal(summary.totalKcal, 0);
    assert.equal(summary.remainingPct, 67);
  }
  assert.equal(getPotSummary({ ...pot, total_kcal: Infinity }).totalKcal, null);
  assert.equal(getPotSummary({ ...pot, planned_servings: Number.MIN_VALUE }).kcalPerServing, null);
  assert.equal(getPotSummary({ ...pot, total_kcal: 0 }).kcalPerServing, 0);
  assert.equal(getPotSummary({ ...pot, consumed_fraction: NaN }).remainingPct, 100);
  assert.equal(getPotSummary({ ...pot, consumed_fraction: 1.2 }).remainingPct, 0);
});

test('finished display zero remaining even when manually finished early; reopening uses recorded consumption', () => {
  const finished = getPotSummary({ ...pot, status: 'finished' });
  assert.equal(finished.isFinished, true);
  assert.equal(finished.remainingFraction, 0);
  assert.equal(finished.servingsRemaining, 0);
  assert.equal(finished.totalKcal, 960);
  assert.equal(getPotSummary(pot).remainingFraction, 0.6651);
});

test('cooked weight accepts the existing decimal formats, rejects invalid values and clears on blank', () => {
  assert.equal(parseCookedPotWeight(' 900,5 '), 900.5);
  assert.equal(parseCookedPotWeight('900.5'), 900.5);
  assert.equal(parseCookedPotWeight(' '), null);
  for (const invalid of ['0', '-0.1', 'NaN', 'Infinity', '900,5,5']) {
    assert.equal(parseCookedPotWeight(invalid), undefined);
  }
});

test('portion defaults and quick fractions keep the baseline choices and remaining thresholds', () => {
  assert.deepEqual(getPotPortionDefaults(900, 6), {
    mode: 'grams', fraction: 1 / 6, label: '1 suất (1/6)', grams: 150,
  });
  assert.deepEqual(getPotPortionDefaults(null, null), {
    mode: 'fraction', fraction: 1 / 3, label: '1/3 nồi', grams: 250,
  });
  assert.equal(getPotPortionDefaults(200, null).grams, 66);
  assert.equal(getPotPortionDefaults(10, 5).grams, 50);
  const choices = getPotFractionChoices(4, 0.0833);
  assert.deepEqual(choices.map(({ key }) => key), ['1-serving', '1/2', '1/3', '1/5', 'remaining']);
  assert.equal(choices.at(-1).value, 0.0833);
  for (const remaining of [0.05, 0.98]) {
    assert.deepEqual(getPotFractionChoices(null, remaining).map(({ key }) => key), ['1/2', '1/3', '1/4', '1/5']);
  }
});

test('gram and fraction previews use only the selected portion and preserve the exact meal input', () => {
  const preview = getPotPortionPreview(pot, 'grams', 250, 1 / 2);
  assert.deepEqual(preview, { fraction: 0.2778, kcal: 266.7, protein_g: 25, carb_g: 16.7, fat_g: 11.1 });
  assert.equal(getPotSummary(pot).totalKcal, 960);
  assert.equal(getPotPortionPreview(pot, 'grams', 0, 1 / 2), null);

  const selection = getPotPortionSelection(pot, 'grams', 250, '1/2 nồi', preview);
  assert.deepEqual(buildPotMealInput(selection), {
    inputKind: 'pot',
    transcript: 'Cá kho tộ (250g (28%))',
    wasEdited: false,
    items: [{
      food_id: null, pot_id: pot.id, display_name: pot.name, raw_name: pot.name, state: 'cooked',
      grams: 250, portion_fraction: 0.2778, kcal: 266.7, protein_g: 25, carb_g: 16.7, fat_g: 11.1,
      source: 'user', confidence: 1, flags: [],
    }],
  });

  const fractionPreview = getPotPortionPreview(pot, 'fraction', 250, 1 / 3);
  assert.deepEqual(fractionPreview, { fraction: 0.3333, kcal: 320, protein_g: 30, carb_g: 20, fat_g: 13.3 });
  const fractionSelection = getPotPortionSelection(pot, 'fraction', 250, '1/3 nồi', fractionPreview);
  assert.equal(fractionSelection.label, '1/3 nồi');
  assert.equal(fractionSelection.cookedGrams, 300);
  assert.equal(getPotPortionSelection({ ...pot, total_cooked_grams: null }, 'fraction', 250,
    '1/3 nồi', fractionPreview).cookedGrams, null);
});

test('Pots sheet keeps a single snapshot through the shared close animation before releasing the modal gate', () => {
  const open = requestPotSheet(null, { kind: 'portion', pot });
  const closing = requestPotSheet(open, null);
  assert.equal(open.visible, true);
  assert.equal(closing.visible, false);
  assert.equal(closing.pot, pot);
  assert.equal(requestPotSheet(closing, { kind: 'weight', pot }), closing);
  const initial = createInitialBottomSheetLifecycle(true);
  const nativeClosing = requestBottomSheetVisibility(initial, closing.visible).nextState;
  assert.equal(nativeClosing.mounted, true);
  const dismissed = completeBottomSheetAnimation(nativeClosing, {
    kind: 'close', token: nativeClosing.token, finished: true,
  });
  assert.equal(dismissed.nextState.mounted, false);
  assert.equal(dismissed.shouldNotifyDismissed, true);
  assert.equal(requestPotSheet(null, { kind: 'weight', pot }).visible, true);
});

test('Pots illustrations recognize five cooked designs and default to clay for unknown pots', () => {
  for (const [name, asset] of [
    ['Thịt kho trứng', 'pot_thit_kho_trung'],
    ['Cá kho tộ', 'pot_ca_kho_to'],
    ['Canh rau ngót', 'pot_canh_rau'],
    ['Canh chua cá', 'pot_canh_chua'],
    ['Rau xào', 'pot_mon_xao'],
    ['Nồi nhà mình', 'fallback_pot_clay'],
    ['Ức gà phi lê', 'fallback_pot_clay'],
  ]) {
    assert.equal(resolvePotIllustration(name).assetId, asset);
  }
});

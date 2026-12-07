import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import {
  completeBottomSheetAnimation,
  createInitialBottomSheetLifecycle,
  requestBottomSheetVisibility,
} from '../src/components/ui/bottomSheetLifecycle.ts';
import {
  canRunProfileAction,
  changeProfileReminders,
  getNextProfileEditorPhase,
} from '../src/lib/profileUiFlow.ts';
import { calcMifflinStJeorTargets } from '../src/shared/nutrition.ts';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromProfile = context.parentURL?.endsWith('/profilePresentation.ts');
    const runtimeImports = ['../shared/nutrition', '../shared/outbox', '../theme/formatters'];
    return nextResolve(fromProfile && runtimeImports.includes(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
const {
  buildProfilePayload,
  getProfileSummary,
  getTargetMacroShares,
  OIL_PRESETS,
  RICE_PRESETS,
  ricePortionPatch,
  validateCustomPortion,
  validateProfileBody,
  validateProfileReminders,
  validateProfileTargets,
} = await import('../src/lib/profilePresentation.ts');
hooks.deregister();

const fixture = {
  display_name: '  Hồ sơ mẫu  ',
  sex: 'female',
  birth_year: 1998,
  height_cm: 175,
  weight_kg: 70.5,
  goal_direction: 'gain',
  activity_level: 'moderate',
  target_overridden: true,
  target_kcal: 2480,
  target_protein_g: 120,
  target_carb_g: 250,
  target_fat_g: 66,
  portion_prefs: { bat_com_g: 275, muong_g: 10 },
  default_oil_g: 12.5,
  reminder_times: ['07:30', '18:30'],
  tz: 'Asia/Ho_Chi_Minh',
};

test('Profile summary shows measured values, neutral BMI and actual targets in Vietnamese', () => {
  assert.deepEqual(getProfileSummary(fixture, 'sample@example.invalid'), {
    name: 'Hồ sơ mẫu', goal: 'Tăng cơ', activity: '3–5 buổi',
    weight: '70,5 kg', height: '175 cm', bmi: '23,0',
    kcal: '2.480 kcal / ngày', protein: '120 g', carb: '250 g', fat: '66 g',
  });
});

test('Profile summary keeps long identity and hides missing, non-finite and invalid numbers', () => {
  const email = 'ho-so-voi-dia-chi-email-that-dai@example.invalid';
  const missing = getProfileSummary(null, email);
  assert.equal(missing.name, email);
  assert.equal(missing.goal, undefined);
  for (const key of ['weight', 'height', 'bmi', 'kcal', 'protein', 'carb', 'fat']) assert.equal(missing[key], '—');
  const partial = getProfileSummary({
    ...fixture, display_name: ' ', height_cm: Infinity, weight_kg: 0,
    target_kcal: NaN, target_protein_g: 0, target_carb_g: undefined, target_fat_g: -1,
  }, email);
  assert.equal(partial.name, email);
  assert.equal(partial.bmi, '—');
  assert.equal(partial.kcal, '—');
  assert.equal(partial.protein, '0 g');
  assert.equal(partial.carb, '—');
  assert.equal(partial.fat, '—');
});

test('Macro bars use 4–4–9 target energy shares and omit unusable data', () => {
  const shares = getTargetMacroShares(fixture);
  assert.deepEqual(shares, [480 / 2074, 1000 / 2074, 594 / 2074]);
  assert.equal(getTargetMacroShares(null), null);
  assert.equal(getTargetMacroShares({ ...fixture, target_carb_g: -1 }), null);
  assert.equal(getTargetMacroShares({ ...fixture, target_fat_g: NaN }), null);
  assert.equal(getTargetMacroShares({ target_protein_g: 0, target_carb_g: 0, target_fat_g: 0 }), null);
});

test('Portion presets and custom rice/oil keep the existing quantities, bounds and rounding', () => {
  assert.deepEqual(RICE_PRESETS.map(({ grams }) => grams), [150, 180, 220]);
  assert.deepEqual(OIL_PRESETS.map(({ grams }) => grams), [5, 10, 15]);
  assert.deepEqual(validateCustomPortion('rice', '275,5'), { value: 276 });
  assert.deepEqual(validateCustomPortion('oil', '12,5'), { value: 12.5 });
  assert.deepEqual(validateCustomPortion('oil', '0'), { value: 0 });
  assert.ok(validateCustomPortion('rice', '49').error);
  assert.ok(validateCustomPortion('rice', '601').error);
  assert.ok(validateCustomPortion('oil', '101').error);
  assert.deepEqual(ricePortionPatch(fixture, 220), { portion_prefs: { bat_com_g: 220, muong_g: 10 } });
});

test('Body editor keeps validation, decimal input and the original save patch', () => {
  const draft = { name: '  Tên mẫu ', sex: 'female', year: '1998', height: '175,5', weight: '70,5' };
  assert.deepEqual(validateProfileBody(draft), { value: {
    display_name: 'Tên mẫu', sex: 'female', birth_year: 1998, height_cm: 175.5, weight_kg: 70.5,
  } });
  assert.deepEqual(validateProfileBody({ ...draft, year: '2021' }), { error: 'Năm sinh từ 1930–2020.' });
  assert.deepEqual(validateProfileBody({ ...draft, height: '79' }), { error: 'Chiều cao từ 80–250 cm.' });
  assert.deepEqual(validateProfileBody({ ...draft, weight: 'x' }), { error: 'Cân nặng từ 25–250 kg.' });
  assert.equal(validateProfileBody({ ...draft, name: '' }).value.display_name, null);
});

test('Manual target patch retains zero overrides and unrelated stored values', () => {
  const draft = validateProfileTargets(true, ['2200', '0', '220', '55']);
  assert.ok(validateProfileTargets(true, ['2200', '-1', '220', '55']).error);
  assert.ok(validateProfileTargets(true, ['NaN', '120', '220', '55']).error);
  const result = buildProfilePayload(fixture, { ...draft.value, ...ricePortionPatch(fixture, 180), default_oil_g: 0 },
    fixture.reminder_times, 'default-tz', 2026);
  assert.deepEqual(result, {
    ...fixture, portion_prefs: { bat_com_g: 180, muong_g: 10 }, default_oil_g: 0,
    target_kcal: 2200, target_protein_g: 0, target_carb_g: 220, target_fat_g: 55,
  });
});

test('Automatic targets use the shared calculation and current activity/goal patch', () => {
  const input = { sex: 'female', age: 28, height_cm: 175, weight_kg: 71, activity_level: 'light', goal_direction: 'maintain' };
  const auto = calcMifflinStJeorTargets(input);
  const result = buildProfilePayload(fixture, {
    activity_level: 'light', goal_direction: 'maintain', weight_kg: 71,
    target_overridden: false, target_kcal: 100, reminder_times: [],
  }, fixture.reminder_times, 'default-tz', 2026);
  assert.equal(result.target_kcal, auto.target_kcal);
  assert.equal(result.target_protein_g, auto.target_protein_g);
  assert.equal(result.target_carb_g, auto.target_carb_g);
  assert.equal(result.target_fat_g, auto.target_fat_g);
  assert.deepEqual(result.reminder_times, []);
});

test('A new profile retains the original initial-save defaults while summary has no values', () => {
  const reminders = ['07:30', '12:00', '18:30'];
  const result = buildProfilePayload(null, {}, reminders, 'default-tz', 2026);
  assert.equal(result.weight_kg, 65);
  assert.equal(result.height_cm, 172);
  assert.equal(result.activity_level, 'active');
  assert.equal(result.goal_direction, 'gain');
  assert.equal(result.default_oil_g, 10);
  assert.deepEqual(result.portion_prefs, { bat_com_g: 180 });
  assert.equal(result.tz, 'default-tz');
  assert.deepEqual(result.reminder_times, reminders);
  assert.equal(getProfileSummary(null, '').kcal, '—');
});

test('Reminder validation reports the failing slot and normalizes the existing payload', () => {
  assert.deepEqual(validateProfileReminders(['18:30', '7:30', '18:30']), { value: ['07:30', '18:30'] });
  assert.match(validateProfileReminders(['07:30', '25:00', '']).error, /Giờ Trưa/);
  assert.match(validateProfileReminders(['', ' ', '']).error, /ít nhất 1/);
});

function localReminders(granted = true) {
  const calls = [];
  let last = ['07:30'];
  return {
    calls,
    actions: {
      rememberReminderTimes(times) {
        calls.push(['remember', times]);
        last = times;
        return Promise.resolve();
      },
      readReminderTimes() {
        calls.push(['read']);
        return Promise.resolve(last);
      },
      syncReminders(times, options) {
        calls.push(['sync', times, options.promptPermission]);
        return Promise.resolve({ granted, message: granted ? undefined : 'Quyền bị từ chối' });
      },
    },
    save(times) {
      calls.push(['save', times]);
      return Promise.resolve();
    },
  };
}

test('Disabling and restoring reminders use the original callback order and cached times', async () => {
  const { actions, calls, save } = localReminders();
  const times = ['07:30', '19:00'];
  assert.equal(await changeProfileReminders({ kind: 'disable', times }, actions, save), null);
  assert.equal(await changeProfileReminders({ kind: 'restore' }, actions, save), null);
  assert.deepEqual(calls, [
    ['remember', times], ['save', []], ['sync', [], false],
    ['read'], ['sync', times, true], ['save', times],
  ]);
});

test('Denied permission keeps reminders unsaved and retry sends the original edited times', async () => {
  const times = ['18:40'];
  const denied = localReminders(false);
  const action = { kind: 'edit', times };
  assert.equal(await changeProfileReminders(action, denied.actions, denied.save), 'Quyền bị từ chối');
  assert.deepEqual(denied.calls, [['sync', times, true]]);
  assert.equal(await changeProfileReminders({ kind: 'restore' }, denied.actions, denied.save), 'Quyền bị từ chối');
  const allowed = localReminders();
  await assert.rejects(changeProfileReminders(action, allowed.actions, () => Promise.reject(new Error('Lỗi lưu'))), /Lỗi lưu/);
  assert.equal(await changeProfileReminders(action, allowed.actions, allowed.save), null);
  assert.deepEqual(allowed.calls, [
    ['sync', times, true], ['remember', times],
    ['sync', times, true], ['remember', times], ['save', times],
  ]);
});

test('Modal blocks overlapping actions until BottomSheet finishes closing for notification routing', () => {
  let phase = getNextProfileEditorPhase('idle', 'open');
  assert.equal(phase, 'open');
  assert.equal(getNextProfileEditorPhase(phase, 'open'), phase);
  assert.equal(canRunProfileAction(phase, false, false), false);
  assert.equal(canRunProfileAction(phase, true, true), false);
  assert.equal(canRunProfileAction(phase, false, true), true);
  assert.equal(getNextProfileEditorPhase(phase, 'dismissed'), 'open');
  phase = getNextProfileEditorPhase(phase, 'close');
  assert.equal(phase, 'closing');
  assert.equal(getNextProfileEditorPhase(phase, 'open'), 'closing');
  assert.equal(canRunProfileAction(phase, false, true), false);
  assert.equal(canRunProfileAction(phase, false, false), false);

  const native = requestBottomSheetVisibility(createInitialBottomSheetLifecycle(true), false).nextState;
  const late = completeBottomSheetAnimation(native, { kind: 'close', token: native.token - 1, finished: true });
  assert.equal(late.shouldNotifyDismissed, false);
  const closed = completeBottomSheetAnimation(native, { kind: 'close', token: native.token, finished: true });
  assert.equal(closed.shouldNotifyDismissed, true);
  assert.equal(closed.nextState.mounted, false);
  phase = getNextProfileEditorPhase(phase, 'dismissed');
  assert.equal(phase, 'idle');
  assert.equal(canRunProfileAction(phase, false, false), true);
});

test('App routes notifications via the Profile dismissal signal and production preserves M7 callbacks', () => {
  const source = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
  const app = source('../App.tsx');
  const screen = source('../src/screens/ProfileScreen.tsx');
  const editor = source('../src/components/ProfileEditors.tsx');
  const preview = source('../src/screens/ProfilePreview.tsx');
  assert.match(app, /notificationPending \|\| pantryModalOpen \|\| potsModalOpen \|\| profileModalOpen \|\| showDesignPreview/);
  assert.match(app, /onModalChange=\{setProfileModalOpen\}/);
  assert.match(screen, /onDismissed=\{finishDismissal\}/);
  assert.match(editor, /onDismissed=\{onDismissed\}/);
  assert.match(screen, /actions\.testReminder\(120\)/);
  assert.match(screen, /actions\.saveProfile\(userId, payload\)/);
  assert.match(screen, /onProfileSaved\(saved\)/);
  assert.match(screen, /onPress=\{onOpenDebug\}/);
  assert.match(editor, /loading=\{saving\}/);
  assert.match(editor, /variant="error" message=\{error\}/);
  assert.match(preview, /<ProfileScreen[\s\S]*?actions=\{actions\}/);
  assert.doesNotMatch(preview, /from ['"][^'"]*(notifications|auth|api)['"]/);
});

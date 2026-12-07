import type { ProfileUpsertInput } from './api';
import { calcMifflinStJeorTargets } from '../shared/nutrition';
import { normalizeReminderTimes, parseReminderTime } from '../shared/outbox';
import type { Profile, Sex } from '../shared/schemas/domain';
import { calcBmi, formatViDecimal, formatViNumber } from '../theme/formatters';

export const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Ít vận động', short: 'Ít tập' },
  { value: 'light', label: 'Nhẹ · 1–3 buổi/tuần', short: '1–3 buổi' },
  { value: 'moderate', label: 'Vừa · 3–5 buổi/tuần', short: '3–5 buổi' },
  { value: 'active', label: 'Năng động · 6–7 buổi/tuần', short: '6–7 buổi' },
  { value: 'very_active', label: 'Rất nặng · 2 buổi/ngày', short: 'Rất nặng' },
] as const;

export const GOAL_OPTIONS = [
  { value: 'gain', label: 'Tăng cơ', detail: '+400 kcal' },
  { value: 'maintain', label: 'Giữ cân', detail: 'Cân bằng' },
  { value: 'lose', label: 'Giảm mỡ', detail: '−400 kcal' },
] as const;

export const RICE_PRESETS = [
  { grams: 150, label: 'Nhỏ' },
  { grams: 180, label: 'Vừa' },
  { grams: 220, label: 'Lớn' },
] as const;

export const OIL_PRESETS = [
  { grams: 5, label: 'Ít', detail: '1 thìa cf' },
  { grams: 10, label: 'Vừa', detail: '2 thìa cf' },
  { grams: 15, label: 'Nhiều', detail: '1 thìa canh' },
] as const;

export const REMINDER_SLOTS = ['Sáng', 'Trưa', 'Tối'] as const;

export function getProfileEditorDefaults(profile: Profile | null) {
  return {
    sex: profile?.sex ?? 'male',
    birth_year: profile?.birth_year ?? 2001,
    height_cm: profile?.height_cm ?? 172,
    weight_kg: profile?.weight_kg ?? 65,
    activity_level: profile?.activity_level ?? 'active',
    goal_direction: profile?.goal_direction ?? 'gain',
    target_overridden: profile?.target_overridden ?? false,
  };
}

export function getAutomaticTargets(
  values: ReturnType<typeof getProfileEditorDefaults>,
  year: number,
) {
  return calcMifflinStJeorTargets({
    ...values,
    age: Math.max(12, Math.min(95, year - values.birth_year)),
  });
}

export function ricePortionPatch(profile: Profile | null, grams: number) {
  return { portion_prefs: { ...profile?.portion_prefs, bat_com_g: grams } };
}

export function buildProfilePayload(
  profile: Profile | null,
  patch: Partial<ProfileUpsertInput>,
  currentReminderTimes: string[],
  defaultTz: string,
  year: number,
): ProfileUpsertInput {
  const defaults = getProfileEditorDefaults(profile);
  const next = {
    sex: patch.sex ?? defaults.sex,
    birth_year: patch.birth_year ?? defaults.birth_year,
    height_cm: patch.height_cm ?? defaults.height_cm,
    weight_kg: patch.weight_kg ?? defaults.weight_kg,
    activity_level: patch.activity_level ?? defaults.activity_level,
    goal_direction: patch.goal_direction ?? defaults.goal_direction,
    target_overridden: patch.target_overridden ?? defaults.target_overridden,
  };
  const auto = getAutomaticTargets(next, year);
  const previousTargets = profile ?? getAutomaticTargets(defaults, year);
  return {
    ...next,
    display_name: patch.display_name !== undefined ? patch.display_name : (profile?.display_name ?? null),
    target_kcal: next.target_overridden ? (patch.target_kcal ?? previousTargets.target_kcal) : auto.target_kcal,
    target_protein_g: next.target_overridden ? (patch.target_protein_g ?? previousTargets.target_protein_g) : auto.target_protein_g,
    target_carb_g: next.target_overridden ? (patch.target_carb_g ?? previousTargets.target_carb_g) : auto.target_carb_g,
    target_fat_g: next.target_overridden ? (patch.target_fat_g ?? previousTargets.target_fat_g) : auto.target_fat_g,
    portion_prefs: patch.portion_prefs ?? { ...profile?.portion_prefs, bat_com_g: profile?.portion_prefs?.bat_com_g ?? 180 },
    default_oil_g: patch.default_oil_g ?? profile?.default_oil_g ?? 10,
    reminder_times: patch.reminder_times ?? currentReminderTimes,
    tz: profile?.tz ?? defaultTz,
  };
}

export function getProfileSummary(profile: Profile | null, email: string) {
  const measurement = (value: number | null | undefined, unit: string) => (
    typeof value === 'number' && Number.isFinite(value) && value > 0
      ? `${formatViDecimal(value, Number.isInteger(value) ? 0 : 1)} ${unit}`
      : '—'
  );
  const target = (value: number | undefined, unit: string) => (
    typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? `${formatViNumber(value)} ${unit}`
      : '—'
  );
  const bmi = calcBmi(profile?.weight_kg, profile?.height_cm);
  return {
    name: profile?.display_name?.trim() || email.trim() || '—',
    goal: GOAL_OPTIONS.find((option) => option.value === profile?.goal_direction)?.label,
    activity: ACTIVITY_OPTIONS.find((option) => option.value === profile?.activity_level)?.short,
    weight: measurement(profile?.weight_kg, 'kg'),
    height: measurement(profile?.height_cm, 'cm'),
    bmi: bmi === null ? '—' : formatViDecimal(bmi),
    kcal: target(profile?.target_kcal, 'kcal / ngày'),
    protein: target(profile?.target_protein_g, 'g'),
    carb: target(profile?.target_carb_g, 'g'),
    fat: target(profile?.target_fat_g, 'g'),
  };
}

export function getTargetMacroShares(profile: Profile | null): readonly [number, number, number] | null {
  if (!profile) return null;
  const energy = [profile.target_protein_g * 4, profile.target_carb_g * 4, profile.target_fat_g * 9] as const;
  const total = energy[0] + energy[1] + energy[2];
  if (!Number.isFinite(total) || total <= 0 || energy.some((value) => value < 0)) return null;
  return [energy[0] / total, energy[1] / total, energy[2] / total];
}

type Validation<T> = { value: T; error?: never } | { error: string; value?: never };

export function validateProfileBody(draft: {
  name: string; sex: Sex; year: string; height: string; weight: string;
}): Validation<Partial<ProfileUpsertInput>> {
  const year = Number(draft.year.trim());
  const height = Number(draft.height.replace(',', '.').trim());
  const weight = Number(draft.weight.replace(',', '.').trim());
  if (!Number.isInteger(year) || year < 1930 || year > 2020) return { error: 'Năm sinh từ 1930–2020.' };
  if (!Number.isFinite(height) || height < 80 || height > 250) return { error: 'Chiều cao từ 80–250 cm.' };
  if (!Number.isFinite(weight) || weight < 25 || weight > 250) return { error: 'Cân nặng từ 25–250 kg.' };
  return { value: { display_name: draft.name.trim() || null, sex: draft.sex, birth_year: year, height_cm: height, weight_kg: weight } };
}

export function validateProfileTargets(overridden: boolean, values: readonly [string, string, string, string]): Validation<Partial<ProfileUpsertInput>> {
  const [kcal, protein, carb, fat] = values.map((value) => Number(value.trim()));
  if ([kcal, protein, carb, fat].some((value) => !Number.isFinite(value) || value < 0)) {
    return { error: 'Các chỉ số phải là số ≥ 0.' };
  }
  return { value: { target_overridden: overridden, target_kcal: kcal, target_protein_g: protein, target_carb_g: carb, target_fat_g: fat } };
}

export function validateCustomPortion(kind: 'rice' | 'oil', input: string): Validation<number> {
  const grams = Number(input.replace(',', '.').trim());
  const rice = kind === 'rice';
  if (!Number.isFinite(grams) || grams < (rice ? 50 : 0) || grams > (rice ? 600 : 100)) {
    return { error: rice ? 'Nhập từ 50–600g.' : 'Nhập từ 0–100g.' };
  }
  return { value: rice ? Math.round(grams) : grams };
}

export function validateProfileReminders(values: readonly string[]): Validation<string[]> {
  const times: string[] = [];
  for (const [index, value] of values.entries()) {
    if (!value.trim()) continue;
    const time = parseReminderTime(value.trim());
    if (!time) return { error: `Giờ ${REMINDER_SLOTS[index]} chưa đúng dạng HH:MM (vd 07:30).` };
    times.push(time.normalized);
  }
  const normalized = normalizeReminderTimes(times);
  return normalized.length
    ? { value: normalized }
    : { error: 'Nhập ít nhất 1 khung giờ nhắc (vd 07:30).' };
}

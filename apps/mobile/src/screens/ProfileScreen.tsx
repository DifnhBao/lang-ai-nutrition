import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { signOut } from '../lib/auth';
import { DEFAULT_TZ, upsertUserProfile, type ProfileUpsertInput } from '../lib/api';
import {
  readLastActiveReminderTimes,
  saveLastActiveReminderTimes,
  scheduleTestMealReminder,
  syncDailyMealReminders,
} from '../lib/notifications';
import { calcMifflinStJeorTargets } from '../shared/nutrition';
import {
  DEFAULT_REMINDER_TIMES,
  normalizeReminderTimes,
  parseReminderTime,
} from '../shared/outbox';
import type {
  ActivityLevel,
  GoalDirection,
  Profile,
  Sex,
} from '../shared/schemas/domain';
import {
  CARD_SHADOW,
  COLORS,
  formatViNumber,
  RADII,
  TABULAR_NUMS,
} from '../theme/tokens';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';

interface ProfileScreenProps {
  onModalChange: (open: boolean) => void;
  userId: string;
  userEmail: string;
  profile: Profile | null;
  onProfileSaved: (profile: Profile) => void;
  onOpenDebug: () => void;
}

type ActiveSheet =
  | null
  | 'body'
  | 'activity'
  | 'goal'
  | 'targets'
  | 'custom_rice'
  | 'custom_oil'
  | 'reminders';

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; label: string; short: string }> = [
  { value: 'sedentary', label: 'Ít vận động', short: 'Ít tập' },
  { value: 'light', label: 'Nhẹ · 1–3 buổi/tuần', short: '1–3 buổi' },
  { value: 'moderate', label: 'Vừa · 3–5 buổi/tuần', short: '3–5 buổi' },
  { value: 'active', label: 'Năng động · 6–7 buổi/tuần', short: '6–7 buổi' },
  { value: 'very_active', label: 'Rất nặng · 2 buổi/ngày', short: 'Rất nặng' },
];

const GOAL_OPTIONS: Array<{ value: GoalDirection; label: string; delta: string }> = [
  { value: 'gain', label: 'Tăng cơ', delta: '+400 kcal' },
  { value: 'maintain', label: 'Giữ cân', delta: 'Cân bằng' },
  { value: 'lose', label: 'Giảm mỡ', delta: '−400 kcal' },
];

const RICE_PRESETS = [
  { grams: 150, label: 'Nhỏ', size: 'sm' as const },
  { grams: 180, label: 'Vừa', size: 'md' as const },
  { grams: 220, label: 'Lớn', size: 'lg' as const },
];

const OIL_PRESETS = [
  { grams: 5, label: 'Ít', spoon: '1 thìa cf', drops: 1 },
  { grams: 10, label: 'Vừa', spoon: '2 thìa cf', drops: 2 },
  { grams: 15, label: 'Nhiều', spoon: '1 thìa canh', drops: 3 },
];

/** Minh họa cỡ bát cơm thuần RN View tỷ lệ Nhỏ / Vừa / Lớn */
function RiceBowlIcon({
  size,
  active,
}: {
  size: 'sm' | 'md' | 'lg';
  active: boolean;
}) {
  const width = size === 'sm' ? 24 : size === 'md' ? 30 : 36;
  const bowlH = size === 'sm' ? 11 : size === 'md' ? 13 : 15;
  const riceW = width - 4;
  const riceH = size === 'sm' ? 5 : size === 'md' ? 7 : 9;
  const color = active ? COLORS.brand : COLORS.inkSubtle;

  return (
    <View style={styles.bowlIconBox}>
      <View
        style={{
          width: riceW,
          height: riceH,
          borderTopLeftRadius: riceW / 2,
          borderTopRightRadius: riceW / 2,
          backgroundColor: active ? '#BBF7D0' : '#E5E7EB',
          marginBottom: -2,
        }}
      />
      <View
        style={{
          width,
          height: bowlH,
          borderBottomLeftRadius: width / 2,
          borderBottomRightRadius: width / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Minh họa lượng dầu bằng 1–3 giọt vàng hổ phách */
function OilDropsIcon({ count, active }: { count: number; active: boolean }) {
  return (
    <View style={styles.dropsRow}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.dropDot,
            { backgroundColor: active ? COLORS.carb : COLORS.borderStrong },
          ]}
        />
      ))}
    </View>
  );
}

export function ProfileScreen({
  onModalChange,
  userId,
  userEmail,
  profile,
  onProfileSaved,
  onOpenDebug,
}: ProfileScreenProps) {
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const modalOpen = activeSheet !== null;
  useEffect(() => {
    onModalChange(modalOpen);
    return () => onModalChange(false);
  }, [modalOpen, onModalChange]);


  // Giá trị hiện tại của hồ sơ (fallback mặc định cho user mới)
  const currentSex: Sex = profile?.sex ?? 'male';
  const currentBirthYear = profile?.birth_year ?? 2001;
  const currentHeight = profile?.height_cm ?? 172;
  const currentWeight = profile?.weight_kg ?? 65;
  const currentActivity: ActivityLevel = profile?.activity_level ?? 'active';
  const currentGoal: GoalDirection = profile?.goal_direction ?? 'gain';
  const currentOverridden = profile?.target_overridden ?? false;
  const currentBatCom = profile?.portion_prefs?.bat_com_g ?? 180;
  const currentOil = profile?.default_oil_g ?? 10;
  const currentReminderTimes = useMemo(
    () =>
      profile
        ? normalizeReminderTimes(profile.reminder_times ?? [])
        : [...DEFAULT_REMINDER_TIMES],
    [profile],
  );
  const remindersEnabled = currentReminderTimes.length > 0;

  const autoTargets = useMemo(() => {
    const age = Math.max(12, Math.min(95, new Date().getFullYear() - currentBirthYear));
    return calcMifflinStJeorTargets({
      sex: currentSex,
      age,
      height_cm: currentHeight,
      weight_kg: currentWeight,
      activity_level: currentActivity,
      goal_direction: currentGoal,
    });
  }, [currentSex, currentBirthYear, currentHeight, currentWeight, currentActivity, currentGoal]);

  const displayTargets = {
    kcal: profile ? profile.target_kcal : autoTargets.target_kcal,
    protein: profile ? profile.target_protein_g : autoTargets.target_protein_g,
    carb: profile ? profile.target_carb_g : autoTargets.target_carb_g,
    fat: profile ? profile.target_fat_g : autoTargets.target_fat_g,
  };

  // Draft state cho các Bottom Sheet
  const [draftName, setDraftName] = useState('');
  const [draftSex, setDraftSex] = useState<Sex>('male');
  const [draftBirthYear, setDraftBirthYear] = useState('2001');
  const [draftHeight, setDraftHeight] = useState('172');
  const [draftWeight, setDraftWeight] = useState('65');

  const [draftOverridden, setDraftOverridden] = useState(false);
  const [draftKcal, setDraftKcal] = useState('2500');
  const [draftProtein, setDraftProtein] = useState('140');
  const [draftCarb, setDraftCarb] = useState('320');
  const [draftFat, setDraftFat] = useState('70');

  const [draftCustomNumber, setDraftCustomNumber] = useState('');
  const [draftMorningTime, setDraftMorningTime] = useState('07:30');
  const [draftNoonTime, setDraftNoonTime] = useState('12:00');
  const [draftEveningTime, setDraftEveningTime] = useState('18:30');
  const [testReminderBusy, setTestReminderBusy] = useState(false);
  const [testReminderNote, setTestReminderNote] = useState<string | null>(null);

  const flashSaved = (msg = 'Đã lưu') => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const persistPatch = async (patch: Partial<ProfileUpsertInput>) => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const nextSex = patch.sex ?? currentSex;
      const nextBirthYear = patch.birth_year ?? currentBirthYear;
      const nextHeight = patch.height_cm ?? currentHeight;
      const nextWeight = patch.weight_kg ?? currentWeight;
      const nextActivity = patch.activity_level ?? currentActivity;
      const nextGoal = patch.goal_direction ?? currentGoal;
      const nextOverridden = patch.target_overridden ?? currentOverridden;

      const age = Math.max(12, Math.min(95, new Date().getFullYear() - nextBirthYear));
      const calc = calcMifflinStJeorTargets({
        sex: nextSex,
        age,
        height_cm: nextHeight,
        weight_kg: nextWeight,
        activity_level: nextActivity,
        goal_direction: nextGoal,
      });

      const payload: ProfileUpsertInput = {
        display_name:
          patch.display_name !== undefined
            ? patch.display_name
            : (profile?.display_name ?? null),
        sex: nextSex,
        birth_year: nextBirthYear,
        height_cm: nextHeight,
        weight_kg: nextWeight,
        activity_level: nextActivity,
        goal_direction: nextGoal,
        target_overridden: nextOverridden,
        target_kcal: nextOverridden
          ? (patch.target_kcal ?? displayTargets.kcal)
          : calc.target_kcal,
        target_protein_g: nextOverridden
          ? (patch.target_protein_g ?? displayTargets.protein)
          : calc.target_protein_g,
        target_carb_g: nextOverridden
          ? (patch.target_carb_g ?? displayTargets.carb)
          : calc.target_carb_g,
        target_fat_g: nextOverridden
          ? (patch.target_fat_g ?? displayTargets.fat)
          : calc.target_fat_g,
        portion_prefs: patch.portion_prefs ?? {
          ...(profile?.portion_prefs ?? {}),
          bat_com_g: currentBatCom,
        },
        default_oil_g: patch.default_oil_g ?? currentOil,
        reminder_times:
          patch.reminder_times !== undefined
            ? patch.reminder_times
            : currentReminderTimes,
        tz: profile?.tz ?? DEFAULT_TZ,
      };

      const saved = await upsertUserProfile(userId, payload);
      onProfileSaved(saved);
      flashSaved();
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lưu thất bại.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openBodySheet = () => {
    setErrorMsg(null);
    setDraftName(profile?.display_name ?? '');
    setDraftSex(currentSex);
    setDraftBirthYear(String(currentBirthYear));
    setDraftHeight(String(currentHeight));
    setDraftWeight(String(currentWeight));
    setActiveSheet('body');
  };

  const openTargetsSheet = () => {
    setErrorMsg(null);
    setDraftOverridden(currentOverridden);
    setDraftKcal(String(displayTargets.kcal));
    setDraftProtein(String(displayTargets.protein));
    setDraftCarb(String(displayTargets.carb));
    setDraftFat(String(displayTargets.fat));
    setActiveSheet('targets');
  };

  const handleSaveBody = async () => {
    const by = Number(draftBirthYear.trim());
    const h = Number(draftHeight.replace(',', '.').trim());
    const w = Number(draftWeight.replace(',', '.').trim());
    if (!Number.isInteger(by) || by < 1930 || by > 2020) {
      setErrorMsg('Năm sinh từ 1930–2020.');
      return;
    }
    if (!Number.isFinite(h) || h < 80 || h > 250) {
      setErrorMsg('Chiều cao từ 80–250 cm.');
      return;
    }
    if (!Number.isFinite(w) || w < 25 || w > 250) {
      setErrorMsg('Cân nặng từ 25–250 kg.');
      return;
    }

    const ok = await persistPatch({
      display_name: draftName.trim() || null,
      sex: draftSex,
      birth_year: by,
      height_cm: h,
      weight_kg: w,
    });
    if (ok) setActiveSheet(null);
  };

  const handleSaveTargets = async () => {
    const kcal = Number(draftKcal.trim());
    const p = Number(draftProtein.trim());
    const c = Number(draftCarb.trim());
    const f = Number(draftFat.trim());
    if (
      !Number.isFinite(kcal) || kcal < 0 ||
      !Number.isFinite(p) || p < 0 ||
      !Number.isFinite(c) || c < 0 ||
      !Number.isFinite(f) || f < 0
    ) {
      setErrorMsg('Các chỉ số phải là số ≥ 0.');
      return;
    }

    const ok = await persistPatch({
      target_overridden: draftOverridden,
      target_kcal: kcal,
      target_protein_g: p,
      target_carb_g: c,
      target_fat_g: f,
    });
    if (ok) setActiveSheet(null);
  };

  const handleSaveCustomRice = async () => {
    const g = Number(draftCustomNumber.replace(',', '.').trim());
    if (!Number.isFinite(g) || g < 50 || g > 600) {
      setErrorMsg('Nhập từ 50–600g.');
      return;
    }
    const ok = await persistPatch({
      portion_prefs: {
        ...(profile?.portion_prefs ?? {}),
        bat_com_g: Math.round(g),
      },
    });
    if (ok) setActiveSheet(null);
  };

  const handleSaveCustomOil = async () => {
    const g = Number(draftCustomNumber.replace(',', '.').trim());
    if (!Number.isFinite(g) || g < 0 || g > 100) {
      setErrorMsg('Nhập từ 0–100g.');
      return;
    }
    const ok = await persistPatch({ default_oil_g: g });
    if (ok) setActiveSheet(null);
  };

  const openRemindersSheet = () => {
    setErrorMsg(null);
    const base =
      currentReminderTimes.length > 0
        ? currentReminderTimes
        : [...DEFAULT_REMINDER_TIMES];
    setDraftMorningTime(base[0] ?? '07:30');
    setDraftNoonTime(base[1] ?? '12:00');
    setDraftEveningTime(base[2] ?? '18:30');
    setActiveSheet('reminders');
  };

  const handleToggleReminders = async (enabled: boolean) => {
    setErrorMsg(null);
    if (!enabled) {
      await saveLastActiveReminderTimes(currentReminderTimes);
      const ok = await persistPatch({ reminder_times: [] });
      if (ok) {
        await syncDailyMealReminders([], { promptPermission: false });
        flashSaved('Đã tắt nhắc');
      }
      return;
    }

    const restored = await readLastActiveReminderTimes();
    const syncRes = await syncDailyMealReminders(restored, {
      promptPermission: true,
    });
    if (!syncRes.granted) {
      setErrorMsg(
        syncRes.message ?? 'Chưa được cấp quyền Thông báo trên thiết bị.',
      );
      return;
    }
    const ok = await persistPatch({ reminder_times: restored });
    if (ok) {
      flashSaved('Đã bật nhắc');
    }
  };

  const handleSaveReminders = async () => {
    const rawEntries = [
      { label: 'Sáng', value: draftMorningTime },
      { label: 'Trưa', value: draftNoonTime },
      { label: 'Tối', value: draftEveningTime },
    ];
    const parsedTimes: string[] = [];

    for (const entry of rawEntries) {
      const trimmed = entry.value.trim();
      if (!trimmed) continue;
      const parsed = parseReminderTime(trimmed);
      if (!parsed) {
        setErrorMsg(`Giờ ${entry.label} chưa đúng dạng HH:MM (vd 07:30).`);
        return;
      }
      parsedTimes.push(parsed.normalized);
    }

    const normalized = normalizeReminderTimes(parsedTimes);
    if (normalized.length === 0) {
      setErrorMsg('Nhập ít nhất 1 khung giờ nhắc (vd 07:30).');
      return;
    }

    const syncRes = await syncDailyMealReminders(normalized, {
      promptPermission: true,
    });
    if (!syncRes.granted) {
      setErrorMsg(
        syncRes.message ?? 'Chưa được cấp quyền Thông báo trên thiết bị.',
      );
      return;
    }

    await saveLastActiveReminderTimes(normalized);
    const ok = await persistPatch({ reminder_times: normalized });
    if (ok) {
      setActiveSheet(null);
      flashSaved('Đã cập nhật giờ nhắc');
    }
  };

  const handleTestReminder = async () => {
    if (testReminderBusy) return;
    setErrorMsg(null);
    setTestReminderBusy(true);
    try {
      const res = await scheduleTestMealReminder(120);
      if (!res.granted) {
        setErrorMsg(
          res.message ?? 'Chưa được cấp quyền Thông báo trên thiết bị.',
        );
        return;
      }
      const note = res.targetTimeLabel
        ? `Sẽ nhắc sau 2 phút (${res.targetTimeLabel})`
        : 'Sẽ nhắc sau 2 phút';
      setTestReminderNote(note);
      flashSaved('Đã đặt nhắc thử');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không đặt được thông báo thử.',
      );
    } finally {
      setTestReminderBusy(false);
    }
  };

  const ageDisplay = Math.max(12, new Date().getFullYear() - currentBirthYear);
  const activityShort =
    ACTIVITY_OPTIONS.find((a) => a.value === currentActivity)?.short ?? '6–7 buổi';
  const goalLabel =
    GOAL_OPTIONS.find((g) => g.value === currentGoal)?.label ?? 'Tăng cơ';

  const isCustomRice = !RICE_PRESETS.some((p) => p.grams === currentBatCom);
  const isCustomOil = !OIL_PRESETS.some((p) => p.grams === currentOil);

  return (
    <View style={styles.screen}>
      {/* Header gọn 1 dòng */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Hồ sơ</Text>
        <View style={styles.headerRight}>
          {saving ? (
            <ActivityIndicator size="small" color={COLORS.brand} />
          ) : savedNotice ? (
            <Text style={styles.savedPill}>{savedNotice} ✓</Text>
          ) : (
            <Text style={styles.emailHint} numberOfLines={1}>
              {profile?.display_name || userEmail}
            </Text>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
      >
        {errorMsg && !activeSheet ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Thẻ 1: Mục tiêu mỗi ngày */}
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <View style={styles.targetTitleGroup}>
              <Text style={styles.cardLabel}>Mục tiêu mỗi ngày</Text>
              <View style={styles.modeBadge}>
                <Text style={styles.modeBadgeText}>
                  {currentOverridden ? 'Tự chỉnh' : goalLabel}
                </Text>
              </View>
            </View>
            <Pressable style={styles.editPillBtn} onPress={openTargetsSheet}>
              <Text style={styles.editPillText}>Sửa</Text>
            </Pressable>
          </View>

          <Text style={[styles.targetKcalBig, TABULAR_NUMS]}>
            {formatViNumber(displayTargets.kcal)}{' '}
            <Text style={styles.targetKcalUnit}>kcal</Text>
          </Text>

          <View style={styles.macroTiles}>
            <View style={[styles.macroTile, { backgroundColor: COLORS.proteinSoft }]}>
              <Text style={[styles.macroTileLabel, { color: COLORS.protein }]}>Đạm</Text>
              <Text style={[styles.macroTileVal, TABULAR_NUMS]}>
                {displayTargets.protein}g
              </Text>
            </View>
            <View style={[styles.macroTile, { backgroundColor: COLORS.carbSoft }]}>
              <Text style={[styles.macroTileLabel, { color: COLORS.carb }]}>Tinh bột</Text>
              <Text style={[styles.macroTileVal, TABULAR_NUMS]}>
                {displayTargets.carb}g
              </Text>
            </View>
            <View style={[styles.macroTile, { backgroundColor: COLORS.fatSoft }]}>
              <Text style={[styles.macroTileLabel, { color: COLORS.fat }]}>Béo</Text>
              <Text style={[styles.macroTileVal, TABULAR_NUMS]}>
                {displayTargets.fat}g
              </Text>
            </View>
          </View>
        </View>

        {/* Thẻ 2: Cơ thể & Vận động (3 dòng sạch kiểu Settings) */}
        <View style={styles.listCard}>
          <Pressable style={styles.listRow} onPress={openBodySheet}>
            <Text style={styles.listRowLabel}>Cơ thể</Text>
            <View style={styles.listRowRight}>
              <Text style={[styles.listRowValue, TABULAR_NUMS]}>
                {currentSex === 'male' ? 'Nam' : 'Nữ'} · {ageDisplay}t ·{' '}
                {currentHeight}cm · {currentWeight}kg
              </Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.listRow}
            onPress={() => {
              setErrorMsg(null);
              setActiveSheet('activity');
            }}
          >
            <Text style={styles.listRowLabel}>Vận động</Text>
            <View style={styles.listRowRight}>
              <Text style={styles.listRowValue}>{activityShort}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.listRow}
            onPress={() => {
              setErrorMsg(null);
              setActiveSheet('goal');
            }}
          >
            <Text style={styles.listRowLabel}>Mục tiêu</Text>
            <View style={styles.listRowRight}>
              <Text style={styles.listRowValue}>{goalLabel}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>

        {/* Thẻ 3: Khẩu phần quen (Trực quan cỡ bát & thìa, chạm là lưu) */}
        <View style={styles.card}>
          {/* 1 bát cơm */}
          <View style={styles.portionBlock}>
            <View style={styles.cardTopRow}>
              <Text style={styles.cardLabel}>1 bát cơm</Text>
              <Pressable
                onPress={() => {
                  setErrorMsg(null);
                  setDraftCustomNumber(String(currentBatCom));
                  setActiveSheet('custom_rice');
                }}
              >
                <Text style={styles.customLink}>Tự nhập</Text>
              </Pressable>
            </View>

            <View style={styles.presetRow}>
              {RICE_PRESETS.map((p) => {
                const active = currentBatCom === p.grams;
                return (
                  <Pressable
                    key={p.grams}
                    style={[styles.presetCard, active && styles.presetCardActive]}
                    disabled={saving}
                    onPress={() =>
                      void persistPatch({
                        portion_prefs: {
                          ...(profile?.portion_prefs ?? {}),
                          bat_com_g: p.grams,
                        },
                      })
                    }
                  >
                    <RiceBowlIcon size={p.size} active={active} />
                    <Text style={[styles.presetName, active && styles.presetNameActive]}>
                      {p.label}
                    </Text>
                    <Text style={[styles.presetSub, TABULAR_NUMS]}>{p.grams}g</Text>
                  </Pressable>
                );
              })}
            </View>

            {isCustomRice ? (
              <View
                style={[
                  styles.customStatusPill,
                  currentBatCom > 250 && styles.customStatusWarn,
                ]}
              >
                <Text
                  style={[
                    styles.customStatusText,
                    TABULAR_NUMS,
                    currentBatCom > 250 && styles.customStatusWarnText,
                  ]}
                >
                  Đang đặt: {currentBatCom}g
                  {currentBatCom > 250
                    ? ` (≈ ${(currentBatCom / 180).toFixed(1)} bát vừa)`
                    : ''}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.divider} />

          {/* Dầu mỗi lần nấu */}
          <View style={styles.portionBlock}>
            <View style={styles.cardTopRow}>
              <Text style={styles.cardLabel}>Dầu mỗi lần nấu</Text>
              <Pressable
                onPress={() => {
                  setErrorMsg(null);
                  setDraftCustomNumber(String(currentOil));
                  setActiveSheet('custom_oil');
                }}
              >
                <Text style={styles.customLink}>Tự nhập</Text>
              </Pressable>
            </View>

            <View style={styles.presetRow}>
              {OIL_PRESETS.map((p) => {
                const active = currentOil === p.grams;
                return (
                  <Pressable
                    key={p.grams}
                    style={[styles.presetCard, active && styles.presetCardActive]}
                    disabled={saving}
                    onPress={() => void persistPatch({ default_oil_g: p.grams })}
                  >
                    <OilDropsIcon count={p.drops} active={active} />
                    <Text style={[styles.presetName, active && styles.presetNameActive]}>
                      {p.label} · {p.grams}g
                    </Text>
                    <Text style={styles.presetSub}>{p.spoon}</Text>
                  </Pressable>
                );
              })}
            </View>

            {isCustomOil ? (
              <View style={styles.customStatusPill}>
                <Text style={[styles.customStatusText, TABULAR_NUMS]}>
                  Đang đặt: {currentOil}g (~{Math.round(currentOil * 9)} kcal)
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Thẻ 4: Nhắc giờ ăn cục bộ (F9) */}
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <View style={styles.targetTitleGroup}>
              <Text style={styles.cardLabel}>Nhắc giờ ăn</Text>
              <View
                style={[
                  styles.modeBadge,
                  !remindersEnabled && styles.modeBadgeOff,
                ]}
              >
                <Text
                  style={[
                    styles.modeBadgeText,
                    !remindersEnabled && styles.modeBadgeTextOff,
                  ]}
                >
                  {remindersEnabled ? 'Đang bật' : 'Đang tắt'}
                </Text>
              </View>
            </View>
            <Switch
              value={remindersEnabled}
              disabled={saving}
              onValueChange={(next) => void handleToggleReminders(next)}
              trackColor={{ false: COLORS.borderStrong, true: COLORS.brandBorder }}
              thumbColor={remindersEnabled ? COLORS.brand : '#FFFFFF'}
            />
          </View>

          {remindersEnabled ? (
            <Pressable style={styles.reminderSlotsRow} onPress={openRemindersSheet}>
              {currentReminderTimes.map((time, idx) => {
                const slotName =
                  idx === 0 ? 'Sáng' : idx === 1 ? 'Trưa' : idx === 2 ? 'Tối' : `Nhắc ${idx + 1}`;
                return (
                  <View key={time} style={styles.reminderSlotChip}>
                    <Text style={styles.reminderSlotLabel}>{slotName}</Text>
                    <Text style={[styles.reminderSlotTime, TABULAR_NUMS]}>{time}</Text>
                  </View>
                );
              })}
            </Pressable>
          ) : null}

          <View style={styles.reminderActionsRow}>
            <Pressable
              style={styles.reminderEditBtn}
              disabled={saving}
              onPress={openRemindersSheet}
            >
              <Text style={styles.reminderEditText}>Chỉnh giờ</Text>
            </Pressable>

            <Pressable
              style={styles.reminderTestBtn}
              disabled={testReminderBusy}
              onPress={() => void handleTestReminder()}
            >
              {testReminderBusy ? (
                <ActivityIndicator size="small" color={COLORS.brandDark} />
              ) : (
                <Text style={styles.reminderTestText}>Thử nhắc sau 2 phút</Text>
              )}
            </Pressable>
          </View>

          {testReminderNote ? (
            <View style={styles.customStatusPill}>
              <Text style={[styles.customStatusText, TABULAR_NUMS]}>
                {testReminderNote}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Nút tạo hồ sơ nhanh nếu user mới chưa lưu bao giờ */}
        {!profile ? (
          <Pressable
            style={styles.primarySaveBtn}
            disabled={saving}
            onPress={() => void persistPatch({})}
          >
            <Text style={styles.primarySaveText}>Lưu hồ sơ</Text>
          </Pressable>
        ) : null}

        {/* Liên kết phụ gọn dưới đáy */}
        <View style={styles.footerLinks}>
          <Pressable onPress={onOpenDebug}>
            <Text style={styles.footerLinkText}>Kiểm tra kết nối</Text>
          </Pressable>
          <Text style={styles.footerDot}>·</Text>
          <Pressable onPress={() => void signOut()}>
            <Text style={styles.footerDangerText}>Đăng xuất</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Bottom Sheet chỉnh từng mục */}
      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!saving) setActiveSheet(null);
        }}
      >
        <KeyboardAvoidingView
          style={[
            styles.sheetBackdrop,
            Platform.OS === 'android' && keyboardHeight > 0 && { paddingBottom: keyboardHeight },
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={styles.sheetDismissArea}
            onPress={() => {
              if (!saving) setActiveSheet(null);
            }}
          />

          <View style={styles.sheetBox}>
            <View style={styles.sheetHandle} />

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Sheet: Cơ thể */}
            {activeSheet === 'body' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>Thông tin cơ thể</Text>

                <TextInput
                  style={styles.sheetInput}
                  placeholder="Tên hiển thị"
                  placeholderTextColor={COLORS.inkSubtle}
                  value={draftName}
                  onChangeText={setDraftName}
                />

                <View style={styles.segmentRow}>
                  {(['male', 'female'] as const).map((s) => (
                    <Pressable
                      key={s}
                      style={[
                        styles.segmentBtn,
                        draftSex === s && styles.segmentBtnActive,
                      ]}
                      onPress={() => setDraftSex(s)}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          draftSex === s && styles.segmentTextActive,
                        ]}
                      >
                        {s === 'male' ? 'Nam' : 'Nữ'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.tripleRow}>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Năm sinh</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      keyboardType="number-pad"
                      value={draftBirthYear}
                      onChangeText={setDraftBirthYear}
                      maxLength={4}
                    />
                  </View>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Cao (cm)</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      keyboardType="decimal-pad"
                      value={draftHeight}
                      onChangeText={setDraftHeight}
                    />
                  </View>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Nặng (kg)</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      keyboardType="decimal-pad"
                      value={draftWeight}
                      onChangeText={setDraftWeight}
                    />
                  </View>
                </View>

                <Pressable
                  style={styles.sheetPrimaryBtn}
                  disabled={saving}
                  onPress={() => void handleSaveBody()}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.sheetPrimaryText}>Lưu</Text>
                  )}
                </Pressable>
              </View>
            ) : null}

            {/* Sheet: Vận động (1 chạm lưu ngay) */}
            {activeSheet === 'activity' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>Mức vận động</Text>
                <View style={styles.choiceList}>
                  {ACTIVITY_OPTIONS.map((opt) => {
                    const active = currentActivity === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        style={[styles.choiceRow, active && styles.choiceRowActive]}
                        disabled={saving}
                        onPress={async () => {
                          const ok = await persistPatch({ activity_level: opt.value });
                          if (ok) setActiveSheet(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            active && styles.choiceTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {active ? <Text style={styles.checkMark}>✓</Text> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Sheet: Mục tiêu (1 chạm lưu ngay) */}
            {activeSheet === 'goal' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>Hướng mục tiêu</Text>
                <View style={styles.choiceList}>
                  {GOAL_OPTIONS.map((opt) => {
                    const active = currentGoal === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        style={[styles.choiceRow, active && styles.choiceRowActive]}
                        disabled={saving}
                        onPress={async () => {
                          const ok = await persistPatch({ goal_direction: opt.value });
                          if (ok) setActiveSheet(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            active && styles.choiceTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        <Text style={styles.choiceSub}>{opt.delta}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Sheet: Mục tiêu kcal & P/C/F */}
            {activeSheet === 'targets' ? (
              <View style={styles.sheetBody}>
                <View style={styles.switchRow}>
                  <Text style={styles.sheetTitle}>Tự chỉnh mục tiêu</Text>
                  <Switch
                    value={draftOverridden}
                    onValueChange={(next) => {
                      setDraftOverridden(next);
                      if (!next) {
                        setDraftKcal(String(autoTargets.target_kcal));
                        setDraftProtein(String(autoTargets.target_protein_g));
                        setDraftCarb(String(autoTargets.target_carb_g));
                        setDraftFat(String(autoTargets.target_fat_g));
                      }
                    }}
                    trackColor={{ false: COLORS.borderStrong, true: COLORS.brandBorder }}
                    thumbColor={draftOverridden ? COLORS.brand : '#FFFFFF'}
                  />
                </View>

                <View style={styles.gridTwo}>
                  <View style={styles.gridCol}>
                    <Text style={styles.miniLabel}>Kcal</Text>
                    <TextInput
                      style={[
                        styles.sheetInput,
                        TABULAR_NUMS,
                        !draftOverridden && styles.sheetInputDisabled,
                      ]}
                      editable={draftOverridden}
                      keyboardType="number-pad"
                      value={draftKcal}
                      onChangeText={setDraftKcal}
                    />
                  </View>
                  <View style={styles.gridCol}>
                    <Text style={styles.miniLabel}>Đạm (g)</Text>
                    <TextInput
                      style={[
                        styles.sheetInput,
                        TABULAR_NUMS,
                        !draftOverridden && styles.sheetInputDisabled,
                      ]}
                      editable={draftOverridden}
                      keyboardType="number-pad"
                      value={draftProtein}
                      onChangeText={setDraftProtein}
                    />
                  </View>
                  <View style={styles.gridCol}>
                    <Text style={styles.miniLabel}>Tinh bột (g)</Text>
                    <TextInput
                      style={[
                        styles.sheetInput,
                        TABULAR_NUMS,
                        !draftOverridden && styles.sheetInputDisabled,
                      ]}
                      editable={draftOverridden}
                      keyboardType="number-pad"
                      value={draftCarb}
                      onChangeText={setDraftCarb}
                    />
                  </View>
                  <View style={styles.gridCol}>
                    <Text style={styles.miniLabel}>Béo (g)</Text>
                    <TextInput
                      style={[
                        styles.sheetInput,
                        TABULAR_NUMS,
                        !draftOverridden && styles.sheetInputDisabled,
                      ]}
                      editable={draftOverridden}
                      keyboardType="number-pad"
                      value={draftFat}
                      onChangeText={setDraftFat}
                    />
                  </View>
                </View>

                <Pressable
                  style={styles.sheetPrimaryBtn}
                  disabled={saving}
                  onPress={() => void handleSaveTargets()}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.sheetPrimaryText}>Lưu mục tiêu</Text>
                  )}
                </Pressable>
              </View>
            ) : null}

            {/* Sheet: Tự nhập gram 1 bát cơm */}
            {activeSheet === 'custom_rice' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>1 bát cơm (gram)</Text>
                <TextInput
                  style={[styles.sheetInput, TABULAR_NUMS]}
                  keyboardType="number-pad"
                  value={draftCustomNumber}
                  onChangeText={setDraftCustomNumber}
                  autoFocus
                  selectTextOnFocus
                />
                <Pressable
                  style={styles.sheetPrimaryBtn}
                  disabled={saving}
                  onPress={() => void handleSaveCustomRice()}
                >
                  <Text style={styles.sheetPrimaryText}>Lưu</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Sheet: Tự nhập gram dầu nấu */}
            {activeSheet === 'custom_oil' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>Dầu mỗi lần nấu (gram)</Text>
                <TextInput
                  style={[styles.sheetInput, TABULAR_NUMS]}
                  keyboardType="decimal-pad"
                  value={draftCustomNumber}
                  onChangeText={setDraftCustomNumber}
                  autoFocus
                  selectTextOnFocus
                />
                <Pressable
                  style={styles.sheetPrimaryBtn}
                  disabled={saving}
                  onPress={() => void handleSaveCustomOil()}
                >
                  <Text style={styles.sheetPrimaryText}>Lưu</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Sheet: Chỉnh giờ nhắc bữa ăn (HH:MM) */}
            {activeSheet === 'reminders' ? (
              <View style={styles.sheetBody}>
                <Text style={styles.sheetTitle}>Giờ nhắc hằng ngày</Text>
                <View style={styles.tripleRow}>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Sáng</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      placeholder="07:30"
                      placeholderTextColor={COLORS.inkSubtle}
                      value={draftMorningTime}
                      onChangeText={(t) => {
                        setDraftMorningTime(t);
                        setErrorMsg(null);
                      }}
                      maxLength={5}
                    />
                  </View>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Trưa</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      placeholder="12:00"
                      placeholderTextColor={COLORS.inkSubtle}
                      value={draftNoonTime}
                      onChangeText={(t) => {
                        setDraftNoonTime(t);
                        setErrorMsg(null);
                      }}
                      maxLength={5}
                    />
                  </View>
                  <View style={styles.tripleCol}>
                    <Text style={styles.miniLabel}>Tối</Text>
                    <TextInput
                      style={[styles.sheetInput, TABULAR_NUMS]}
                      placeholder="18:30"
                      placeholderTextColor={COLORS.inkSubtle}
                      value={draftEveningTime}
                      onChangeText={(t) => {
                        setDraftEveningTime(t);
                        setErrorMsg(null);
                      }}
                      maxLength={5}
                    />
                  </View>
                </View>

                <Pressable
                  style={styles.sheetPrimaryBtn}
                  disabled={saving}
                  onPress={() => void handleSaveReminders()}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.sheetPrimaryText}>Lưu giờ nhắc</Text>
                  )}
                </Pressable>
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
  },
  headerRight: {
    maxWidth: '55%',
    alignItems: 'flex-end',
  },
  emailHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  savedPill: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 14,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    ...CARD_SHADOW,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  targetTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  modeBadge: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  modeBadgeOff: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  modeBadgeTextOff: {
    color: COLORS.inkMuted,
  },
  reminderSlotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  reminderSlotChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 2,
  },
  reminderSlotLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  reminderSlotTime: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  reminderActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  reminderEditBtn: {
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderEditText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  reminderTestBtn: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderTestText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  editPillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  editPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  targetKcalBig: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  targetKcalUnit: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  macroTiles: {
    flexDirection: 'row',
    gap: 8,
  },
  macroTile: {
    flex: 1,
    borderRadius: RADII.control,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 2,
  },
  macroTileLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  macroTileVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 50,
  },
  listRowLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  listRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listRowValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  chevron: {
    fontSize: 18,
    color: COLORS.inkSubtle,
    lineHeight: 20,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surfaceSubtle,
    marginHorizontal: 16,
  },
  portionBlock: {
    gap: 10,
  },
  customLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    gap: 4,
  },
  presetCardActive: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
    borderWidth: 1.5,
  },
  bowlIconBox: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  dropsRow: {
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 2,
  },
  dropDot: {
    width: 8,
    height: 10,
    borderRadius: 5,
  },
  presetName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  presetNameActive: {
    color: COLORS.brandDark,
  },
  presetSub: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  customStatusPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  customStatusWarn: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
  },
  customStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  customStatusWarnText: {
    color: COLORS.amberDark,
    fontWeight: '700',
  },
  primarySaveBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: RADII.card,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primarySaveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingTop: 6,
  },
  footerLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  footerDot: {
    fontSize: 13,
    color: COLORS.inkSubtle,
  },
  footerDangerText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.danger,
  },
  // Bottom Sheet styles
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.42)',
    justifyContent: 'flex-end',
  },
  sheetDismissArea: {
    flex: 1,
  },
  sheetBox: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: Platform.OS === 'android' ? 22 : 30,
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetBody: {
    gap: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  sheetInput: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  sheetInputDisabled: {
    backgroundColor: COLORS.surfaceSubtle,
    color: COLORS.inkMuted,
  },
  miniLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
    marginBottom: 5,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.brand,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  tripleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tripleCol: {
    flex: 1,
  },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridCol: {
    width: '48%',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  choiceList: {
    gap: 8,
  },
  choiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
  },
  choiceRowActive: {
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brand,
  },
  choiceText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  choiceTextActive: {
    color: COLORS.brandDark,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  checkMark: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.brand,
  },
  sheetPrimaryBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: RADII.card,
    paddingVertical: 14,
    alignItems: 'center',
    minHeight: 50,
    justifyContent: 'center',
  },
  sheetPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});

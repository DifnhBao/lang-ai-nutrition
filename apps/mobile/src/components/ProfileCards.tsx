import React from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { EDITORIAL_ASSETS, type AppIconName } from '../assets';
import {
  getProfileSummary,
  getTargetMacroShares,
  OIL_PRESETS,
  REMINDER_SLOTS,
  RICE_PRESETS,
} from '../lib/profilePresentation';
import type { Profile } from '../shared/schemas/domain';
import { COLORS, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { formatViDecimal, formatViNumber } from '../theme/formatters';
import { TYPOGRAPHY } from '../theme/typography';
import { AppIcon } from './illustrations/AppIcon';
import { FoodIllustration } from './illustrations/FoodIllustration';
import { PrimaryButton } from './ui/PrimaryButton';
import { StatusBanner } from './ui/StatusBanner';
import { SurfaceCard } from './ui/SurfaceCard';

function CardHeading({ title, action, onPress, disabled, actionLabel }: {
  title: string;
  action: string;
  onPress: () => void;
  disabled: boolean;
  actionLabel?: string;
}) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[TYPOGRAPHY.sectionTitle, styles.flex]}>{title}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel ?? `${action} ${title.toLowerCase()}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.textAction, pressed && styles.pressed, disabled && styles.disabled]}
      >
        <Text style={[TYPOGRAPHY.buttonSm, styles.forest]}>{action}</Text>
        <AppIcon name="chevron-right" size={13} color={COLORS.forest} />
      </Pressable>
    </View>
  );
}

export function ProfileOverview({ profile, summary, disabled, onEditBody, onEditTargets }: {
  profile: Profile | null;
  summary: ReturnType<typeof getProfileSummary>;
  disabled: boolean;
  onEditBody: () => void;
  onEditTargets: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stackMetrics = width / fontScale < 285;
  const shares = getTargetMacroShares(profile);
  const body = [
    { label: 'Cân nặng', value: summary.weight },
    { label: 'Chiều cao', value: summary.height },
    { label: 'BMI', value: summary.bmi },
  ];
  const macros = [
    { label: 'Đạm', value: summary.protein, color: COLORS.protein, track: COLORS.proteinTrack },
    { label: 'Tinh bột', value: summary.carb, color: COLORS.carb, track: COLORS.carbTrack },
    { label: 'Chất béo', value: summary.fat, color: COLORS.fat, track: COLORS.fatTrack },
  ];

  return (
    <>
      <SurfaceCard padding="md" style={styles.identity}>
        <Image source={EDITORIAL_ASSETS.avatar_nature} style={styles.avatar} fadeDuration={0} accessible={false} />
        <View style={styles.flex}>
          <Text style={TYPOGRAPHY.sectionTitle}>{summary.name}</Text>
          {summary.goal ? <Text style={TYPOGRAPHY.caption}>Mục tiêu · {summary.goal}</Text> : null}
        </View>
      </SurfaceCard>

      <SurfaceCard padding="md" style={styles.card}>
        <CardHeading title="Chỉ số cơ thể" action="Cập nhật" onPress={onEditBody} disabled={disabled} />
        <View style={[styles.metrics, stackMetrics && styles.stacked]}>
          {body.map(({ label, value }, index) => (
            <View
              key={label}
              accessible
              accessibilityLabel={`${label}, ${value === '—' ? 'chưa có dữ liệu' : value}`}
              style={[styles.metric, index > 0 && !stackMetrics && styles.metricDivider]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, TABULAR_NUMS]}>{value}</Text>
              <Text style={TYPOGRAPHY.caption}>{label}</Text>
            </View>
          ))}
        </View>
      </SurfaceCard>

      <SurfaceCard padding="md" style={styles.card}>
        <CardHeading title="Mục tiêu dinh dưỡng" action="Sửa" onPress={onEditTargets} disabled={disabled} />
        <View style={styles.energy}>
          <Text style={TYPOGRAPHY.displayNumber}>{summary.kcal}</Text>
          {profile && summary.kcal !== '—' ? (
            <Text style={[TYPOGRAPHY.captionStrong, styles.mode]}>{profile.target_overridden ? 'Tự chỉnh' : 'Tự động'}</Text>
          ) : null}
        </View>
        {shares ? <Text style={TYPOGRAPHY.caption}>Tỷ trọng năng lượng theo macro mục tiêu</Text> : null}
        <View style={[styles.metrics, stackMetrics && styles.stacked]}>
          {macros.map(({ label, value, color, track }, index) => (
            <View
              key={label}
              accessible
              accessibilityLabel={[
                label,
                value === '—' ? 'chưa có dữ liệu' : value,
                ...(shares ? [`${Math.round(shares[index] * 100)} phần trăm năng lượng theo macro`] : []),
              ].join(', ')}
              style={styles.metric}
            >
              <View style={styles.macroLabel}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={[TYPOGRAPHY.captionStrong, styles.flex]}>{label}</Text>
              </View>
              <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>{value}</Text>
              {shares ? (
                <View style={[styles.track, { backgroundColor: track }]}>
                  <View style={[styles.fill, { backgroundColor: color, width: `${shares[index] * 100}%` }]} />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </SurfaceCard>
    </>
  );
}

export function ProfilePortions({ rice, oil, disabled, onPreset, onCustom }: {
  rice: number;
  oil: number;
  disabled: boolean;
  onPreset: (kind: 'rice' | 'oil', grams: number) => void;
  onCustom: (kind: 'rice' | 'oil') => void;
}) {
  return (
    <SurfaceCard padding="md" style={styles.card}>
      <Text accessibilityRole="header" style={TYPOGRAPHY.sectionTitle}>Khẩu phần quen thuộc</Text>
      <PortionGroup title="Cỡ bát cơm" kind="rice" grams={rice} disabled={disabled} onPreset={onPreset} onCustom={onCustom} />
      <View style={styles.divider} />
      <PortionGroup title="Dầu mỗi lần nấu" kind="oil" grams={oil} disabled={disabled} onPreset={onPreset} onCustom={onCustom} />
    </SurfaceCard>
  );
}

function PortionGroup({ title, kind, grams, disabled, onPreset, onCustom }: {
  title: string;
  kind: 'rice' | 'oil';
  grams: number;
} & Pick<React.ComponentProps<typeof ProfilePortions>, 'disabled' | 'onPreset' | 'onCustom'>) {
  const presets = kind === 'rice' ? RICE_PRESETS : OIL_PRESETS;
  const custom = !presets.some((preset) => preset.grams === grams);
  const formatted = formatViDecimal(grams, Number.isInteger(grams) ? 0 : 1);

  return (
    <View style={styles.group}>
      <View style={styles.heading}>
        <FoodIllustration assetId={kind === 'rice' ? 'ing_white_rice' : 'ing_cooking_oil'} size={44} />
        <Text style={[TYPOGRAPHY.cardTitle, styles.flex]}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tự nhập ${title.toLowerCase()}`}
          accessibilityState={{ disabled }}
          onPress={() => onCustom(kind)}
          disabled={disabled}
          style={({ pressed }) => [styles.textAction, pressed && styles.pressed, disabled && styles.disabled]}
        >
          <Text style={[TYPOGRAPHY.buttonSm, styles.forest]}>Tự nhập</Text>
          <AppIcon name="edit" size={13} color={COLORS.forest} />
        </Pressable>
      </View>
      <View style={styles.wrappingRow}>
        {presets.map((preset) => {
          const selected = preset.grams === grams;
          const detail = 'detail' in preset ? preset.detail : undefined;
          return (
            <Pressable
              key={preset.grams}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${preset.label}, ${preset.grams} gam${detail ? `, ${detail}` : ''}`}
              accessibilityState={{ selected, disabled }}
              onPress={() => onPreset(kind, preset.grams)}
              disabled={disabled}
              style={({ pressed }) => [
                styles.preset, selected && styles.presetSelected,
                pressed && styles.pressed, disabled && styles.disabled,
              ]}
            >
              <Text style={TYPOGRAPHY.captionStrong}>{preset.label}</Text>
              <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>{preset.grams} g</Text>
              {detail ? <Text style={TYPOGRAPHY.caption}>{detail}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {custom ? (
        <Text style={[TYPOGRAPHY.captionStrong, styles.mode, styles.custom]}>
          Đang đặt {formatted} g
          {kind === 'rice' && grams > 250 ? ` · ≈ ${formatViDecimal(grams / 180)} bát vừa` : ''}
          {kind === 'oil' ? ` · ≈ ${formatViNumber(grams * 9)} kcal` : ''}
        </Text>
      ) : null}
    </View>
  );
}

export function ProfileSettingRow({ icon, label, value, disabled, danger, onPress }: {
  icon?: AppIconName;
  label: string;
  value?: string;
  disabled: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.setting, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon ? <AppIcon name={icon} size={18} color={COLORS.forest} /> : null}
      <Text style={[TYPOGRAPHY.bodyStrong, styles.flex, danger && styles.danger]}>{label}</Text>
      {value ? <Text style={[TYPOGRAPHY.caption, styles.settingValue]}>{value}</Text> : null}
      <AppIcon name="chevron-right" size={14} color={COLORS.inkMuted} />
    </Pressable>
  );
}

export function ProfileReminders({ times, disabled, testing, error, note, onToggle, onEdit, onTest }: {
  times: readonly string[];
  disabled: boolean;
  testing: boolean;
  error: string | null;
  note: string | null;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onTest: () => void;
}) {
  const enabled = times.length > 0;

  return (
    <SurfaceCard padding="md" style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={TYPOGRAPHY.sectionTitle}>Nhắc bữa ăn</Text>
          <Text style={TYPOGRAPHY.caption}>{enabled ? 'Đang bật' : 'Đang tắt'}</Text>
        </View>
        <Switch
          accessibilityLabel="Nhắc bữa ăn"
          style={styles.switch}
          value={enabled}
          disabled={disabled}
          onValueChange={onToggle}
          trackColor={{ false: COLORS.borderStrong, true: COLORS.sage }}
          thumbColor={enabled ? COLORS.forest : COLORS.surfaceElevated}
        />
      </View>
      {enabled ? (
        <View style={styles.wrappingRow}>
          {times.map((time, index) => (
            <Pressable
              key={time}
              accessibilityRole="button"
              accessibilityLabel={`Chỉnh giờ nhắc ${REMINDER_SLOTS[index] ?? index + 1}, ${time}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={onEdit}
              style={({ pressed }) => [styles.reminderSlot, pressed && styles.pressed]}
            >
              <Text style={TYPOGRAPHY.caption}>{REMINDER_SLOTS[index] ?? `Nhắc ${index + 1}`}</Text>
              <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>{time}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={styles.wrappingRow}>
        <PrimaryButton label="Chỉnh giờ" variant="secondary" size="md" fullWidth={false} style={styles.reminderAction} disabled={disabled} onPress={onEdit} />
        <PrimaryButton label="Nhắc thử sau 2 phút" variant="secondary" size="md" fullWidth={false} style={styles.reminderAction} disabled={disabled} loading={testing} onPress={onTest} />
      </View>
      {error ? <StatusBanner variant="error" message={error} /> : null}
      {note ? <Text style={TYPOGRAPHY.captionStrong} accessibilityLiveRegion="polite">{note}</Text> : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.sage },
  card: { gap: SPACE.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  textAction: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    minHeight: TOUCH_TARGET.min, minWidth: TOUCH_TARGET.min, maxWidth: '45%',
    paddingHorizontal: SPACE.sm, gap: SPACE.xs,
  },
  forest: { color: COLORS.forest, flexShrink: 1 },
  metrics: { flexDirection: 'row', gap: SPACE.xs },
  stacked: { flexDirection: 'column', gap: SPACE.sm },
  metric: { flex: 1, gap: SPACE.xs, paddingHorizontal: SPACE.xs },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: COLORS.borderStrong, paddingLeft: SPACE.sm },
  energy: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACE.sm },
  mode: {
    backgroundColor: COLORS.sageSoft, color: COLORS.forest, borderRadius: RADII.control,
    overflow: 'hidden', paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs,
  },
  custom: { alignSelf: 'flex-start' },
  macroLabel: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  dot: { width: 7, height: 7, borderRadius: RADII.pill },
  track: { height: 5, borderRadius: RADII.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADII.pill },
  group: { gap: SPACE.xs },
  wrappingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  preset: {
    flexGrow: 1, flexBasis: '29%', minWidth: 78, minHeight: TOUCH_TARGET.min,
    justifyContent: 'center', alignItems: 'center', gap: 2, padding: SPACE.xs,
    borderRadius: RADII.control, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSubtle,
  },
  presetSelected: { backgroundColor: COLORS.sage, borderColor: COLORS.forest },
  setting: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_TARGET.min, paddingVertical: SPACE.sm, gap: SPACE.sm },
  settingValue: { maxWidth: '42%', textAlign: 'right' },
  danger: { color: COLORS.danger },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.border },
  reminderSlot: { flexGrow: 1, minWidth: 75, minHeight: TOUCH_TARGET.min, padding: SPACE.sm, gap: 2, backgroundColor: COLORS.surfaceSubtle, borderRadius: RADII.control },
  reminderAction: { flexGrow: 1 },
  switch: { minHeight: TOUCH_TARGET.min, minWidth: TOUCH_TARGET.min },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.55 },
});

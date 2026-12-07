import React from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, type TextInputProps, View } from 'react-native';
import type { ProfileUpsertInput } from '../lib/api';
import {
  ACTIVITY_OPTIONS,
  getAutomaticTargets,
  getProfileEditorDefaults,
  GOAL_OPTIONS,
  REMINDER_SLOTS,
  ricePortionPatch,
  validateCustomPortion,
  validateProfileBody,
  validateProfileReminders,
  validateProfileTargets,
} from '../lib/profilePresentation';
import { DEFAULT_REMINDER_TIMES } from '../shared/outbox';
import type { Profile } from '../shared/schemas/domain';
import { COLORS, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { AppIcon } from './illustrations/AppIcon';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { PrimaryButton } from './ui/PrimaryButton';
import { StatusBanner } from './ui/StatusBanner';

const TITLES = {
  body: 'Thông tin cơ thể',
  activity: 'Mức vận động',
  goal: 'Hướng mục tiêu',
  targets: 'Mục tiêu dinh dưỡng',
  rice: 'Cỡ bát cơm',
  oil: 'Dầu mỗi lần nấu',
  reminders: 'Giờ nhắc hằng ngày',
};

export type ProfileEditor = keyof typeof TITLES;

interface ProfileEditorsProps {
  session: { kind: ProfileEditor; draft: ProfileDraft } | null;
  profile: Profile | null;
  defaults: ReturnType<typeof getProfileEditorDefaults>;
  year: number;
  closing: boolean;
  saving: boolean;
  error: string | null;
  onDraftChange: (draft: ProfileDraft) => void;
  onError: (error: string | null) => void;
  onClose: () => void;
  onDismissed: () => void;
  onSave: (patch: Partial<ProfileUpsertInput>) => void;
  onSaveReminders: (times: string[]) => void;
}

const TARGET_FIELDS = [
  ['target_kcal', 'Năng lượng (kcal)'],
  ['target_protein_g', 'Đạm (g)'],
  ['target_carb_g', 'Tinh bột (g)'],
  ['target_fat_g', 'Chất béo (g)'],
] as const;

export function createProfileDraft(
  profile: Profile | null,
  defaults: ReturnType<typeof getProfileEditorDefaults>,
  year: number,
  portion: number,
  reminderTimes: readonly string[],
) {
  const targets = profile ?? getAutomaticTargets(defaults, year);
  return {
    body: {
      name: profile?.display_name ?? '',
      sex: defaults.sex,
      year: String(defaults.birth_year),
      height: String(defaults.height_cm),
      weight: String(defaults.weight_kg),
    },
    overridden: defaults.target_overridden,
    targets: TARGET_FIELDS.map(([key]) => String(targets[key])),
    portion: String(portion),
    times: REMINDER_SLOTS.map((_, index) => reminderTimes[index] ?? DEFAULT_REMINDER_TIMES[index]),
  };
}

type ProfileDraft = ReturnType<typeof createProfileDraft>;

function Field({ label, editable, style, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={[styles.field, style]}>
      <Text style={TYPOGRAPHY.captionStrong}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityState={{ disabled: editable === false }}
        editable={editable}
        placeholderTextColor={COLORS.inkMuted}
        style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.input, editable === false && styles.inputDisabled]}
      />
    </View>
  );
}

function Choice({ label, detail, selected, disabled, onPress }: {
  label: string;
  detail?: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice, selected && styles.choiceSelected, pressed && styles.pressed,
      ]}
    >
      <View style={styles.flex}>
        <Text style={TYPOGRAPHY.bodyStrong}>{label}</Text>
        {detail ? <Text style={TYPOGRAPHY.caption}>{detail}</Text> : null}
      </View>
      {selected ? <AppIcon name="check" size={17} color={COLORS.forest} /> : null}
    </Pressable>
  );
}

export function ProfileEditors({
  session, profile, defaults, year, closing, saving,
  error, onDraftChange, onError, onClose, onDismissed, onSave, onSaveReminders,
}: ProfileEditorsProps) {
  if (!session) {
    return <BottomSheetModal visible={false} onClose={onClose}>{null}</BottomSheetModal>;
  }
  const { kind: editor, draft } = session;
  const { body, overridden, targets, portion, times } = draft;
  const disabled = saving || closing;
  const change = (patch: Partial<ProfileDraft>) => {
    if (disabled) return;
    onDraftChange({ ...draft, ...patch });
    onError(null);
  };

  let content: React.ReactNode;
  let save: (() => void) | undefined;
  let saveLabel = 'Lưu';

  switch (editor) {
    case 'body':
      content = (
        <>
          {(!profile?.birth_year || !profile.height_cm || !profile.weight_kg || !profile.sex) ? (
            <Text style={TYPOGRAPHY.caption}>Kiểm tra các giá trị gợi ý trước khi lưu.</Text>
          ) : null}
          <Field label="Tên hiển thị" value={body.name} onChangeText={(name) => change({ body: { ...body, name } })} editable={!disabled} />
          <Text style={TYPOGRAPHY.captionStrong}>Giới tính</Text>
          <View style={styles.row}>
            {(['male', 'female'] as const).map((sex) => (
              <View key={sex} style={styles.flex}>
                <Choice label={sex === 'male' ? 'Nam' : 'Nữ'} selected={body.sex === sex} disabled={disabled} onPress={() => change({ body: { ...body, sex } })} />
              </View>
            ))}
          </View>
          <View style={styles.row}>
            <Field style={styles.cell} label="Năm sinh" value={body.year} keyboardType="number-pad" maxLength={4} editable={!disabled} onChangeText={(text) => change({ body: { ...body, year: text } })} />
            <Field style={styles.cell} label="Chiều cao (cm)" value={body.height} keyboardType="decimal-pad" editable={!disabled} onChangeText={(height) => change({ body: { ...body, height } })} />
            <Field style={styles.cell} label="Cân nặng (kg)" value={body.weight} keyboardType="decimal-pad" editable={!disabled} onChangeText={(weight) => change({ body: { ...body, weight } })} />
          </View>
        </>
      );
      save = () => {
        const result = validateProfileBody(body);
        if (result.error !== undefined) onError(result.error);
        else onSave(result.value);
      };
      break;
    case 'activity':
      content = ACTIVITY_OPTIONS.map((option) => (
        <Choice key={option.value} label={option.label} selected={defaults.activity_level === option.value} disabled={disabled} onPress={() => onSave({ activity_level: option.value })} />
      ));
      break;
    case 'goal':
      content = GOAL_OPTIONS.map((option) => (
        <Choice key={option.value} label={option.label} detail={option.detail} selected={defaults.goal_direction === option.value} disabled={disabled} onPress={() => onSave({ goal_direction: option.value })} />
      ));
      break;
    case 'targets':
      content = (
        <>
          <View style={styles.switchRow}>
            <Text style={[TYPOGRAPHY.bodyStrong, styles.flex]}>Tự chỉnh mục tiêu</Text>
            <Switch
              accessibilityLabel="Tự chỉnh mục tiêu"
              style={styles.switch}
              value={overridden}
              disabled={disabled}
              trackColor={{ false: COLORS.borderStrong, true: COLORS.sage }}
              thumbColor={overridden ? COLORS.forest : COLORS.surfaceElevated}
              onValueChange={(next) => {
                if (next) {
                  change({ overridden: true });
                  return;
                }
                const automatic = getAutomaticTargets(defaults, year);
                change({ overridden: false, targets: TARGET_FIELDS.map(([key]) => String(automatic[key])) });
              }}
            />
          </View>
          {!profile ? <Text style={TYPOGRAPHY.caption}>Giá trị gợi ý cho hồ sơ mới.</Text> : null}
          <View style={styles.row}>
            {TARGET_FIELDS.map(([key, label], index) => (
              <Field key={key} style={styles.targetCell} label={label} value={targets[index]}
                keyboardType="number-pad" editable={overridden && !disabled}
                onChangeText={(text) => change({ targets: targets.map((value, i) => i === index ? text : value) })}
              />
            ))}
          </View>
        </>
      );
      saveLabel = 'Lưu mục tiêu';
      save = () => {
        const result = validateProfileTargets(overridden, [targets[0], targets[1], targets[2], targets[3]]);
        if (result.error !== undefined) onError(result.error);
        else onSave(result.value);
      };
      break;
    case 'rice':
    case 'oil':
      content = (
        <Field label={editor === 'rice' ? 'Một bát cơm (g)' : 'Dầu mỗi lần nấu (g)'}
          keyboardType={editor === 'rice' ? 'number-pad' : 'decimal-pad'}
          value={portion} selectTextOnFocus editable={!disabled} onChangeText={(text) => change({ portion: text })}
        />
      );
      save = () => {
        const result = validateCustomPortion(editor, portion);
        if (result.error !== undefined) onError(result.error);
        else onSave(editor === 'rice' ? ricePortionPatch(profile, result.value) : { default_oil_g: result.value });
      };
      break;
    case 'reminders':
      content = (
        <>
          <Text style={TYPOGRAPHY.caption}>Nhập theo dạng HH:MM. Có thể để trống giờ không dùng.</Text>
          <View style={styles.row}>
            {REMINDER_SLOTS.map((label, index) => (
              <Field key={label} style={styles.cell} label={label} placeholder={DEFAULT_REMINDER_TIMES[index]}
                value={times[index]} maxLength={5} editable={!disabled}
                onChangeText={(text) => change({ times: times.map((value, i) => i === index ? text : value) })}
              />
            ))}
          </View>
        </>
      );
      saveLabel = 'Lưu giờ nhắc';
      save = () => {
        const result = validateProfileReminders(times);
        if (result.error !== undefined) onError(result.error);
        else onSaveReminders(result.value);
      };
      break;
  }

  return (
    <BottomSheetModal
      title={TITLES[editor]}
      visible={!closing}
      busy={saving}
      onClose={onClose}
      onDismissed={onDismissed}
      footer={save ? (
        <View style={styles.row}>
          <PrimaryButton label="Hủy" variant="secondary" size="md" fullWidth={false} style={styles.footerButton} disabled={disabled} onPress={onClose} />
          <PrimaryButton label={saveLabel} size="md" fullWidth={false} style={styles.footerButton} disabled={disabled} loading={saving} onPress={save} />
        </View>
      ) : saving ? <Text accessibilityLiveRegion="polite" style={TYPOGRAPHY.captionStrong}>Đang lưu…</Text> : undefined}
    >
      {error ? <StatusBanner variant="error" message={error} /> : null}
      {content}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  field: { gap: SPACE.xs },
  cell: { flexGrow: 1, flexBasis: '28%', minWidth: 82 },
  targetCell: { flexGrow: 1, flexBasis: '45%', minWidth: 100 },
  input: {
    minHeight: TOUCH_TARGET.min, borderWidth: 1, borderColor: COLORS.sageBorder,
    borderRadius: RADII.control, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md,
    backgroundColor: COLORS.surface,
  },
  inputDisabled: { backgroundColor: COLORS.surfaceSubtle, color: COLORS.inkMuted },
  choice: {
    flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_TARGET.min,
    backgroundColor: COLORS.surface, padding: SPACE.md, gap: SPACE.sm,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.control,
  },
  choiceSelected: { backgroundColor: COLORS.sage, borderColor: COLORS.forest },
  pressed: { opacity: 0.72 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  switch: { minHeight: TOUCH_TARGET.min, minWidth: TOUCH_TARGET.min },
  footerButton: { flexGrow: 1, flexBasis: '40%' },
});

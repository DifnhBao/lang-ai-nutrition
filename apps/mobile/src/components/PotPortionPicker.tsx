import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PotWithIngredients } from '../lib/api';
import {
  getPotFractionChoices,
  getPotPortionDefaults,
  getPotPortionPreview,
  getPotPortionSelection,
  getPotSummary,
  type PotPortionMode,
  type PotPortionSelection,
} from '../lib/potPresentation';
import { round1, round4 } from '../shared/nutrition';
import { COLORS, formatViDecimal, formatViNumber, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { FoodIllustration } from './illustrations/FoodIllustration';
import { PotMacroValues } from './PotMacroValues';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { PrimaryButton } from './ui/PrimaryButton';
import { SegmentedControl } from './ui/SegmentedControl';
import { StatusBanner } from './ui/StatusBanner';
import { SurfaceCard } from './ui/SurfaceCard';

interface PotPortionPickerProps {
  visible: boolean;
  pot: PotWithIngredients | null;
  saving: boolean;
  saveError: string | null;
  onClearError: () => void;
  onCancel: () => void;
  onDismissed: () => void;
  onConfirm: (selection: PotPortionSelection) => void;
}

const QUICK_GRAMS = [150, 200, 250, 300];

const MODE_OPTIONS = [
  { value: 'grams', label: 'Theo gram chín' },
  { value: 'fraction', label: 'Theo tỷ lệ' },
] as const;

interface PortionChipProps {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}

function PortionChip({ label, selected, disabled, onPress }: PortionChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.chipDisabled,
        pressed && styles.chipPressed,
      ]}
    >
      <Text style={[TYPOGRAPHY.captionStrong, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function PotPortionPicker({
  visible,
  pot,
  saving,
  saveError,
  onClearError,
  onCancel,
  onDismissed,
  onConfirm,
}: PotPortionPickerProps) {
  const [mode, setMode] = useState<PotPortionMode>('fraction');
  const [selectedFraction, setSelectedFraction] = useState(1 / 3);
  const [selectedLabel, setSelectedLabel] = useState('1/3 nồi');
  const [gramsText, setGramsText] = useState('250');

  const summary = pot ? getPotSummary(pot) : null;
  const cookedGrams = summary?.cookedGrams ?? null;
  const servings = summary?.plannedServings ?? null;

  useEffect(() => {
    if (!pot) return;
    const defaults = getPotPortionDefaults(cookedGrams, servings);
    setMode(defaults.mode);
    setSelectedFraction(defaults.fraction);
    setSelectedLabel(defaults.label);
    setGramsText(String(defaults.grams));
  }, [pot, cookedGrams, servings]);

  if (!pot || !summary) {
    return <BottomSheetModal visible={false} onClose={onCancel}>{null}</BottomSheetModal>;
  }

  const { remainingFraction, remainingPct } = summary;
  const numericGrams = Number(gramsText.replace(',', '.'));
  const parsedGrams = Number.isFinite(numericGrams) && numericGrams > 0 ? round1(numericGrams) : 0;
  const effectiveMode = cookedGrams === null ? 'fraction' : mode;
  const preview = getPotPortionPreview(pot, effectiveMode, parsedGrams, selectedFraction);
  const fractionChoices = getPotFractionChoices(servings, remainingFraction);

  const updateGrams = (value: string) => {
    setGramsText(value);
    onClearError();
  };

  const updateFraction = (value: number, label: string) => {
    setSelectedFraction(value);
    setSelectedLabel(label);
    onClearError();
  };

  const stepPercent = (delta: number) => {
    const next = Math.max(5, Math.min(100, Math.round(selectedFraction * 100) + delta));
    updateFraction(next / 100, `${next}% nồi`);
  };

  const stepGrams = (delta: number) => {
    updateGrams(String(Math.max(10, Math.round(parsedGrams + delta))));
  };

  return (
    <BottomSheetModal
      visible={visible}
      busy={saving}
      onClose={onCancel}
      onDismissed={onDismissed}
      title="Ăn từ nồi này"
      footer={(
        <>
          {saveError ? <StatusBanner variant="error" message={saveError} /> : null}
          <PrimaryButton
            label="Ghi vào hôm nay"
            loading={saving}
            disabled={!preview}
            onPress={() => {
              if (!preview || saving) return;
              Keyboard.dismiss();
              onConfirm(getPotPortionSelection(pot, effectiveMode, parsedGrams, selectedLabel, preview));
            }}
          />
        </>
      )}
    >
      <View style={styles.potHeader}>
        <FoodIllustration isPot name={pot.name} size={58} />
        <View style={styles.potTitle}>
          <Text style={TYPOGRAPHY.cardTitle}>{pot.name}</Text>
          <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
            Còn khoảng {remainingPct}%
            {cookedGrams !== null ? ` · Tổng chín ${formatViDecimal(cookedGrams).replace(/,0$/, '')} g` : ''}
          </Text>
        </View>
      </View>
      {cookedGrams !== null ? (
        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={(value) => {
            setMode(value);
            onClearError();
          }}
          disabled={saving}
          style={styles.segment}
        />
      ) : null}

      {effectiveMode === 'grams' ? (
        <>
          <View style={styles.stepper}>
            <PrimaryButton
              label="−50"
              accessibilityLabel="Giảm 50 gram"
              disabled={saving}
              onPress={() => stepGrams(-50)}
              fullWidth={false}
              size="sm"
              variant="secondary"
              style={styles.step}
            />
            <View style={styles.inputWrap}>
              <TextInput
                accessibilityLabel="Gram chín của phần ăn"
                style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.input]}
                value={gramsText}
                onChangeText={updateGrams}
                editable={!saving}
                keyboardType="decimal-pad"
                selectTextOnFocus
              />
              <Text style={TYPOGRAPHY.captionStrong}>g</Text>
            </View>
            <PrimaryButton
              label="+50"
              accessibilityLabel="Tăng 50 gram"
              disabled={saving}
              onPress={() => stepGrams(50)}
              fullWidth={false}
              size="sm"
              variant="secondary"
              style={styles.step}
            />
          </View>
          <View style={styles.chips}>
            {QUICK_GRAMS.map((grams) => (
              <PortionChip
                key={grams}
                label={`${grams} g`}
                selected={Math.abs(parsedGrams - grams) < 0.5}
                disabled={saving}
                onPress={() => updateGrams(String(grams))}
              />
            ))}
          </View>
          <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
            {preview && cookedGrams !== null
              ? `${formatViDecimal(parsedGrams).replace(/,0$/, '')} g / ${formatViDecimal(cookedGrams).replace(/,0$/, '')} g ≈ ${formatViDecimal(preview.fraction * 100).replace(/,0$/, '')}% nồi`
              : 'Nhập số gram chín lớn hơn 0.'}
          </Text>
        </>
      ) : (
        <>
          <View style={styles.chips}>
            {fractionChoices.map((choice) => (
              <PortionChip
                key={choice.key}
                label={choice.label}
                selected={Math.abs(round4(selectedFraction) - round4(choice.value)) < 0.002}
                disabled={saving}
                onPress={() => updateFraction(choice.value, choice.label)}
              />
            ))}
          </View>
          <View style={styles.stepper}>
            <PrimaryButton
              label="−5%"
              accessibilityLabel="Giảm 5 điểm phần trăm"
              disabled={saving}
              onPress={() => stepPercent(-5)}
              variant="secondary"
              size="sm"
              fullWidth={false}
              style={styles.step}
            />
            <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>{Math.round(selectedFraction * 100)}% nồi</Text>
            <PrimaryButton
              label="+5%"
              accessibilityLabel="Tăng 5 điểm phần trăm"
              disabled={saving}
              onPress={() => stepPercent(5)}
              variant="secondary"
              size="sm"
              fullWidth={false}
              style={styles.step}
            />
          </View>
        </>
      )}

      <SurfaceCard variant="subtle" padding="sm" style={styles.preview}>
        <Text style={TYPOGRAPHY.captionStrong}>Dinh dưỡng phần ăn</Text>
        <Text style={TYPOGRAPHY.displayNumber}>{preview ? `${formatViNumber(preview.kcal)} kcal` : '—'}</Text>
        <PotMacroValues nutrition={preview} />
      </SurfaceCard>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  potHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  potTitle: { flex: 1, gap: SPACE.xs },
  segment: { minHeight: TOUCH_TARGET.min + 2 * SPACE.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  chip: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.xs,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
  },
  chipSelected: { backgroundColor: COLORS.sage, borderColor: COLORS.forest },
  chipTextSelected: { color: COLORS.forest },
  chipDisabled: { opacity: 0.65 },
  chipPressed: { opacity: 0.8 },
  stepper: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm },
  step: { minWidth: TOUCH_TARGET.min, minHeight: TOUCH_TARGET.min },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACE.md,
    gap: SPACE.xs,
  },
  input: { minWidth: 54, minHeight: TOUCH_TARGET.min, textAlign: 'right' },
  preview: { gap: SPACE.xs },
});

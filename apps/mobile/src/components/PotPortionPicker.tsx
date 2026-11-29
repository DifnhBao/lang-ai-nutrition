import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  calcPotPortionNutrition,
  calcPotRemainingFraction,
  round1,
  round4,
  type PotPortionNutrition,
} from '../shared/nutrition';
import type { PotWithIngredients } from '../lib/api';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';

export interface PotPortionSelection {
  pot: PotWithIngredients;
  portionFraction: number;
  cookedGrams: number | null;
  nutrition: PotPortionNutrition;
  label: string;
}

interface PotPortionPickerProps {
  visible: boolean;
  pot: PotWithIngredients | null;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (selection: PotPortionSelection) => void;
}

type PickerMode = 'fraction' | 'grams';

const QUICK_FRACTIONS: ReadonlyArray<{ key: string; label: string; value: number }> = [
  { key: '1/2', label: '1/2 nồi', value: 0.5 },
  { key: '1/3', label: '1/3 nồi', value: 1 / 3 },
  { key: '1/4', label: '1/4 nồi', value: 0.25 },
  { key: '1/5', label: '1/5 nồi', value: 0.2 },
];

const QUICK_GRAMS = [150, 200, 250, 300];

export function PotPortionPicker({
  visible,
  pot,
  saving,
  onCancel,
  onConfirm,
}: PotPortionPickerProps) {
  const keyboardHeight = useKeyboardHeight();
  const [mode, setMode] = useState<PickerMode>('fraction');
  const [selectedFraction, setSelectedFraction] = useState<number>(1 / 3);
  const [selectedLabel, setSelectedLabel] = useState<string>('1/3 nồi');
  const [gramsText, setGramsText] = useState<string>('250');
  const [err, setErr] = useState<string | null>(null);

  const hasCookedWeight = Boolean(pot?.total_cooked_grams && pot.total_cooked_grams > 0);
  const remainingFraction = pot ? calcPotRemainingFraction(pot.consumed_fraction) : 1;

  useEffect(() => {
    if (!visible || !pot) return;
    setErr(null);

    if (pot.total_cooked_grams && pot.total_cooked_grams > 0) {
      setMode('grams');
      const suggestedG = Math.max(
        50,
        Math.round(
          pot.planned_servings && pot.planned_servings > 0
            ? pot.total_cooked_grams / pot.planned_servings
            : Math.min(250, pot.total_cooked_grams * 0.33),
        ),
      );
      setGramsText(String(suggestedG));
    } else {
      setMode('fraction');
    }

    if (pot.planned_servings && pot.planned_servings > 0) {
      setSelectedFraction(1 / pot.planned_servings);
      setSelectedLabel(`1 suất (1/${round1(pot.planned_servings)})`);
    } else {
      setSelectedFraction(1 / 3);
      setSelectedLabel('1/3 nồi');
    }
  }, [visible, pot]);

  const parsedGrams = useMemo(() => {
    const num = Number(gramsText.replace(',', '.'));
    return Number.isFinite(num) && num > 0 ? round1(num) : 0;
  }, [gramsText]);

  const preview: PotPortionNutrition | null = useMemo(() => {
    if (!pot) return null;
    const totals = {
      kcal: pot.total_kcal,
      protein_g: pot.total_protein_g,
      carb_g: pot.total_carb_g,
      fat_g: pot.total_fat_g,
    };

    try {
      if (mode === 'grams' && hasCookedWeight) {
        if (parsedGrams <= 0) return null;
        return calcPotPortionNutrition(totals, {
          cooked_grams: parsedGrams,
          total_cooked_grams: pot.total_cooked_grams,
        });
      }
      if (selectedFraction <= 0) return null;
      return calcPotPortionNutrition(totals, { fraction: selectedFraction });
    } catch {
      return null;
    }
  }, [pot, mode, hasCookedWeight, parsedGrams, selectedFraction]);

  if (!pot) return null;

  const handleStepPercent = (deltaPct: number) => {
    setErr(null);
    const currentPct = Math.round(selectedFraction * 100);
    const nextPct = Math.max(5, Math.min(100, currentPct + deltaPct));
    setSelectedFraction(nextPct / 100);
    setSelectedLabel(`${nextPct}% nồi`);
  };

  const handleStepGrams = (delta: number) => {
    setErr(null);
    const next = Math.max(10, Math.round((parsedGrams || 0) + delta));
    setGramsText(String(next));
  };

  const handleConfirmPress = () => {
    if (!preview) {
      setErr(mode === 'grams' ? 'Nhập số gram chín > 0' : 'Chọn tỷ lệ phần ăn hợp lệ');
      return;
    }

    const cookedGrams =
      mode === 'grams' && hasCookedWeight
        ? parsedGrams
        : hasCookedWeight && pot.total_cooked_grams
          ? round1(pot.total_cooked_grams * preview.fraction)
          : null;

    const label =
      mode === 'grams' && cookedGrams
        ? `${Math.round(cookedGrams)}g (${Math.round(preview.fraction * 100)}%)`
        : selectedLabel;

    onConfirm({
      pot,
      portionFraction: preview.fraction,
      cookedGrams,
      nutrition: preview,
      label,
    });
  };

  const fractionChoices: Array<{ key: string; label: string; value: number }> = [];
  if (pot.planned_servings && pot.planned_servings > 0) {
    fractionChoices.push({
      key: '1-serving',
      label: `1 suất (1/${round1(pot.planned_servings)})`,
      value: 1 / pot.planned_servings,
    });
  }
  for (const item of QUICK_FRACTIONS) {
    if (
      !fractionChoices.some((c) => Math.abs(c.value - item.value) < 0.002)
    ) {
      fractionChoices.push(item);
    }
  }
  if (remainingFraction > 0.05 && remainingFraction < 0.98) {
    const remPct = Math.round(remainingFraction * 100);
    fractionChoices.push({
      key: 'remaining',
      label: `Còn lại (${remPct}%)`,
      value: remainingFraction,
    });
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={saving ? undefined : onCancel}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          Platform.OS === 'android' && keyboardHeight > 0 && { paddingBottom: keyboardHeight },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.title} numberOfLines={1}>
                {pot.name}
              </Text>
              <Text style={[styles.subtitle, TABULAR_NUMS]}>
                Còn ~{Math.round(remainingFraction * 100)}%
                {pot.total_cooked_grams
                  ? ` · Tổng chín ${formatViNumber(pot.total_cooked_grams)}g`
                  : ''}
              </Text>
            </View>
            <Pressable style={styles.closeBtn} disabled={saving} onPress={onCancel}>
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Chuyển chế độ khi Nồi đã có tổng gram chín */}
          {hasCookedWeight ? (
            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modePill, mode === 'grams' && styles.modePillActive]}
                onPress={() => {
                  setMode('grams');
                  setErr(null);
                }}
              >
                <Text
                  style={[
                    styles.modePillText,
                    mode === 'grams' && styles.modePillTextActive,
                  ]}
                >
                  Theo gram chín
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modePill, mode === 'fraction' && styles.modePillActive]}
                onPress={() => {
                  setMode('fraction');
                  setErr(null);
                }}
              >
                <Text
                  style={[
                    styles.modePillText,
                    mode === 'fraction' && styles.modePillTextActive,
                  ]}
                >
                  Theo tỷ lệ
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Chọn theo tỷ lệ hoặc gram chín */}
          {mode === 'grams' && hasCookedWeight ? (
            <View style={styles.inputSection}>
              <View style={styles.stepperRow}>
                <Pressable style={styles.stepBtn} onPress={() => handleStepGrams(-50)}>
                  <Text style={styles.stepBtnText}>−50</Text>
                </Pressable>
                <View style={styles.gramInputWrap}>
                  <TextInput
                    style={[styles.gramInput, TABULAR_NUMS]}
                    value={gramsText}
                    onChangeText={(t) => {
                      setGramsText(t);
                      setErr(null);
                    }}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                  />
                  <Text style={styles.gramUnit}>g</Text>
                </View>
                <Pressable style={styles.stepBtn} onPress={() => handleStepGrams(50)}>
                  <Text style={styles.stepBtnText}>+50</Text>
                </Pressable>
              </View>

              <View style={styles.chipWrap}>
                {QUICK_GRAMS.map((g) => {
                  const active = Math.abs(parsedGrams - g) < 0.5;
                  return (
                    <Pressable
                      key={g}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setGramsText(String(g));
                        setErr(null);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive, TABULAR_NUMS]}>
                        {g}g
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {preview && pot.total_cooked_grams ? (
                <Text style={[styles.ratioHint, TABULAR_NUMS]}>
                  {Math.round(parsedGrams)}g / {Math.round(pot.total_cooked_grams)}g ={' '}
                  {round1(preview.fraction * 100)}% nồi
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.inputSection}>
              <View style={styles.chipWrap}>
                {fractionChoices.map((choice) => {
                  const active =
                    Math.abs(round4(selectedFraction) - round4(choice.value)) < 0.002;
                  return (
                    <Pressable
                      key={choice.key}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setSelectedFraction(choice.value);
                        setSelectedLabel(choice.label);
                        setErr(null);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {choice.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.stepperRow}>
                <Pressable style={styles.stepBtn} onPress={() => handleStepPercent(-5)}>
                  <Text style={styles.stepBtnText}>−5%</Text>
                </Pressable>
                <Text style={[styles.pctDisplay, TABULAR_NUMS]}>
                  {Math.round(selectedFraction * 100)}% nồi
                </Text>
                <Pressable style={styles.stepBtn} onPress={() => handleStepPercent(5)}>
                  <Text style={styles.stepBtnText}>+5%</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Xem trước macro tất định */}
          <View style={styles.previewCard}>
            <Text style={[styles.previewKcal, TABULAR_NUMS]}>
              {preview ? `${formatViNumber(preview.kcal)} kcal` : '—'}
            </Text>
            <View style={styles.previewPills}>
              <Text style={[styles.macroChip, styles.proteinChip, TABULAR_NUMS]}>
                Đạm {preview ? Math.round(preview.protein_g) : 0}g
              </Text>
              <Text style={[styles.macroChip, styles.carbChip, TABULAR_NUMS]}>
                TB {preview ? Math.round(preview.carb_g) : 0}g
              </Text>
              <Text style={[styles.macroChip, styles.fatChip, TABULAR_NUMS]}>
                Béo {preview ? Math.round(preview.fat_g) : 0}g
              </Text>
            </View>
          </View>

          {err ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{err}</Text>
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              (saving || !preview) && styles.saveBtnDisabled,
              pressed && !saving && preview && styles.saveBtnPressed,
            ]}
            disabled={saving || !preview}
            onPress={handleConfirmPress}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Ghi vào hôm nay</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'android' ? 18 : 26,
    gap: 14,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerTitleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    padding: 3,
    gap: 4,
  },
  modePill: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.control - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillActive: {
    backgroundColor: COLORS.surface,
  },
  modePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  modePillTextActive: {
    color: COLORS.brandDark,
  },
  inputSection: {
    gap: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  chipTextActive: {
    color: COLORS.brandDark,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stepBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingHorizontal: 16,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  pctDisplay: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    minWidth: 92,
    textAlign: 'center',
  },
  gramInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.brand,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    minWidth: 104,
    minHeight: 44,
  },
  gramInput: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    minWidth: 56,
    textAlign: 'right',
    paddingVertical: 6,
  },
  gramUnit: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkMuted,
    marginLeft: 4,
  },
  ratioHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  previewCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  previewKcal: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.ink,
  },
  previewPills: {
    flexDirection: 'row',
    gap: 6,
  },
  macroChip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  proteinChip: {
    backgroundColor: COLORS.proteinSoft,
    color: COLORS.protein,
  },
  carbChip: {
    backgroundColor: COLORS.carbSoft,
    color: COLORS.carb,
  },
  fatChip: {
    backgroundColor: COLORS.fatSoft,
    color: COLORS.fat,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  saveBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: RADII.card,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: COLORS.borderStrong,
  },
  saveBtnPressed: {
    opacity: 0.88,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});

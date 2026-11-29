import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { CookingMethod } from '../shared/schemas/domain';
import { calcPotRemainingFraction, round1 } from '../shared/nutrition';
import type { PotWithIngredients } from '../lib/api';
import { CARD_SHADOW, COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';
import { ExpandChevron } from './ExpandChevron';

const COOKING_METHOD_LABELS: Record<CookingMethod, string> = {
  kho: 'Kho',
  xao: 'Xào',
  chien: 'Chiên',
  luoc: 'Luộc',
  canh: 'Canh',
  nuong: 'Nướng',
  other: 'Nấu mẻ',
};

interface PotCardProps {
  pot: PotWithIngredients;
  busy?: boolean;
  onEatFromPot?: (pot: PotWithIngredients) => void;
  onUpdateCookedGrams?: (pot: PotWithIngredients, grams: number | null) => Promise<void>;
  onMarkFinished?: (pot: PotWithIngredients) => void;
  onReopenPot?: (pot: PotWithIngredients) => void;
}

export function PotCard({
  pot,
  busy = false,
  onEatFromPot,
  onUpdateCookedGrams,
  onMarkFinished,
  onReopenPot,
}: PotCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingCooked, setEditingCooked] = useState(false);
  const [cookedText, setCookedText] = useState(
    pot.total_cooked_grams ? String(Math.round(pot.total_cooked_grams)) : '',
  );
  const [savingCooked, setSavingCooked] = useState(false);
  const [cookedErr, setCookedErr] = useState<string | null>(null);

  const isFinished = pot.status === 'finished';
  const remainingFraction = isFinished
    ? 0
    : calcPotRemainingFraction(pot.consumed_fraction);
  const remainingPct = Math.round(remainingFraction * 100);
  const methodLabel = pot.cooking_method
    ? COOKING_METHOD_LABELS[pot.cooking_method]
    : null;

  const metaParts: string[] = [];
  if (pot.planned_servings) {
    metaParts.push(`${round1(pot.planned_servings)} suất`);
  }
  if (pot.total_cooked_grams) {
    metaParts.push(`Chín ${formatViNumber(pot.total_cooked_grams)}g`);
  } else if (pot.total_raw_grams > 0) {
    metaParts.push(`Sống ${formatViNumber(pot.total_raw_grams)}g`);
  }

  const handleOpenCookedEditor = () => {
    setCookedText(
      pot.total_cooked_grams ? String(Math.round(pot.total_cooked_grams)) : '',
    );
    setCookedErr(null);
    setEditingCooked((prev) => !prev);
  };

  const handleSaveCooked = async () => {
    if (!onUpdateCookedGrams) return;
    const trimmed = cookedText.trim().replace(',', '.');
    if (trimmed === '') {
      setSavingCooked(true);
      setCookedErr(null);
      try {
        await onUpdateCookedGrams(pot, null);
        setEditingCooked(false);
      } catch (err) {
        setCookedErr(err instanceof Error ? err.message : 'Lỗi cập nhật.');
      } finally {
        setSavingCooked(false);
      }
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setCookedErr('Nhập số gram chín > 0');
      return;
    }

    setSavingCooked(true);
    setCookedErr(null);
    try {
      await onUpdateCookedGrams(pot, parsed);
      setEditingCooked(false);
    } catch (err) {
      setCookedErr(err instanceof Error ? err.message : 'Lỗi cập nhật.');
    } finally {
      setSavingCooked(false);
    }
  };

  return (
    <View style={[styles.card, isFinished && styles.cardFinished]}>
      {/* Phần trên gọn gàng: chạm để bung danh sách nguyên liệu */}
      <Pressable style={styles.headerArea} onPress={() => setExpanded((p) => !p)}>
        <View style={styles.topRow}>
          <View style={styles.titleWrap}>
            <Text style={[styles.name, isFinished && styles.nameFinished]} numberOfLines={1}>
              {pot.name}
            </Text>
            {methodLabel ? (
              <View style={styles.methodPill}>
                <Text style={styles.methodPillText}>{methodLabel}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.topRight}>
            <Text style={[styles.kcalText, TABULAR_NUMS]}>
              {formatViNumber(pot.total_kcal)} kcal
            </Text>
            {pot.pot_ingredients.length > 0 ? (
              <ExpandChevron expanded={expanded} />
            ) : null}
          </View>
        </View>

        {/* Thanh tỷ lệ còn lại + thông tin ngắn */}
        <View style={styles.progressRow}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.max(0, remainingPct))}%` },
                remainingPct <= 25 && !isFinished && styles.progressFillLow,
              ]}
            />
          </View>
          <Text style={[styles.remainText, TABULAR_NUMS]}>
            {isFinished ? 'Đã hết' : `Còn ~${remainingPct}%`}
          </Text>
        </View>

        <View style={styles.bottomMetaRow}>
          <View style={styles.macroRow}>
            <Text style={[styles.macroPill, styles.proteinPill, TABULAR_NUMS]}>
              Đạm {Math.round(pot.total_protein_g)}g
            </Text>
            <Text style={[styles.macroPill, styles.carbPill, TABULAR_NUMS]}>
              TB {Math.round(pot.total_carb_g)}g
            </Text>
            <Text style={[styles.macroPill, styles.fatPill, TABULAR_NUMS]}>
              Béo {Math.round(pot.total_fat_g)}g
            </Text>
          </View>
          {metaParts.length > 0 ? (
            <Text style={[styles.metaNote, TABULAR_NUMS]} numberOfLines={1}>
              {metaParts.join(' · ')}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {/* Ngăn chi tiết nguyên liệu (Progressive Disclosure) */}
      {expanded && pot.pot_ingredients.length > 0 ? (
        <View style={styles.ingredientsBox}>
          {pot.pot_ingredients.map((ing) => (
            <View key={ing.id} style={styles.ingRow}>
              <Text style={styles.ingName} numberOfLines={1}>
                {ing.display_name}
                {ing.is_oil_suggestion ? ' (dầu)' : ''}
              </Text>
              <Text style={[styles.ingMeta, TABULAR_NUMS]}>
                {Math.round(ing.raw_grams)}g · {Math.round(ing.kcal)} kcal
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Ô nhập nhanh gram chín tổng */}
      {editingCooked && !isFinished ? (
        <View style={styles.cookedEditor}>
          <View style={styles.cookedInputWrap}>
            <TextInput
              style={[styles.cookedInput, TABULAR_NUMS]}
              value={cookedText}
              onChangeText={(t) => {
                setCookedText(t);
                setCookedErr(null);
              }}
              placeholder="Tổng gram chín (vd 900)"
              placeholderTextColor={COLORS.inkSubtle}
              keyboardType="decimal-pad"
              autoFocus
            />
            <Text style={styles.cookedUnit}>g</Text>
          </View>
          <Pressable
            style={[styles.cookedSaveBtn, savingCooked && styles.btnDisabled]}
            disabled={savingCooked}
            onPress={() => void handleSaveCooked()}
          >
            {savingCooked ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.cookedSaveBtnText}>Lưu</Text>
            )}
          </Pressable>
          <Pressable
            style={styles.cookedCancelBtn}
            disabled={savingCooked}
            onPress={() => setEditingCooked(false)}
          >
            <Text style={styles.cookedCancelBtnText}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      {cookedErr ? <Text style={styles.cookedErrText}>{cookedErr}</Text> : null}

      {/* Hàng hành động */}
      {!isFinished ? (
        <View style={styles.actionsRow}>
          <Pressable
            style={({ pressed }) => [
              styles.eatBtn,
              busy && styles.btnDisabled,
              pressed && !busy && styles.btnPressed,
            ]}
            disabled={busy}
            onPress={() => onEatFromPot?.(pot)}
          >
            <Text style={styles.eatBtnText}>Ăn từ nồi này</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.secondaryBtn,
              editingCooked && styles.secondaryBtnActive,
              pressed && styles.btnPressed,
            ]}
            disabled={busy}
            onPress={handleOpenCookedEditor}
          >
            <Text
              style={[
                styles.secondaryBtnText,
                editingCooked && styles.secondaryBtnTextActive,
              ]}
            >
              {pot.total_cooked_grams ? `${Math.round(pot.total_cooked_grams)}g chín` : 'Cân chín'}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.finishBtn,
              busy && styles.btnDisabled,
              pressed && !busy && styles.btnPressed,
            ]}
            disabled={busy}
            onPress={() => onMarkFinished?.(pot)}
          >
            <Text style={styles.finishBtnText}>Đã hết</Text>
          </Pressable>
        </View>
      ) : onReopenPot ? (
        <View style={styles.finishedActionsRow}>
          <Pressable
            style={styles.secondaryBtn}
            disabled={busy}
            onPress={() => onReopenPot(pot)}
          >
            <Text style={styles.secondaryBtnText}>Mở lại nồi</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardFinished: {
    opacity: 0.78,
    backgroundColor: COLORS.surfaceSubtle,
  },
  headerArea: {
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    flexShrink: 1,
  },
  nameFinished: {
    color: COLORS.inkSecondary,
  },
  methodPill: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  methodPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kcalText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brand,
  },
  progressFillLow: {
    backgroundColor: COLORS.amber,
  },
  remainText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    minWidth: 62,
    textAlign: 'right',
  },
  bottomMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  macroRow: {
    flexDirection: 'row',
    gap: 5,
  },
  macroPill: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  proteinPill: {
    backgroundColor: COLORS.proteinSoft,
    color: COLORS.protein,
  },
  carbPill: {
    backgroundColor: COLORS.carbSoft,
    color: COLORS.carb,
  },
  fatPill: {
    backgroundColor: COLORS.fatSoft,
    color: COLORS.fat,
  },
  metaNote: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  ingredientsBox: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    paddingTop: 8,
    gap: 5,
  },
  ingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  ingName: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.inkSecondary,
    flex: 1,
  },
  ingMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  cookedEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  cookedInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.brand,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    minHeight: 42,
  },
  cookedInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    paddingVertical: 6,
  },
  cookedUnit: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
    marginLeft: 4,
  },
  cookedSaveBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cookedSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  cookedCancelBtn: {
    width: 38,
    minHeight: 42,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cookedCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  cookedErrText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  eatBtn: {
    flex: 1,
    backgroundColor: COLORS.brand,
    borderRadius: RADII.control,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eatBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    minHeight: 44,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnActive: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  secondaryBtnTextActive: {
    color: COLORS.brandDark,
  },
  finishBtn: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    minHeight: 44,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  finishedActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnPressed: {
    opacity: 0.85,
  },
});

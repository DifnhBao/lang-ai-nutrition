import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { FoodCandidate } from '../shared/schemas/parse';
import {
  formatPotFractionLabel,
  type EditableMealItem,
} from '../lib/confirmation';
import {
  buildQuickStepperPresentation,
  formatFoodSourceLabel,
  getPantryHint,
  resolveConfirmationItemIllustration,
  type ConfirmationIllustrationResolvers,
} from '../lib/confirmationPresentation';
import {
  resolveFoodIllustration,
  resolvePotIllustration,
} from '../assets';
import {
  BORDER_WIDTH,
  COLORS,
  formatViNumber,
  RADII,
  SPACE,
  TABULAR_NUMS,
  TOUCH_TARGET,
} from '../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../theme/typography';
import { AppIcon, FoodIllustration } from './illustrations';

const POT_QUICK_FRACTIONS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '1/2', value: 0.5 },
  { label: '1/3', value: 1 / 3 },
  { label: '1/4', value: 0.25 },
];

const CONFIRMATION_ILLUSTRATION_RESOLVERS: ConfirmationIllustrationResolvers = {
  resolveFood: (query) => resolveFoodIllustration(query).assetId,
  resolvePot: (name) => resolvePotIllustration(name).assetId,
};

export interface ConfirmationItemRowProps {
  row: EditableMealItem;
  expanded: boolean;
  disabled: boolean;
  showTopDivider?: boolean;
  onToggleExpand: (localId: string) => void;
  onGramsChange: (localId: string, text: string) => void;
  onStepGrams: (localId: string, delta: number, minGrams?: number) => void;
  onSetPotFraction: (localId: string, fraction: number) => void;
  onStepPotPercent: (localId: string, deltaPct: number) => void;
  onFlipState: (localId: string) => void;
  onPickCandidate: (localId: string, cand: FoodCandidate) => void;
  onDelete: (localId: string) => void;
  onInputFocus?: (localId: string) => void;
}

/**
 * Dòng thực phẩm chuẩn V2 trong ConfirmationCard (Reference 01 & D18):
 * - Tái sử dụng FoodIllustration (48dp, fadeDuration={0}, React.memo) với name + state + source.
 * - Stepper nhanh ngay mặt gọn bám đúng quy tắc gram (±50g / ±5g dầu) và phần Nồi (±5% / ±50g).
 * - Responsive cho màn 360dp / fontScale > 1.15: tự tách stepper xuống dòng riêng, giữ vùng chạm >= 44dp.
 * - Ngăn mở rộng chứa ô nhập gram chính xác (decimal-pad), chip Nồi, nguồn tiếng Việt, tối đa 3 candidates & nút Xóa.
 */
export const ConfirmationItemRow = React.memo(function ConfirmationItemRow({
  row,
  expanded,
  disabled,
  showTopDivider = false,
  onToggleExpand,
  onGramsChange,
  onStepGrams,
  onSetPotFraction,
  onStepPotPercent,
  onFlipState,
  onPickCandidate,
  onDelete,
  onInputFocus,
}: ConfirmationItemRowProps) {
  const { width, fontScale } = useWindowDimensions();
  const isCompactLayout = width < 375 || fontScale > 1.15;

  const isPotRow = row.potId !== null;
  const isOilRow = row.isOilSuggestion;
  const isAiEstimate =
    !isPotRow &&
    (row.source === 'ai_estimate' || row.flags.includes('ai_estimate'));
  const pantryHint = getPantryHint(row);
  const isLowConf = row.flags.includes('low_confidence');

  const stepper = useMemo(
    () => buildQuickStepperPresentation(row),
    [
      row.display_name,
      row.grams,
      row.potId,
      row.portionFraction,
      row.potTotalCookedGrams,
      row.isOilSuggestion,
    ],
  );

  const sourceLabel = useMemo(
    () =>
      formatFoodSourceLabel(row.source, {
        isPotRow,
        isOilSuggestion: isOilRow,
      }),
    [row.source, isPotRow, isOilRow],
  );

  const illustrationAssetId = useMemo(
    () =>
      resolveConfirmationItemIllustration(
        {
          name: row.display_name,
          state: row.state,
          source: row.source,
          isPot: isPotRow,
        },
        CONFIRMATION_ILLUSTRATION_RESOLVERS,
      ),
    [row.display_name, row.state, row.source, isPotRow],
  );

  let portionNote = `${Math.round(row.grams)}g`;
  if (isPotRow) {
    if (row.grams > 0 && row.potTotalCookedGrams) {
      portionNote = `${Math.round(row.grams)}g / ${Math.round(row.potTotalCookedGrams)}g (${Math.round((row.portionFraction ?? 0) * 100)}%)`;
    } else if (row.portionFraction) {
      portionNote = formatPotFractionLabel(row.portionFraction);
    }
  }

  const handleDecrement = () => {
    if (disabled) return;
    if (stepper.mode === 'pot_fraction') {
      onStepPotPercent(row.localId, -stepper.stepDelta);
      return;
    }
    onStepGrams(row.localId, -stepper.stepDelta, stepper.minValue);
  };

  const handleIncrement = () => {
    if (disabled) return;
    if (stepper.mode === 'pot_fraction') {
      onStepPotPercent(row.localId, stepper.stepDelta);
      return;
    }
    onStepGrams(row.localId, stepper.stepDelta, stepper.minValue);
  };

  const renderQuickStepper = () => (
    <View
      style={[
        styles.stepperPill,
        isCompactLayout && styles.stepperPillCompact,
        disabled && styles.controlDisabled,
      ]}
    >
      <Pressable
        style={({ pressed }) => [
          styles.stepperBtn,
          pressed && !disabled && styles.stepperBtnPressed,
        ]}
        disabled={disabled}
        onPress={handleDecrement}
        hitSlop={{ top: 5, bottom: 5, left: 5, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel={stepper.decrementA11y}
        accessibilityState={{ disabled }}
      >
        <AppIcon name="minus" size={14} color={COLORS.ink} />
      </Pressable>

      <Pressable
        style={({ pressed }) => [
          styles.stepperValueBtn,
          pressed && !disabled && styles.stepperValuePressed,
        ]}
        disabled={disabled}
        onPress={() => onToggleExpand(row.localId)}
        hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
        accessibilityRole="button"
        accessibilityLabel={`Mở chỉnh chi tiết ${row.display_name}, hiện tại ${stepper.valueLabel}`}
        accessibilityState={{ expanded, disabled }}
      >
        <Text
          style={[styles.stepperValueText, TABULAR_NUMS]}
          numberOfLines={1}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
        >
          {stepper.valueLabel}
        </Text>
      </Pressable>

      <Pressable
        style={({ pressed }) => [
          styles.stepperBtn,
          pressed && !disabled && styles.stepperBtnPressed,
        ]}
        disabled={disabled}
        onPress={handleIncrement}
        hitSlop={{ top: 5, bottom: 5, left: 2, right: 5 }}
        accessibilityRole="button"
        accessibilityLabel={stepper.incrementA11y}
        accessibilityState={{ disabled }}
      >
        <AppIcon name="plus" size={14} color={COLORS.ink} />
      </Pressable>
    </View>
  );

  return (
    <View
      style={[
        styles.rowRoot,
        showTopDivider && styles.rowTopDivider,
        isAiEstimate && styles.rowWarningTint,
      ]}
    >
      {/* Mặt gọn mặc định: vùng thông tin tách biệt với vùng stepper để không bấm nhầm đóng/mở */}
      <View style={styles.summaryWrap}>
        <View style={styles.mainRow}>
          <Pressable
            style={({ pressed }) => [
              styles.infoPressable,
              pressed && !disabled && styles.infoPressed,
            ]}
            disabled={disabled}
            onPress={() => onToggleExpand(row.localId)}
            accessibilityRole="button"
            accessibilityLabel={`${row.display_name}, ${portionNote}, khoảng ${Math.round(row.nutrition.kcal)} kcal. Chạm để ${expanded ? 'thu gọn' : 'chỉnh chi tiết'}`}
            accessibilityState={{ expanded, disabled }}
          >
            <View style={styles.illusWrap}>
              <FoodIllustration
                assetId={illustrationAssetId}
                name={row.display_name}
                size={48}
              />
            </View>

            <View style={styles.infoCol}>
              <View style={styles.titleLine}>
                <Text
                  style={[TYPOGRAPHY.cardTitle, styles.itemName]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                >
                  {row.display_name}
                </Text>
                <View style={styles.editIconWrap} pointerEvents="none">
                  <AppIcon
                    name="edit"
                    size={13}
                    color={expanded ? COLORS.forest : COLORS.limeDeep}
                  />
                </View>
              </View>

              {/* Dòng trạng thái + kcal */}
              <View style={styles.stateKcalRow}>
                {isPotRow ? (
                  <View style={styles.potBadge}>
                    <Text
                      style={styles.potBadgeText}
                      numberOfLines={1}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      Từ Nồi
                    </Text>
                  </View>
                ) : isOilRow ? (
                  <View style={styles.oilBadge}>
                    <Text
                      style={styles.oilBadgeText}
                      numberOfLines={1}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      Dầu gợi ý
                    </Text>
                  </View>
                ) : row.state !== 'na' ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.statePill,
                      row.state === 'raw'
                        ? styles.statePillRaw
                        : styles.statePillCooked,
                      pressed && !disabled && styles.statePillPressed,
                      disabled && styles.controlDisabled,
                    ]}
                    disabled={disabled}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    onPress={(e) => {
                      e.stopPropagation();
                      onFlipState(row.localId);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Trạng thái ${row.state === 'raw' ? 'Sống' : 'Chín'}. Chạm để chuyển đổi`}
                    accessibilityState={{ disabled }}
                  >
                    <Text
                      style={[
                        styles.statePillText,
                        row.state === 'raw'
                          ? styles.statePillTextRaw
                          : styles.statePillTextCooked,
                      ]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      {row.state === 'raw' ? 'Sống ⇄' : 'Chín ⇄'}
                    </Text>
                  </Pressable>
                ) : null}

                <Text
                  style={[styles.kcalText, TABULAR_NUMS]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  ≈ {formatViNumber(row.nutrition.kcal)} kcal
                </Text>
              </View>
            </View>
          </Pressable>

          {/* Stepper đặt cùng hàng trên màn rộng tiêu chuẩn */}
          {!isCompactLayout ? (
            <View style={styles.rightCol}>
              {renderQuickStepper()}
              {isOilRow && !expanded ? (
                <Pressable
                  style={styles.removeOilBtn}
                  disabled={disabled}
                  hitSlop={8}
                  onPress={() => onDelete(row.localId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Bỏ ${row.display_name}`}
                  accessibilityState={{ disabled }}
                >
                  <Text
                    style={[
                      styles.removeOilText,
                      disabled && styles.controlDisabled,
                    ]}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    Bỏ dầu
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* V01 — Dòng macro tận dụng toàn bộ bề ngang hàng thực phẩm (gồm khoảng dưới stepper), cho phép wrap không cắt chữ */}
        <Pressable
          style={styles.macroStrip}
          disabled={disabled}
          onPress={() => onToggleExpand(row.localId)}
          accessibilityRole="button"
          accessibilityLabel={`Đạm ${Math.round(row.nutrition.protein_g)} gam, Tinh bột ${Math.round(row.nutrition.carb_g)} gam, Chất béo ${Math.round(row.nutrition.fat_g)} gam`}
        >
          <Text
            style={[styles.macroLine, TABULAR_NUMS]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            Đạm {Math.round(row.nutrition.protein_g)}g
          </Text>
          <Text
            style={styles.macroSep}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            ·
          </Text>
          <Text
            style={[styles.macroLine, TABULAR_NUMS]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            TB {Math.round(row.nutrition.carb_g)}g
          </Text>
          <Text
            style={styles.macroSep}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            ·
          </Text>
          <Text
            style={[styles.macroLine, TABULAR_NUMS]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            Béo {Math.round(row.nutrition.fat_g)}g
          </Text>
        </Pressable>

        {/* Hàng cờ cảnh báo (chỉ hiển thị khi thực sự có cờ) */}
        {pantryHint || isAiEstimate || isLowConf ? (
          <View style={styles.flagRow}>
            {pantryHint ? <Text style={styles.pantryBadge}>{pantryHint}</Text> : null}
            {isAiEstimate ? (
              <View style={styles.aiPill}>
                <Text
                  style={styles.aiPillText}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  ✦ AI ước tính
                </Text>
              </View>
            ) : null}
            {isLowConf && !isAiEstimate ? (
              <View style={styles.lowConfPill}>
                <Text
                  style={styles.lowConfPillText}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  {isPotRow ? 'Chọn lại phần nồi' : 'Chọn lại món'}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Màn hẹp (< 375dp) hoặc font scaling cao (> 1.15): stepper xuống hàng riêng đủ vùng chạm */}
        {isCompactLayout ? (
          <View style={styles.compactActionsRow}>
            {renderQuickStepper()}
            {isOilRow && !expanded ? (
              <Pressable
                style={styles.removeOilPillCompact}
                disabled={disabled}
                hitSlop={6}
                onPress={() => onDelete(row.localId)}
                accessibilityRole="button"
                accessibilityLabel={`Bỏ ${row.display_name}`}
                accessibilityState={{ disabled }}
              >
                <Text
                  style={[
                    styles.removeOilText,
                    disabled && styles.controlDisabled,
                  ]}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  Bỏ dầu
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Ngăn chỉnh chi tiết (Progressive Disclosure) */}
      {expanded ? (
        <View style={styles.drawer}>
          {isPotRow ? (
            <View style={styles.potDrawer}>
              <Text
                style={styles.drawerSectionLabel}
                maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
              >
                Chọn nhanh phần Nồi
              </Text>
              <View style={styles.chipWrap}>
                {POT_QUICK_FRACTIONS.map((opt) => {
                  const selected =
                    row.portionFraction !== null &&
                    Math.abs(row.portionFraction - opt.value) < 0.01;
                  return (
                    <Pressable
                      key={opt.label}
                      style={[
                        styles.choiceChip,
                        selected && styles.choiceChipSelected,
                        disabled && styles.controlDisabled,
                      ]}
                      disabled={disabled}
                      onPress={() => onSetPotFraction(row.localId, opt.value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled }}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          selected && styles.choiceChipTextSelected,
                        ]}
                        maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                      >
                        {opt.label} nồi
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.drawerBottomRow}>
                {row.potTotalCookedGrams && row.potTotalCookedGrams > 0 ? (
                  <View style={styles.exactInputGroup}>
                    <Text
                      style={styles.exactLabel}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      Gram chín:
                    </Text>
                    <View
                      style={[
                        styles.gramInputWrap,
                        disabled && styles.controlDisabled,
                      ]}
                    >
                      <TextInput
                        style={[styles.gramInput, TABULAR_NUMS]}
                        value={row.gramsText}
                        onChangeText={(t) => onGramsChange(row.localId, t)}
                        onFocus={() => onInputFocus?.(row.localId)}
                        keyboardType="decimal-pad"
                        selectTextOnFocus
                        editable={!disabled}
                        accessibilityLabel={`Nhập số gram chín cho ${row.display_name}`}
                        maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                      />
                      <Text style={styles.gramUnit}>g</Text>
                    </View>
                  </View>
                ) : (
                  <Text
                    style={[styles.potPctLabel, TABULAR_NUMS]}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    Đang chọn {Math.round((row.portionFraction ?? 0) * 100)}% nồi
                  </Text>
                )}

                <Pressable
                  style={({ pressed }) => [
                    styles.deleteBtn,
                    pressed && !disabled && styles.deleteBtnPressed,
                    disabled && styles.controlDisabled,
                  ]}
                  disabled={disabled}
                  hitSlop={4}
                  onPress={() => onDelete(row.localId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${row.display_name}`}
                  accessibilityState={{ disabled }}
                >
                  <Text
                    style={styles.deleteBtnText}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    Xóa món
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.drawerBottomRow}>
                <View style={styles.exactInputGroup}>
                  <Text
                    style={styles.exactLabel}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    Khối lượng:
                  </Text>
                  <View
                    style={[
                      styles.gramInputWrap,
                      disabled && styles.controlDisabled,
                    ]}
                  >
                    <TextInput
                      style={[styles.gramInput, TABULAR_NUMS]}
                      value={row.gramsText}
                      onChangeText={(t) => onGramsChange(row.localId, t)}
                      onFocus={() => onInputFocus?.(row.localId)}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      editable={!disabled}
                      accessibilityLabel={`Nhập khối lượng gram cho ${row.display_name}`}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                    />
                    <Text style={styles.gramUnit}>g</Text>
                  </View>
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.deleteBtn,
                    pressed && !disabled && styles.deleteBtnPressed,
                    disabled && styles.controlDisabled,
                  ]}
                  disabled={disabled}
                  hitSlop={4}
                  onPress={() => onDelete(row.localId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${row.display_name}`}
                  accessibilityState={{ disabled }}
                >
                  <Text
                    style={styles.deleteBtnText}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    Xóa món
                  </Text>
                </Pressable>
              </View>

              {row.candidates.length > 1 || isAiEstimate ? (
                <View style={styles.candidatesBlock}>
                  <Text
                    style={styles.drawerSectionLabel}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    {row.candidates.length > 0
                      ? 'Chọn thực phẩm thay thế'
                      : 'Chưa có thực phẩm khớp trong bảng'}
                  </Text>
                  {row.candidates.length > 0 ? (
                    <View style={styles.chipWrap}>
                      {row.candidates.slice(0, 3).map((cand) => {
                        const selected = cand.food_id === row.selectedFoodId;
                        return (
                          <Pressable
                            key={cand.food_id}
                            style={[
                              styles.choiceChip,
                              selected && styles.choiceChipSelected,
                              disabled && styles.controlDisabled,
                            ]}
                            disabled={disabled}
                            onPress={() => onPickCandidate(row.localId, cand)}
                            accessibilityRole="button"
                            accessibilityLabel={`Chọn ${cand.name_vi}, ${Math.round(cand.per_100g.kcal)} kcal trên 100 gam${cand.in_pantry ? ', trong Tủ đồ' : ''}`}
                            accessibilityState={{ selected, disabled }}
                          >
                            <Text
                              style={[
                                styles.choiceChipText,
                                selected && styles.choiceChipTextSelected,
                                TABULAR_NUMS,
                              ]}
                              numberOfLines={1}
                              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                            >
                              {cand.name_vi} · {Math.round(cand.per_100g.kcal)}{cand.in_pantry ? ' · Trong Tủ đồ' : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          )}

          {/* Nguồn dữ liệu bằng tiếng Việt đời thường */}
          <Text
            style={styles.sourceText}
            numberOfLines={2}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            {sourceLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  pantryBadge: { color: COLORS.forest, fontWeight: '700', fontSize: 12 },
  rowRoot: {
    backgroundColor: COLORS.surface,
  },
  rowTopDivider: {
    borderTopWidth: BORDER_WIDTH.hairline,
    borderTopColor: COLORS.divider,
  },
  rowWarningTint: {
    backgroundColor: COLORS.warningSoft,
  },
  summaryWrap: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 5,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
  },
  infoPressable: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
  },
  infoPressed: {
    opacity: 0.78,
  },
  illusWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  itemName: {
    flexShrink: 1,
    color: COLORS.ink,
  },
  editIconWrap: {
    marginTop: 4,
    flexShrink: 0,
  },
  stateKcalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  kcalText: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 19,
    color: COLORS.ink,
    flexShrink: 0,
  },
  macroStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 5,
    rowGap: 2,
    paddingLeft: 58,
  },
  macroLine: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  macroSep: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkSubtle,
  },
  rightCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 5,
    flexShrink: 0,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  stepperPillCompact: {
    alignSelf: 'flex-start',
  },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnPressed: {
    backgroundColor: COLORS.sageSoft,
  },
  stepperValueBtn: {
    minWidth: 44,
    height: 34,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValuePressed: {
    opacity: 0.7,
  },
  stepperValueText: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
    color: COLORS.ink,
    textAlign: 'center',
  },
  compactActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
    paddingLeft: 58,
  },
  potBadge: {
    backgroundColor: COLORS.sageSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  potBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    color: COLORS.forest,
  },
  oilBadge: {
    backgroundColor: COLORS.warningSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  oilBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    color: COLORS.warningText,
  },
  statePill: {
    borderRadius: RADII.pill,
    borderWidth: BORDER_WIDTH.hairline,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statePillRaw: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sageBorder,
  },
  statePillCooked: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  statePillPressed: {
    opacity: 0.78,
  },
  statePillText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
  },
  statePillTextRaw: {
    color: COLORS.forest,
  },
  statePillTextCooked: {
    color: COLORS.inkSecondary,
  },
  removeOilBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  removeOilPillCompact: {
    minHeight: 36,
    paddingHorizontal: SPACE.md,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeOilText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: COLORS.danger,
  },
  flagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingLeft: 58,
  },
  aiPill: {
    backgroundColor: COLORS.warningSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.warningBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  aiPillText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    color: COLORS.warningText,
  },
  lowConfPill: {
    backgroundColor: COLORS.proteinSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.proteinTrack,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  lowConfPillText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    color: COLORS.protein,
  },
  drawer: {
    borderTopWidth: BORDER_WIDTH.hairline,
    borderTopColor: COLORS.divider,
    paddingHorizontal: 14,
    paddingVertical: SPACE.md,
    gap: SPACE.sm + 2,
    backgroundColor: COLORS.canvas,
  },
  potDrawer: {
    gap: SPACE.sm + 2,
  },
  drawerSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  drawerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
    flexWrap: 'wrap',
  },
  exactInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  exactLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  gramInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.chip,
    paddingHorizontal: 10,
    minWidth: 88,
    minHeight: TOUCH_TARGET.buttonSm,
  },
  gramInput: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    paddingVertical: 6,
    minWidth: 52,
    textAlign: 'right',
  },
  gramUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
    marginLeft: 4,
  },
  potPctLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  deleteBtn: {
    minHeight: TOUCH_TARGET.buttonSm,
    paddingHorizontal: SPACE.md,
    borderRadius: RADII.chip,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnPressed: {
    opacity: 0.8,
  },
  deleteBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
    color: COLORS.danger,
  },
  candidatesBlock: {
    gap: 6,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choiceChip: {
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  choiceChipSelected: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.forest,
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkSecondary,
  },
  choiceChipTextSelected: {
    color: COLORS.forest,
    fontWeight: '700',
  },
  sourceText: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  controlDisabled: {
    opacity: 0.48,
  },
});

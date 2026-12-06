import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NutritionMacros } from '../shared/schemas/parse';
import { buildConfirmationNutritionSummary } from '../lib/confirmationPresentation';
import {
  BORDER_WIDTH,
  COLORS,
  SPACE,
  TABULAR_NUMS,
} from '../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../theme/typography';
import { MacroProgressBar, SurfaceCard } from './ui';

interface ConfirmationNutritionSummaryProps {
  totals: NutritionMacros;
  /** Thu gọn còn 1 dòng khi bàn phím Android mở để nhường chỗ cho TextInput */
  compact?: boolean;
}

/**
 * Thẻ Tổng dinh dưỡng chuẩn V2 (Reference 01 & D16):
 * - Tổng kcal chính luôn lấy từ `totals.kcal` (không ghi đè bằng 4-4-9).
 * - Ba thanh MacroProgressBar hiển thị tỷ trọng năng lượng thật của bữa ăn / Nồi hiện tại,
 *   kèm nhãn "Tỷ trọng năng lượng" và tỷ lệ % (0 mục tiêu giả).
 */
export const ConfirmationNutritionSummary = React.memo(
  function ConfirmationNutritionSummary({
    totals,
    compact = false,
  }: ConfirmationNutritionSummaryProps) {
    const vm = useMemo(
      () => buildConfirmationNutritionSummary(totals),
      [totals],
    );

    if (compact) {
      return (
        <SurfaceCard variant="subtle" padding="sm" radius="control" style={styles.compactCard}>
          <Text
            style={[styles.compactText, TABULAR_NUMS]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            {vm.compactLine}
          </Text>
        </SurfaceCard>
      );
    }

    return (
      <SurfaceCard variant="subtle" padding="md" radius="card" style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.headingCol}>
            <Text
              style={[TYPOGRAPHY.sectionTitle, styles.headingTitle]}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
            >
              Tổng dinh dưỡng
            </Text>
            <Text
              style={styles.headingSub}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              Tỷ trọng năng lượng
            </Text>
          </View>

          <View
            style={styles.kcalCol}
            accessible
            accessibilityLabel={`Tổng năng lượng ${vm.totalKcalText} kilocalo`}
          >
            <Text
              style={[styles.kcalNumber, TABULAR_NUMS]}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {vm.totalKcalText}
            </Text>
            <Text
              style={styles.kcalUnit}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              kcal
            </Text>
          </View>
        </View>

        <View style={styles.macroRow}>
          {vm.macros.map((macro, index) => (
            <View
              key={macro.kind}
              style={[
                styles.macroCol,
                index > 0 && styles.macroColDivider,
              ]}
            >
              <MacroProgressBar
                kind={macro.kind}
                label={macro.label}
                valueText={macro.gramsText}
                current={macro.energyKcal}
                target={vm.macroEnergyTotal}
                showDot
                height={5}
              />
              <Text
                style={[styles.sharePctText, TABULAR_NUMS]}
                numberOfLines={1}
                maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                accessibilityLabel={macro.accessibilityLabel}
              >
                {macro.sharePct}%
              </Text>
            </View>
          ))}
        </View>
      </SurfaceCard>
    );
  },
);

const styles = StyleSheet.create({
  compactCard: {
    paddingVertical: SPACE.sm,
    paddingHorizontal: SPACE.md,
  },
  compactText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.ink,
    textAlign: 'center',
  },
  card: {
    gap: SPACE.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  headingCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headingTitle: {
    color: COLORS.ink,
  },
  headingSub: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 15,
    color: COLORS.inkMuted,
  },
  kcalCol: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    flexShrink: 0,
  },
  kcalNumber: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.4,
    color: COLORS.forest,
  },
  kcalUnit: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  macroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  macroCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  macroColDivider: {
    borderLeftWidth: BORDER_WIDTH.hairline,
    borderLeftColor: COLORS.divider,
    paddingLeft: SPACE.sm + 2,
    marginLeft: SPACE.sm + 2,
  },
  sharePctText: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    color: COLORS.inkMuted,
  },
});

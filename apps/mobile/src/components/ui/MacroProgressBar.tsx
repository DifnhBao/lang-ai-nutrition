import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { COLORS, RADII, SPACE, TABULAR_NUMS } from '../../theme/tokens';
import { FONT_SCALE_CAPS } from '../../theme/typography';

export type MacroKind = 'protein' | 'carb' | 'fat' | 'kcal' | 'pot';

const MACRO_PALETTE: Record<
  MacroKind,
  { fill: string; track: string; dot: string; labelColor: string }
> = {
  protein: {
    fill: COLORS.protein,
    track: COLORS.proteinTrack,
    dot: COLORS.protein,
    labelColor: COLORS.inkMuted,
  },
  carb: {
    fill: COLORS.carb,
    track: COLORS.carbTrack,
    dot: COLORS.carb,
    labelColor: COLORS.inkMuted,
  },
  fat: {
    fill: COLORS.fat,
    track: COLORS.fatTrack,
    dot: COLORS.fat,
    labelColor: COLORS.inkMuted,
  },
  kcal: {
    fill: COLORS.limeDeep,
    track: COLORS.sage,
    dot: COLORS.forest,
    labelColor: COLORS.inkMuted,
  },
  pot: {
    fill: COLORS.limeDeep,
    track: COLORS.surfaceSubtle,
    dot: COLORS.forest,
    labelColor: COLORS.inkMuted,
  },
};

export interface MacroProgressBarProps {
  /** Giá trị hiện tại (số thực) */
  current: number;
  /** Mục tiêu (nếu <= 0 thì fill = 0%, không chia cho 0) */
  target: number;
  kind?: MacroKind;
  /** Cho phép hiển thị tên + chỉ số + chấm màu giống Reference 01 / 03 */
  label?: string;
  /** Chuỗi giá trị hiển thị sẵn (vd "112 g" hoặc "112/140g") — tách biệt với phần clamp bar */
  valueText?: string;
  /** Hiện chấm màu macro trước label (giống thẻ Tổng dinh dưỡng Ref 01 & Profile Ref 03) */
  showDot?: boolean;
  /** Chiều cao thanh progress (mặc định 6px) */
  height?: number;
  /** Ghi đè màu fill khi cần (vd cảnh báo sắp hết Nồi hoặc vượt kcal) */
  fillColorOverride?: string;
  style?: StyleProp<ViewStyle>;
}

export function clampProgressPct(current: number, target: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(target) || target <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (current / target) * 100));
}

/**
 * Thanh tiến độ Macro / Năng lượng / Nồi chuẩn V2:
 * - Giữ nguyên ngữ nghĩa màu Protein (#2563EB), Carb (#D97706), Fat (#E11D48)
 * - Clamp hình học 0..100% độc lập với con số hiển thị thực tế
 */
export function MacroProgressBar({
  current,
  target,
  kind = 'kcal',
  label,
  valueText,
  showDot = false,
  height = 6,
  fillColorOverride,
  style,
}: MacroProgressBarProps) {
  const palette = MACRO_PALETTE[kind];
  const pct = clampProgressPct(current, target);
  const fillColor = fillColorOverride ?? palette.fill;
  const hasHeader = Boolean(label || valueText);
  const safeTarget = Number.isFinite(target) && target > 0 ? Math.round(target) : 0;
  const safeCurrent = Number.isFinite(current) && current > 0 ? Math.round(current) : 0;

  return (
    <View
      style={[styles.wrap, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        label
          ? `${label}: ${valueText ?? `${safeCurrent} trên ${safeTarget}`}`
          : undefined
      }
      accessibilityValue={{
        min: 0,
        max: safeTarget || 100,
        now: safeTarget > 0 ? Math.min(safeCurrent, safeTarget) : 0,
      }}
    >
      {hasHeader ? (
        <View style={styles.textBlock}>
          {label ? (
            <View style={styles.labelRow}>
              {showDot ? (
                <View style={[styles.dot, { backgroundColor: palette.dot }]} />
              ) : null}
              <Text
                style={[styles.label, { color: palette.labelColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
              >
                {label}
              </Text>
            </View>
          ) : null}

          {valueText ? (
            <Text
              style={[styles.value, TABULAR_NUMS]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {valueText}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.track,
          {
            height,
            backgroundColor: palette.track,
          },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${pct}%`,
              backgroundColor: fillColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 5,
  },
  textBlock: {
    gap: 2,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: RADII.pill,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    flexShrink: 1,
  },
  value: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 19,
    color: COLORS.ink,
  },
  track: {
    width: '100%',
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
});

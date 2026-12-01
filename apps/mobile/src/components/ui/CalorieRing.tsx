import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { COLORS, formatViNumber, TABULAR_NUMS } from '../../theme/tokens';
import { FONT_SCALE_CAPS } from '../../theme/typography';
import {
  buildRingArcNodes,
  computeCalorieRingState,
  type CalorieRingState,
} from './calorieRingMath';

export interface CalorieRingProps {
  /** Tổng kcal đã ăn (số thực) */
  consumed: number | null | undefined;
  /** Mục tiêu kcal mỗi ngày (số thực; <= 0 hoặc null -> trạng thái chưa đặt mục tiêu) */
  target: number | null | undefined;
  /** Kích thước đường kính vòng tròn (dp, tự chuẩn hóa về số chẵn) */
  size?: number;
  /** Độ dày nét vẽ (dp, tự chuẩn hóa về số chẵn) */
  strokeWidth?: number;
  /** Chế độ hiển thị tâm vòng: 'remaining' (mặc định Ref 01) hoặc 'eaten' */
  displayMode?: 'remaining' | 'eaten';
  /** Ngưỡng vượt nhẹ trước khi đổi tông cam đất (mặc định 80 kcal giống DaySummary) */
  overThresholdKcal?: number;
  /** Tùy chọn nhấn để chuyển chế độ xem */
  onPress?: () => void;
  /** Cho phép tùy biến nội dung tâm vòng tròn nếu cần */
  renderCenter?: (state: CalorieRingState) => React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

// Chuyển sắc theo Reference 01 cho trạng thái đang tiến tới mục tiêu (0% < pct < 100%)
const PROGRESS_GRADIENT_STOPS = ['#BCE07E', '#579655', COLORS.forest] as const;

/**
 * Vòng tròn tiến độ năng lượng thuần React Native (0 native dependency, không cần react-native-svg):
 * - 'progress' (0% < pct < 100%): cung chuyển sắc Fresh Lime -> Forest Green bằng capsule tiếp tuyến
 *   đặt qua GPU subpixel transform -> giảm gợn mép mà không tăng số lượng View.
 * - 'complete' (đạt mục tiêu): vòng Forest Green liền mạch 1 View, không có vết nối sáng/tối ở 12 giờ.
 * - 'over' (vượt mục tiêu > +80 kcal): vòng cam đất liền mạch 1 View + nhãn "Vượt mục tiêu".
 * - Tách biệt hoàn toàn clamp hiển thị [0, 1] khỏi số liệu thực tế.
 */
export const CalorieRing = React.memo(function CalorieRing({
  consumed,
  target,
  size = 136,
  strokeWidth = 12,
  displayMode = 'remaining',
  overThresholdKcal = 80,
  onPress,
  renderCenter,
  style,
}: CalorieRingProps) {
  const normalizedSize = Math.max(88, Math.round(size / 2) * 2);
  const normalizedStroke = Math.max(6, Math.round(strokeWidth / 2) * 2);

  const ringState = useMemo(
    () => computeCalorieRingState(consumed, target, overThresholdKcal),
    [consumed, target, overThresholdKcal],
  );

  const arcNodes = useMemo(
    () =>
      buildRingArcNodes({
        size: normalizedSize,
        strokeWidth: normalizedStroke,
        clampedRatio: ringState.clampedRatio,
        status: ringState.status,
        gradientStops: PROGRESS_GRADIENT_STOPS,
      }),
    [normalizedSize, normalizedStroke, ringState.clampedRatio, ringState.status],
  );

  const isCompact = normalizedSize < 124;

  // Khi đạt mục tiêu hoặc vượt mục tiêu -> vẽ liền mạch trực tiếp trên vòng chính (1 View, 0 vết nối 12h)
  const baseRingBorderColor =
    ringState.status === 'complete'
      ? COLORS.forest
      : ringState.status === 'over'
        ? COLORS.overTarget
        : COLORS.sage;

  const centerReadout = useMemo(() => {
    if (ringState.status === 'unset') {
      return {
        top: 'Mục tiêu',
        value: '—',
        unit: 'chưa đặt',
        valueColor: COLORS.inkMuted,
      };
    }

    if (displayMode === 'eaten') {
      return {
        top: 'Đã nạp',
        value: formatViNumber(ringState.consumed),
        unit: 'kcal',
        valueColor: COLORS.ink,
      };
    }

    if (ringState.status === 'over') {
      return {
        top: 'Vượt mục tiêu',
        value: `+${formatViNumber(ringState.overBy)}`,
        unit: 'kcal',
        valueColor: COLORS.overTarget,
      };
    }

    if (ringState.status === 'complete') {
      return {
        top: 'Hôm nay',
        value: '✓ Đủ',
        unit: 'mục tiêu',
        valueColor: COLORS.forest,
      };
    }

    return {
      top: 'Còn lại',
      value: formatViNumber(ringState.remaining),
      unit: 'kcal',
      valueColor: COLORS.ink,
    };
  }, [ringState, displayMode]);

  const accessibilityLabel =
    ringState.status === 'unset'
      ? 'Chưa thiết lập mục tiêu kcal'
      : ringState.status === 'over'
        ? `Đã nạp ${ringState.consumed} trên ${ringState.target} kcal, vượt mục tiêu ${ringState.overBy} kcal`
        : `Đã nạp ${ringState.consumed} trên ${ringState.target} kcal, đạt ${ringState.pct} phần trăm`;

  const innerContent = (
    <View
      style={[
        styles.ringContainer,
        {
          width: normalizedSize,
          height: normalizedSize,
        },
        style,
      ]}
      accessible
      accessibilityRole={onPress ? 'button' : 'progressbar'}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{
        min: 0,
        max: ringState.target || 100,
        now: Math.min(ringState.consumed, ringState.target || 100),
      }}
    >
      {/* Vòng tròn nền Soft Sage (hoặc vòng liền mạch Forest Green / Cam đất khi đạt / vượt mục tiêu) */}
      <View
        style={[
          styles.trackRing,
          {
            width: normalizedSize,
            height: normalizedSize,
            borderRadius: normalizedSize / 2,
            borderWidth: normalizedStroke,
            borderColor: baseRingBorderColor,
          },
        ]}
      />

      {/* Cung tiến độ chuyển sắc (chỉ render khi 0% < pct < 100%) */}
      {arcNodes.map((node) => (
        <View
          key={node.key}
          pointerEvents="none"
          style={[
            styles.arcNode,
            {
              width: node.width,
              height: node.height,
              borderRadius: node.height / 2,
              backgroundColor: node.color,
              transform: [
                { translateX: node.cx - node.width / 2 },
                { translateY: node.cy - node.height / 2 },
                ...(node.angleDeg !== 0 ? [{ rotate: `${node.angleDeg}deg` }] : []),
              ],
            },
          ]}
        />
      ))}

      {/* Nội dung chính giữa vòng */}
      <View
        style={[
          styles.centerWrap,
          {
            paddingHorizontal: normalizedStroke + 6,
          },
        ]}
        pointerEvents="none"
      >
        {renderCenter ? (
          renderCenter(ringState)
        ) : (
          <>
            <Text
              style={[styles.topLabel, isCompact && styles.topLabelCompact]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {centerReadout.top}
            </Text>
            <Text
              style={[
                styles.valueText,
                isCompact && styles.valueTextCompact,
                TABULAR_NUMS,
                { color: centerReadout.valueColor },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {centerReadout.value}
            </Text>
            <Text
              style={[styles.unitLabel, isCompact && styles.unitLabelCompact]}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {centerReadout.unit}
            </Text>
          </>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        {innerContent}
      </Pressable>
    );
  }

  return innerContent;
});

const styles = StyleSheet.create({
  ringContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackRing: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  arcNode: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  centerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  topLabel: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  topLabelCompact: {
    fontSize: 10.5,
    lineHeight: 14,
  },
  valueText: {
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 35,
    letterSpacing: -0.8,
    color: COLORS.ink,
    textAlign: 'center',
  },
  valueTextCompact: {
    fontSize: 23,
    lineHeight: 27,
  },
  unitLabel: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  unitLabelCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
});

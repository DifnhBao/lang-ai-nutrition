import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { BORDER_WIDTH, COLORS, RADII, SHADOWS, SPACE } from '../../theme/tokens';

export type SurfaceCardVariant = 'default' | 'elevated' | 'subtle' | 'warm' | 'warning';
export type SurfaceCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface SurfaceCardProps {
  children: React.ReactNode;
  variant?: SurfaceCardVariant;
  padding?: SurfaceCardPadding;
  radius?: 'card' | 'hero' | 'control';
  onPress?: (e: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const PADDING_MAP: Record<SurfaceCardPadding, number> = {
  none: 0,
  sm: SPACE.md,
  md: 14,
  lg: SPACE.lg,
};

/**
 * Thẻ nền chuẩn V2 — Warm Ivory × Organic Surface.
 * Hỗ trợ dạng tĩnh hoặc nhấn được, dùng chung cho nhật ký bữa ăn, thẻ Nồi, tổng dinh dưỡng, hồ sơ.
 */
export function SurfaceCard({
  children,
  variant = 'default',
  padding = 'md',
  radius = 'card',
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
}: SurfaceCardProps) {
  const baseStyle: StyleProp<ViewStyle> = [
    styles.base,
    variant === 'default' && styles.variantDefault,
    variant === 'elevated' && styles.variantElevated,
    variant === 'subtle' && styles.variantSubtle,
    variant === 'warm' && styles.variantWarm,
    variant === 'warning' && styles.variantWarning,
    {
      borderRadius: RADII[radius],
      padding: PADDING_MAP[padding],
    },
    disabled && styles.disabled,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [baseStyle, pressed && !disabled && styles.pressed]}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={baseStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderWidth: BORDER_WIDTH.hairline,
  },
  variantDefault: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  variantElevated: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    ...SHADOWS.elevated,
  },
  variantSubtle: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: 'transparent',
  },
  variantWarm: {
    backgroundColor: COLORS.sandSoft,
    borderColor: COLORS.border,
  },
  variantWarning: {
    backgroundColor: COLORS.warningSoft,
    borderColor: COLORS.warningBorder,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
});

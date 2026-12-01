import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { BORDER_WIDTH, COLORS, RADII, SHADOWS, SPACE, TOUCH_TARGET } from '../../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../../theme/typography';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'lg' | 'md' | 'sm';

export interface PrimaryButtonProps {
  label: string;
  onPress: (e: GestureResponderEvent) => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
  disabled?: boolean;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * Nút hành động chuẩn V2 — vùng chạm đạt chuẩn >= 44dp (qua minHeight hoặc hitSlop).
 * Hỗ trợ đủ trạng thái: primary (Forest Green), secondary (Soft Subtle), ghost, danger, loading, disabled.
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  pill = false,
  fullWidth = true,
  loading = false,
  disabled = false,
  leftAdornment,
  rightAdornment,
  accessibilityLabel,
  style,
  textStyle,
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;
  const useDisabledSurface = disabled && !loading;

  const spinnerColor =
    variant === 'primary'
      ? useDisabledSurface
        ? COLORS.forest
        : COLORS.inkOnForest
      : variant === 'danger'
        ? COLORS.danger
        : COLORS.forest;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.base,
        size === 'lg' && styles.sizeLg,
        size === 'md' && styles.sizeMd,
        size === 'sm' && styles.sizeSm,
        pill && styles.pill,
        fullWidth && styles.fullWidth,
        variant === 'primary' && styles.variantPrimary,
        variant === 'secondary' && styles.variantSecondary,
        variant === 'ghost' && styles.variantGhost,
        variant === 'danger' && styles.variantDanger,
        loading && variant === 'primary' && styles.primaryLoading,
        useDisabledSurface && variant === 'primary' && styles.primaryDisabled,
        useDisabledSurface && variant !== 'primary' && styles.otherDisabled,
        pressed && !isDisabled && styles.pressed,
        pressed && !isDisabled && variant === 'primary' && styles.primaryPressed,
        style,
      ]}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={size === 'sm' ? 6 : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <View style={styles.innerRow}>
          {leftAdornment}
          <Text
            style={[
              size === 'lg'
                ? TYPOGRAPHY.buttonLg
                : size === 'md'
                  ? TYPOGRAPHY.buttonMd
                  : TYPOGRAPHY.buttonSm,
              variant === 'primary' && styles.textPrimary,
              variant === 'secondary' && styles.textSecondary,
              variant === 'ghost' && styles.textGhost,
              variant === 'danger' && styles.textDanger,
              useDisabledSurface && styles.textDisabled,
              textStyle,
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
          >
            {label}
          </Text>
          {rightAdornment}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.lg,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: 'transparent',
  },
  fullWidth: {
    width: '100%',
  },
  sizeLg: {
    minHeight: TOUCH_TARGET.buttonLg,
    borderRadius: RADII.card,
    paddingVertical: 13,
  },
  sizeMd: {
    minHeight: TOUCH_TARGET.buttonMd,
    borderRadius: RADII.control,
    paddingVertical: 11,
  },
  sizeSm: {
    minHeight: TOUCH_TARGET.buttonSm,
    borderRadius: RADII.chip,
    paddingHorizontal: SPACE.md,
    paddingVertical: 8,
  },
  pill: {
    borderRadius: RADII.pill,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  variantPrimary: {
    backgroundColor: COLORS.forest,
    ...SHADOWS.cta,
  },
  primaryPressed: {
    backgroundColor: COLORS.forestPressed,
  },
  primaryLoading: {
    backgroundColor: COLORS.forestMid,
    shadowOpacity: 0.08,
    elevation: 1,
  },
  variantSecondary: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  variantGhost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  variantDanger: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.dangerBorder,
  },
  primaryDisabled: {
    backgroundColor: COLORS.disabledBg,
    shadowOpacity: 0,
    elevation: 0,
  },
  otherDisabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  textPrimary: {
    color: COLORS.inkOnForest,
  },
  textSecondary: {
    color: COLORS.ink,
  },
  textGhost: {
    color: COLORS.forest,
  },
  textDanger: {
    color: COLORS.danger,
  },
  textDisabled: {
    color: COLORS.disabledInk,
  },
});

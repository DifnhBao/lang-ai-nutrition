import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { BORDER_WIDTH, COLORS, RADII, SPACE, TOUCH_TARGET } from '../../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../../theme/typography';
import { PrimaryButton } from './PrimaryButton';
import { SurfaceCard } from './SurfaceCard';

export type StatusBannerVariant = 'success' | 'info' | 'warning' | 'error';

export interface StatusBannerProps {
  variant?: StatusBannerVariant;
  title?: string;
  message: string;
  actionLabel?: string;
  onActionPress?: () => void;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_STYLES: Record<
  StatusBannerVariant,
  {
    bg: string;
    border: string;
    title: string;
    text: string;
    badgeBg: string;
    badgeText: string;
    symbol: string;
  }
> = {
  success: {
    bg: COLORS.sageSoft,
    border: COLORS.sageBorder,
    title: COLORS.forest,
    text: COLORS.forest,
    badgeBg: COLORS.sage,
    badgeText: COLORS.forest,
    symbol: '✓',
  },
  info: {
    bg: COLORS.proteinSoft,
    border: COLORS.proteinTrack,
    title: COLORS.protein,
    text: COLORS.ink,
    badgeBg: COLORS.proteinTrack,
    badgeText: COLORS.protein,
    symbol: 'i',
  },
  warning: {
    bg: COLORS.warningSoft,
    border: COLORS.warningBorder,
    title: COLORS.warningText,
    text: COLORS.warningText,
    badgeBg: COLORS.warningBorder,
    badgeText: COLORS.warningText,
    symbol: '!',
  },
  error: {
    bg: COLORS.dangerSoft,
    border: COLORS.dangerBorder,
    title: COLORS.danger,
    text: COLORS.danger,
    badgeBg: COLORS.dangerBorder,
    badgeText: COLORS.danger,
    symbol: '!',
  },
};

/**
 * Thông báo trạng thái tonal chuẩn V2 (toast, lỗi, cảnh báo AI ước tính, thông tin).
 */
export function StatusBanner({
  variant = 'info',
  title,
  message,
  actionLabel,
  onActionPress,
  onDismiss,
  style,
}: StatusBannerProps) {
  const palette = VARIANT_STYLES[variant];

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
      accessibilityRole="alert"
    >
      <View
        style={[styles.symbolBadge, { backgroundColor: palette.badgeBg }]}
        pointerEvents="none"
      >
        <Text
          style={[styles.symbolText, { color: palette.badgeText }]}
          allowFontScaling={false}
        >
          {variant === 'error' ? '×' : palette.symbol}
        </Text>
      </View>

      <View style={styles.content}>
        {title ? (
          <Text
            style={[styles.title, { color: palette.title }]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
          >
            {title}
          </Text>
        ) : null}
        <Text
          style={[styles.message, { color: palette.text }]}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
        >
          {message}
        </Text>
      </View>

      {actionLabel && onActionPress ? (
        <Pressable
          style={styles.actionBtn}
          onPress={onActionPress}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text
            style={[styles.actionText, { color: palette.title }]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : onDismiss ? (
        <Pressable
          style={styles.dismissBtn}
          onPress={onDismiss}
          hitSlop={8}
          accessibilityLabel="Đóng thông báo"
          accessibilityRole="button"
        >
          <Text style={[styles.dismissText, { color: palette.title }]}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export interface EmptyStateCardProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  illustration?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Thẻ trạng thái rỗng gọn, nhất quán toàn app */
export function EmptyStateCard({
  title,
  description,
  actionLabel,
  onActionPress,
  illustration,
  style,
}: EmptyStateCardProps) {
  return (
    <SurfaceCard variant="default" padding="lg" style={[styles.emptyCard, style]}>
      {illustration}
      <Text
        style={[TYPOGRAPHY.sectionTitle, styles.emptyTitle]}
        maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
      >
        {title}
      </Text>
      {description ? (
        <Text
          style={[TYPOGRAPHY.body, styles.emptyDesc]}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
        >
          {description}
        </Text>
      ) : null}
      {actionLabel && onActionPress ? (
        <PrimaryButton
          label={actionLabel}
          onPress={onActionPress}
          variant="secondary"
          size="md"
          fullWidth={false}
          style={styles.emptyAction}
        />
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: BORDER_WIDTH.hairline,
    borderRadius: RADII.control,
    paddingHorizontal: SPACE.md,
    paddingVertical: 10,
    gap: 10,
  },
  symbolBadge: {
    width: 20,
    height: 20,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolText: {
    fontSize: 12,
    fontWeight: '900',
    lineHeight: 14,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  message: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  actionBtn: {
    minHeight: TOUCH_TARGET.min - 12,
    justifyContent: 'center',
    paddingLeft: SPACE.xs,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '800',
  },
  dismissBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: SPACE.xl,
  },
  emptyTitle: {
    textAlign: 'center',
  },
  emptyDesc: {
    textAlign: 'center',
    color: COLORS.inkMuted,
  },
  emptyAction: {
    marginTop: SPACE.xs,
    paddingHorizontal: SPACE.xl,
  },
});

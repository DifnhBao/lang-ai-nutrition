import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { BRAND_WORDMARK_ASSETS, type BrandWordmarkVariant } from '../../assets';

/** Tỷ lệ gốc 300×96px */
const WORDMARK_ASPECT_RATIO = 300 / 96;

export interface BrandWordmarkProps {
  /** 'leaf' (Biến thể B — có mầm lá) | 'plain' (Biến thể A — thuần typography) */
  variant?: BrandWordmarkVariant;
  /** Chiều cao hiển thị theo dp (khuyến nghị 24 | 28 | 36) */
  height?: number;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

export const BrandWordmark = React.memo(function BrandWordmark({
  variant = 'leaf',
  height = 28,
  style,
  accessibilityLabel = 'LẠNG',
}: BrandWordmarkProps) {
  return (
    <Image
      source={BRAND_WORDMARK_ASSETS[variant]}
      resizeMode="contain"
      fadeDuration={0}
      style={[{ width: Math.round(height * WORDMARK_ASPECT_RATIO), height }, style]}
      accessible
      accessibilityRole="header"
      accessibilityLabel={accessibilityLabel}
    />
  );
});

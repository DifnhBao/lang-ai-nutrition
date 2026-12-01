import React, { useMemo } from 'react';
import {
  Image,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import {
  ILLUSTRATION_ASSETS,
  resolveFoodIllustration,
  resolvePotIllustration,
  type AvailableIllustrationId,
  type FoodLikeKind,
  type FoodLikeSource,
  type FoodLikeState,
  type IllustrationCategory,
} from '../../assets';

export interface FoodIllustrationProps {
  /** Chọn trực tiếp assetId nếu đã biết chính xác */
  assetId?: AvailableIllustrationId;
  /** Tên món ăn / nguyên liệu / nồi (tiếng Việt, có dấu hoặc không dấu) */
  name?: string | null;
  /** source_ref trong bảng foods (ví dụ: FDC-171077, VN-C01C) */
  sourceRef?: string | null;
  kind?: FoodLikeKind | null;
  state?: FoodLikeState | null;
  source?: FoodLikeSource | null;
  category?: IllustrationCategory | null;
  /** Bật khi hiển thị cho PotCard (ưu tiên resolver món Nồi) */
  isPot?: boolean;
  /** Kích thước hiển thị theo dp (mặc định 48dp) */
  size?: number;
  resizeMode?: ImageResizeMode;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

export const FoodIllustration = React.memo(function FoodIllustration({
  assetId,
  name,
  sourceRef,
  kind,
  state,
  source,
  category,
  isPot = false,
  size = 48,
  resizeMode = 'contain',
  style,
  accessibilityLabel,
}: FoodIllustrationProps) {
  const resolvedId = useMemo<AvailableIllustrationId>(() => {
    if (assetId) return assetId;
    if (isPot) return resolvePotIllustration(name).assetId;
    return resolveFoodIllustration({
      name,
      sourceRef,
      kind,
      state,
      source,
      category,
    }).assetId;
  }, [assetId, isPot, name, sourceRef, kind, state, source, category]);

  const label = accessibilityLabel ?? (name ? `Minh họa ${name}` : undefined);

  return (
    <Image
      source={ILLUSTRATION_ASSETS[resolvedId]}
      resizeMode={resizeMode}
      fadeDuration={0}
      style={[{ width: size, height: size }, style]}
      accessible={Boolean(label)}
      accessibilityLabel={label}
    />
  );
});

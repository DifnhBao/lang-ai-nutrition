import React from 'react';
import {
  Image,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { EDITORIAL_ASSETS, type EditorialAssetId } from '../../assets';

const NATURAL_ASPECT_RATIO: Readonly<Record<EditorialAssetId, number>> = {
  hero_rice_terrace: 600 / 320,
  voice_village_footer: 800 / 280,
  botanical_sprig: 1,
  avatar_nature: 1,
  brand_leaf: 1,
};

export interface EditorialIllustrationProps {
  id: EditorialAssetId;
  width?: number;
  height?: number;
  /** Bo tròn hoàn toàn (dùng cho avatar_nature trên Home/Profile) */
  circular?: boolean;
  resizeMode?: ImageResizeMode;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/**
 * Hiển thị minh họa phong cảnh, cành lá trang trí và avatar thiên nhiên.
 * Mặc định mang tính trang trí (accessible=false khi không truyền accessibilityLabel).
 */
export const EditorialIllustration = React.memo(function EditorialIllustration({
  id,
  width,
  height,
  circular = false,
  resizeMode,
  style,
  accessibilityLabel,
}: EditorialIllustrationProps) {
  const ratio = NATURAL_ASPECT_RATIO[id];
  const resolvedWidth =
    width ?? (height !== undefined ? Math.round(height * ratio) : undefined);
  const resolvedHeight =
    height ?? (width !== undefined ? Math.round(width / ratio) : undefined);

  const defaultResize: ImageResizeMode =
    circular || id === 'avatar_nature' ? 'cover' : 'contain';

  const circleRadius =
    circular && resolvedWidth !== undefined ? Math.round(resolvedWidth / 2) : undefined;

  return (
    <Image
      source={EDITORIAL_ASSETS[id]}
      resizeMode={resizeMode ?? defaultResize}
      fadeDuration={0}
      style={[
        resolvedWidth !== undefined ? { width: resolvedWidth } : undefined,
        resolvedHeight !== undefined ? { height: resolvedHeight } : undefined,
        resolvedWidth === undefined && resolvedHeight === undefined
          ? { width: '100%', aspectRatio: ratio }
          : undefined,
        circleRadius !== undefined ? { borderRadius: circleRadius } : undefined,
        style,
      ]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    />
  );
});

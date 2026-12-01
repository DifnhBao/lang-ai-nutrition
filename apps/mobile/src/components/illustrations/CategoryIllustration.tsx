import React from 'react';
import {
  Image,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import {
  ILLUSTRATION_ASSETS,
  resolveCategoryIllustration,
  type IllustrationCategory,
} from '../../assets';

export interface CategoryIllustrationProps {
  category: IllustrationCategory;
  size?: number;
  resizeMode?: ImageResizeMode;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

export const CategoryIllustration = React.memo(function CategoryIllustration({
  category,
  size = 44,
  resizeMode = 'contain',
  style,
  accessibilityLabel,
}: CategoryIllustrationProps) {
  const assetId = resolveCategoryIllustration(category);
  return (
    <Image
      source={ILLUSTRATION_ASSETS[assetId]}
      resizeMode={resizeMode}
      fadeDuration={0}
      style={[{ width: size, height: size }, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    />
  );
});

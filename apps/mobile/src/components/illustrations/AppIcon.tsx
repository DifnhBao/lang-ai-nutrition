import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { APP_ICON_ASSETS, type AppIconName } from '../../assets';
import { COLORS } from '../../theme/tokens';

const ACTIVE_TAB_VARIANT: Partial<Record<AppIconName, AppIconName>> = {
  'tab-home': 'tab-home-fill',
  'tab-pot': 'tab-pot-fill',
  'tab-user': 'tab-user-fill',
};

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  /** Khi active=true trên icon tab, tự động chuyển sang biến thể fill */
  active?: boolean;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

export const AppIcon = React.memo(function AppIcon({
  name,
  size = 20,
  color = COLORS.ink,
  active = false,
  style,
  accessibilityLabel,
}: AppIconProps) {
  const resolvedName = active && ACTIVE_TAB_VARIANT[name] ? ACTIVE_TAB_VARIANT[name]! : name;

  return (
    <Image
      source={APP_ICON_ASSETS[resolvedName]}
      resizeMode="contain"
      fadeDuration={0}
      style={[{ width: size, height: size, tintColor: color }, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    />
  );
});

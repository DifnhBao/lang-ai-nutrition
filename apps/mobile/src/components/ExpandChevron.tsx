import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';
import { AppIcon } from './illustrations';

interface ExpandChevronProps {
  expanded: boolean;
}

/**
 * Nút mũi tên mở rộng/thu gọn chuẩn V2 dùng AppIcon 'chevron-down' xoay 180° khi mở.
 * Tương thích hoàn toàn với DaySummary, PotCard và PotsScreen (kích thước cố định 28×28dp).
 */
export function ExpandChevron({ expanded }: ExpandChevronProps) {
  return (
    <View style={[styles.circle, expanded && styles.circleExpanded]}>
      <AppIcon
        name="chevron-down"
        size={14}
        color={expanded ? COLORS.forest : COLORS.inkMuted}
        style={expanded ? styles.iconRotated : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 28,
    height: 28,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleExpanded: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sageBorder,
  },
  iconRotated: {
    transform: [{ rotate: '180deg' }],
  },
});

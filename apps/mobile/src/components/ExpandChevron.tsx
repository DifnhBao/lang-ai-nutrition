import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

interface ExpandChevronProps {
  expanded: boolean;
}

/**
 * Nút mũi tên mở rộng/thu gọn vẽ bằng View thuần (không phụ thuộc font ký tự Unicode),
 * độ tương phản rõ ràng trên nền sáng Warm Clean Organic.
 */
export function ExpandChevron({ expanded }: ExpandChevronProps) {
  return (
    <View style={[styles.circle, expanded && styles.circleExpanded]}>
      <View
        style={[
          styles.arrow,
          expanded ? styles.arrowUp : styles.arrowDown,
          expanded && styles.arrowExpanded,
        ]}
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
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brandBorder,
  },
  arrow: {
    width: 8,
    height: 8,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.2,
    borderColor: COLORS.inkSecondary,
  },
  arrowDown: {
    transform: [{ rotate: '45deg' }],
    marginTop: -3,
  },
  arrowUp: {
    transform: [{ rotate: '-135deg' }],
    marginTop: 3,
  },
  arrowExpanded: {
    borderColor: COLORS.brandDark,
  },
});

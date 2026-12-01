import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { COLORS, RADII, SHADOWS, SPACE, TOUCH_TARGET } from '../../theme/tokens';
import { FONT_SCALE_CAPS } from '../../theme/typography';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Bộ chọn phân đoạn dạng pill (dùng cho Nồi của tôi: "Đang có (3) | Đã hết",
 * PotPortionPicker: "Theo gram chín | Theo tỷ lệ", LabelConfirmCard: "Trên 100g | Trên 1 khẩu phần").
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  style,
}: SegmentedControlProps<T>) {
  return (
    <View style={[styles.track, disabled && styles.disabledTrack, style]} accessibilityRole="tablist">
      {options.map((opt) => {
        const active = opt.value === value;
        const text =
          opt.count !== undefined ? `${opt.label} (${opt.count})` : opt.label;
        return (
          <Pressable
            key={opt.value}
            style={({ pressed }) => [
              styles.item,
              active && styles.itemActive,
              pressed && !active && !disabled && styles.itemPressed,
            ]}
            disabled={disabled}
            onPress={() => {
              if (!active) onChange(opt.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled }}
          >
            <Text
              style={[styles.label, active && styles.labelActive]}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
            >
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    padding: SPACE.xs,
    gap: SPACE.xs,
  },
  disabledTrack: {
    opacity: 0.55,
  },
  item: {
    flex: 1,
    minHeight: TOUCH_TARGET.min - 4,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.md,
  },
  itemActive: {
    backgroundColor: COLORS.forest,
    ...SHADOWS.card,
  },
  itemPressed: {
    opacity: 0.78,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  labelActive: {
    color: COLORS.inkOnForest,
    fontWeight: '800',
  },
});

import React from 'react';
import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { COLORS, RADII, TOUCH_TARGET } from '../theme/tokens';
import { AppIcon } from './illustrations';

export interface VoiceRecordingUiState {
  isRecording: boolean;
  elapsedMs: number;
}

interface VoiceHoldButtonProps {
  disabled: boolean;
  onPress: () => void;
  variant?: 'circle' | 'pill';
  children?: React.ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Nút kích hoạt ghi âm thuần giao diện (Phase 4):
 * - Toàn bộ vòng đời AudioRecorder được quản lý tập trung duy nhất bởi `useVoiceRecorder` + `voiceRecorderMachine`.
 * - Không tạo AudioRecorder riêng trong component này để bảo đảm chỉ có 1 nguồn ghi âm duy nhất toàn app.
 */
export function VoiceHoldButton({
  disabled,
  onPress,
  variant = 'circle',
  children,
  accessibilityLabel = 'Mở ghi âm bữa ăn bằng giọng nói',
  style,
}: VoiceHoldButtonProps) {
  const isPill = variant === 'pill';

  return (
    <Pressable
      style={({ pressed }) => [
        isPill ? styles.pillBase : styles.circleBase,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
    >
      {children ?? (
        <AppIcon
          name="mic"
          size={20}
          color={isPill ? COLORS.inkOnForest : COLORS.forest}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circleBase: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.sageSoft,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBase: {
    minHeight: TOUCH_TARGET.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.55,
  },
});

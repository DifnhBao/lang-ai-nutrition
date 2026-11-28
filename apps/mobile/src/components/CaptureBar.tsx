import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CARD_SHADOW, COLORS, RADII } from '../theme/tokens';

interface CaptureBarProps {
  loading: boolean;
  onSubmitText: (text: string) => Promise<boolean>;
}

/**
 * Thanh nhập liệu nhanh neo vùng ngón cái (đáy màn hình Hôm nay).
 * Thiết kế thoáng sẵn để M3 gắn nút Micro và M5 gắn nút Camera ngay bên cạnh.
 */
export function CaptureBar({ loading, onSubmitText }: CaptureBarProps) {
  const [text, setText] = useState('');

  const canSend = text.trim().length > 0 && !loading;

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    Keyboard.dismiss();
    const ok = await onSubmitText(trimmed);
    if (ok) {
      setText('');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Hôm nay bạn ăn gì?"
          placeholderTextColor={COLORS.inkSubtle}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={400}
          editable={!loading}
          returnKeyType="send"
          blurOnSubmit
          onSubmitEditing={() => void handleSend()}
        />

        <Pressable
          style={({ pressed }) => [
            styles.sendCircle,
            !canSend && styles.sendCircleDisabled,
            pressed && canSend && styles.sendCirclePressed,
          ]}
          disabled={!canSend}
          onPress={() => void handleSend()}
          accessibilityLabel="Gửi phân tích bữa ăn"
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.sendArrow}>↑</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: COLORS.canvas,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
    ...CARD_SHADOW,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
    minHeight: 36,
    maxHeight: 96,
    paddingTop: 7,
    paddingBottom: 7,
  },
  sendCircle: {
    width: 38,
    height: 38,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: {
    backgroundColor: COLORS.borderStrong,
  },
  sendCirclePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  sendArrow: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 22,
  },
});

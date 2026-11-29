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
import { formatRecordingClock, MAX_RECORDING_SECONDS } from '../lib/audio';
import { CARD_SHADOW, COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';
import {
  VoiceHoldButton,
  type VoiceRecordingUiState,
} from './VoiceHoldButton';

interface CaptureBarProps {
  loading: boolean;
  onSubmitText: (text: string) => Promise<boolean>;
  onVoiceCaptured: (result: { uri: string; durationMs: number }) => void;
  onVoiceShortTap: () => void;
  onVoiceError: (message: string) => void;
}

/**
 * Thanh nhập liệu đa phương thức neo vùng ngón cái (đáy màn hình Hôm nay):
 * - Gõ chữ tự nhiên -> nút gửi tròn `↑`
 * - Để trống -> bấm 1 lần nút Micro để bắt đầu nói, bấm lại nút Dừng (■) để kết thúc & gửi
 * Chừa vị trí gọn sẵn để M5 gắn nút Camera chụp nhãn/hóa đơn.
 */
export function CaptureBar({
  loading,
  onSubmitText,
  onVoiceCaptured,
  onVoiceShortTap,
  onVoiceError,
}: CaptureBarProps) {
  const [text, setText] = useState('');
  const [cancelSignal, setCancelSignal] = useState(0);
  const [voiceState, setVoiceState] = useState<VoiceRecordingUiState>({
    isRecording: false,
    elapsedMs: 0,
  });

  const hasText = text.trim().length > 0;
  const canSendText = hasText && !loading;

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
      <View
        style={[
          styles.composer,
          voiceState.isRecording && styles.composerRecording,
        ]}
      >
        {voiceState.isRecording ? (
          <View style={styles.recordingStrip}>
            <View style={styles.recordingLeft}>
              <View style={styles.recDot} />
              <Text style={[styles.recTimer, TABULAR_NUMS]}>
                {formatRecordingClock(voiceState.elapsedMs)} / 00:{MAX_RECORDING_SECONDS}
              </Text>
            </View>

            <Text style={styles.recHint} numberOfLines={1}>
              Đang nghe...
            </Text>

            <Pressable
              style={styles.cancelPill}
              onPress={() => setCancelSignal((n) => n + 1)}
            >
              <Text style={styles.cancelPillText}>Hủy</Text>
            </Pressable>
          </View>
        ) : (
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
        )}

        {hasText && !voiceState.isRecording ? (
          <Pressable
            style={({ pressed }) => [
              styles.sendCircle,
              !canSendText && styles.sendCircleDisabled,
              pressed && canSendText && styles.sendCirclePressed,
            ]}
            disabled={!canSendText}
            onPress={() => void handleSend()}
            accessibilityLabel="Gửi phân tích bữa ăn"
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.sendArrow}>↑</Text>
            )}
          </Pressable>
        ) : (
          <VoiceHoldButton
            disabled={loading}
            isRecording={voiceState.isRecording}
            cancelSignal={cancelSignal}
            onRecordingStateChange={setVoiceState}
            onVoiceCaptured={onVoiceCaptured}
            onShortTap={onVoiceShortTap}
            onError={onVoiceError}
          />
        )}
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
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
    ...CARD_SHADOW,
  },
  composerRecording: {
    alignItems: 'center',
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
    minHeight: 38,
    maxHeight: 96,
    paddingTop: 8,
    paddingBottom: 8,
  },
  recordingStrip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 38,
    gap: 8,
  },
  recordingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  recDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.danger,
  },
  recTimer: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
  },
  recHint: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.brandDark,
    textAlign: 'center',
  },
  cancelPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
  },
  cancelPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  sendCircle: {
    width: 40,
    height: 40,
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

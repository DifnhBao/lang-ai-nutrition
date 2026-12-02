import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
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
  focusSignal?: number;
  onSubmitText: (text: string) => Promise<boolean>;
  onVoiceCaptured: (result: { uri: string; durationMs: number }) => void;
  onVoiceShortTap: () => void;
  onVoiceError: (message: string) => void;
  onOpenCamera: () => void;
}

/** Biểu tượng máy ảnh tối giản vẽ bằng View thuần RN */
function CameraGlyph() {
  return (
    <View style={styles.camWrap}>
      <View style={styles.camBump} />
      <View style={styles.camBody}>
        <View style={styles.camLens} />
      </View>
    </View>
  );
}

/**
 * Thanh nhập liệu đa phương thức neo vùng ngón cái (đáy màn hình Hôm nay):
 * - Nút Camera (44×44px) chụp nhãn dinh dưỡng
 * - Gõ chữ tự nhiên -> nút gửi tròn `↑`
 * - Để trống -> bấm 1 lần nút Micro để bắt đầu nói, bấm lại nút Dừng (■) để kết thúc & gửi
 */
export function CaptureBar({
  loading,
  focusSignal = 0,
  onSubmitText,
  onVoiceCaptured,
  onVoiceShortTap,
  onVoiceError,
  onOpenCamera,
}: CaptureBarProps) {
  const [text, setText] = useState('');
  const [cancelSignal, setCancelSignal] = useState(0);
  const [highlighted, setHighlighted] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceRecordingUiState>({
    isRecording: false,
    elapsedMs: 0,
  });
  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  useEffect(() => {
    if (focusSignal <= 0) return;
    setHighlighted(true);
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    const clearHighlightTimer = setTimeout(() => {
      setHighlighted(false);
    }, 1800);
    return () => {
      clearTimeout(focusTimer);
      clearTimeout(clearHighlightTimer);
    };
  }, [focusSignal]);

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
          highlighted && !voiceState.isRecording && styles.composerHighlighted,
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
          <>
            <Pressable
              style={({ pressed }) => [
                styles.cameraBtn,
                pressed && !loading && styles.cameraBtnPressed,
                loading && styles.cameraBtnDisabled,
              ]}
              disabled={loading}
              onPress={() => {
                Keyboard.dismiss();
                onOpenCamera();
              }}
              accessibilityLabel="Chụp ảnh nhãn dinh dưỡng"
              accessibilityRole="button"
            >
              <CameraGlyph />
            </Pressable>

            <TextInput
              ref={inputRef}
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
          </>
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
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 5,
    gap: 6,
    ...CARD_SHADOW,
  },
  composerRecording: {
    alignItems: 'center',
    paddingLeft: 14,
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  composerHighlighted: {
    borderColor: COLORS.brand,
    borderWidth: 2,
    backgroundColor: COLORS.brandSoft,
  },
  cameraBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBtnPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  cameraBtnDisabled: {
    opacity: 0.45,
  },
  camWrap: {
    width: 22,
    height: 19,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  camBump: {
    width: 8,
    height: 3,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: COLORS.inkSecondary,
    marginBottom: -1,
  },
  camBody: {
    width: 20,
    height: 15,
    borderRadius: 4,
    borderWidth: 1.8,
    borderColor: COLORS.inkSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camLens: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.6,
    borderColor: COLORS.inkSecondary,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
    minHeight: 44,
    maxHeight: 96,
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: 4,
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

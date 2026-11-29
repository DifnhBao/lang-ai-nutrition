import React, { useEffect, useRef } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import type { AudioRecorder } from 'expo-audio';
import {
  createVoiceRecorder,
  deleteTempAudioFile,
  ensureMicrophonePermission,
  MAX_RECORDING_SECONDS,
  MIN_RECORDING_MS,
  prepareVoiceAudioMode,
  VOICE_RECORDING_OPTIONS,
} from '../lib/audio';
import { COLORS, RADII } from '../theme/tokens';

export interface VoiceRecordingUiState {
  isRecording: boolean;
  elapsedMs: number;
}

interface VoiceHoldButtonProps {
  disabled: boolean;
  isRecording: boolean;
  cancelSignal: number;
  onRecordingStateChange: (state: VoiceRecordingUiState) => void;
  onVoiceCaptured: (result: { uri: string; durationMs: number }) => void;
  onShortTap: () => void;
  onError: (message: string) => void;
}

/** Biểu tượng micro tối giản vẽ bằng View thuần RN */
function MicGlyph() {
  return (
    <View style={styles.micBox}>
      <View style={styles.micCapsule} />
      <View style={styles.micArc} />
      <View style={styles.micStem} />
    </View>
  );
}

/** Biểu tượng Dừng (hình vuông bo góc trắng) khi đang ghi âm */
function StopGlyph() {
  return <View style={styles.stopSquare} />;
}

/**
 * Nút ghi âm bấm 1 lần để nói, nói xong bấm lần nữa để dừng và gửi:
 * - Bấm lần 1: xin quyền micro (nếu chưa có) và bắt đầu ghi mono 16kHz (.m4a), tối đa 30s
 * - Bấm lần 2 (nút Dừng): kết thúc ghi âm và gửi ngay sang /parse
 * - Bấm nút Hủy trên thanh ghi âm: dừng và xóa file tạm, không gửi
 */
export function VoiceHoldButton({
  disabled,
  isRecording,
  cancelSignal,
  onRecordingStateChange,
  onVoiceCaptured,
  onShortTap,
  onError,
}: VoiceHoldButtonProps) {
  const callbacksRef = useRef({
    onRecordingStateChange,
    onVoiceCaptured,
    onShortTap,
    onError,
  });
  callbacksRef.current = {
    onRecordingStateChange,
    onVoiceCaptured,
    onShortTap,
    onError,
  };

  const recorderRef = useRef<AudioRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRecordingRef = useRef(false);
  const busyRef = useRef(false);
  const startedAtRef = useRef(0);
  const lastCancelSignalRef = useRef(cancelSignal);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resetUi = () => {
    clearTimer();
    isRecordingRef.current = false;
    callbacksRef.current.onRecordingStateChange({
      isRecording: false,
      elapsedMs: 0,
    });
  };

  const stopRecording = async (cancelled: boolean) => {
    if (busyRef.current || !isRecordingRef.current) return;
    busyRef.current = true;
    clearTimer();

    const elapsedMs = Date.now() - startedAtRef.current;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    isRecordingRef.current = false;

    callbacksRef.current.onRecordingStateChange({
      isRecording: false,
      elapsedMs: 0,
    });

    try {
      if (!recorder) return;

      let uri: string | null = recorder.uri;
      try {
        await recorder.stop();
        uri = recorder.uri ?? uri;
      } catch {
        uri = recorder.uri ?? uri;
      }

      if (cancelled) {
        deleteTempAudioFile(uri);
        return;
      }

      if (elapsedMs < MIN_RECORDING_MS) {
        deleteTempAudioFile(uri);
        callbacksRef.current.onShortTap();
        return;
      }

      if (!uri) {
        callbacksRef.current.onError('Không tạo được tệp ghi âm, vui lòng thử lại.');
        return;
      }

      callbacksRef.current.onVoiceCaptured({ uri, durationMs: elapsedMs });
    } finally {
      busyRef.current = false;
    }
  };

  const startRecording = async () => {
    if (busyRef.current || isRecordingRef.current) return;
    busyRef.current = true;
    Keyboard.dismiss();

    try {
      const perm = await ensureMicrophonePermission();
      if (!perm.granted) {
        resetUi();
        if (perm.message) callbacksRef.current.onError(perm.message);
        return;
      }

      await prepareVoiceAudioMode();
      const recorder = createVoiceRecorder();
      await recorder.prepareToRecordAsync(VOICE_RECORDING_OPTIONS);

      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      isRecordingRef.current = true;
      recorder.record({ forDuration: MAX_RECORDING_SECONDS });

      callbacksRef.current.onRecordingStateChange({
        isRecording: true,
        elapsedMs: 0,
      });

      clearTimer();
      timerRef.current = setInterval(() => {
        if (!isRecordingRef.current) return;
        const elapsed = Date.now() - startedAtRef.current;
        if (elapsed >= MAX_RECORDING_SECONDS * 1000) {
          void stopRecording(false);
          return;
        }
        callbacksRef.current.onRecordingStateChange({
          isRecording: true,
          elapsedMs: elapsed,
        });
      }, 150);
    } catch (err) {
      resetUi();
      callbacksRef.current.onError(
        err instanceof Error ? err.message : 'Không khởi động được micro.',
      );
    } finally {
      busyRef.current = false;
    }
  };

  // Xử lý khi user bấm nút "Hủy" trên thanh ghi âm
  useEffect(() => {
    if (cancelSignal !== lastCancelSignalRef.current) {
      lastCancelSignalRef.current = cancelSignal;
      if (isRecordingRef.current) {
        void stopRecording(true);
      }
    }
  }, [cancelSignal]);

  // Dọn dẹp nếu component unmount giữa chừng
  useEffect(() => {
    return () => {
      clearTimer();
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec) {
        const uri = rec.uri;
        void rec.stop().catch(() => undefined);
        deleteTempAudioFile(uri);
      }
    };
  }, []);

  const handlePress = () => {
    if (disabled) return;
    if (isRecordingRef.current) {
      void stopRecording(false);
    } else {
      void startRecording();
    }
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        isRecording && styles.buttonRecording,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
      disabled={disabled}
      onPress={handlePress}
      accessibilityLabel={isRecording ? 'Dừng ghi âm và gửi' : 'Bấm để ghi âm bữa ăn'}
      accessibilityRole="button"
    >
      {isRecording ? <StopGlyph /> : <MicGlyph />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonRecording: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  buttonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  micBox: {
    width: 18,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCapsule: {
    width: 7,
    height: 11,
    borderRadius: 4,
    backgroundColor: COLORS.brandDark,
    marginBottom: -4,
  },
  micArc: {
    width: 13,
    height: 8,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    borderWidth: 1.8,
    borderTopWidth: 0,
    borderColor: COLORS.brandDark,
  },
  micStem: {
    width: 2,
    height: 3,
    borderRadius: 1,
    backgroundColor: COLORS.brandDark,
  },
  stopSquare: {
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
});

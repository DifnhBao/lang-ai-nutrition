import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  createVoiceRecorder,
  deleteTempAudioFile,
  ensureMicrophonePermission,
  MAX_RECORDING_SECONDS,
  MIN_RECORDING_MS,
  prepareVoiceAudioMode,
  VOICE_RECORDING_OPTIONS,
} from './audio';
import { METERING_POLL_INTERVAL_MS } from './voiceMetering';
import {
  createVoiceRecorderController,
  type VoiceNativeRecorder,
  type VoiceProcessContext,
  type VoiceRecorderController,
  type VoiceRecorderSnapshot,
  type VoiceTelemetrySnapshot,
} from './voiceRecorderMachine';

export interface UseVoiceRecorderOptions {
  /**
   * Callback xử lý bản ghi đã hoàn tất (đọc base64 + gọi /parse + handoff sang ConfirmationCard).
   * KHÔNG tự lưu bữa ăn.
   */
  onProcessRecording: (
    capture: { uri: string; durationMs: number },
    context: VoiceProcessContext,
  ) => Promise<void>;
}

export interface UseVoiceRecorderReturn {
  state: VoiceRecorderSnapshot;
  startSession: () => Promise<void>;
  stopAndSubmit: () => Promise<void>;
  cancelSession: () => Promise<void>;
  closeSheet: () => Promise<void>;
  subscribeTelemetry: (listener: (telemetry: VoiceTelemetrySnapshot) => void) => () => void;
  getTelemetry: () => VoiceTelemetrySnapshot;
}

/**
 * Single Voice Recorder Controller Hook (Phase 4 — D11 & D14):
 * - Một nguồn quản lý trạng thái ghi âm & một AudioRecorder duy nhất cho toàn Home.
 * - Chỉ re-render component gọi hook khi thay đổi coarse phase (`idle`, `preparing`, `recording`, `stopping`, `processing`, `error`).
 * - Telemetry tần suất cao (đồng hồ + metering ~90ms) đi qua `subscribeTelemetry` trực tiếp tới VoiceRecordingSheet / VoiceWaveform.
 */
export function useVoiceRecorder({
  onProcessRecording,
}: UseVoiceRecorderOptions): UseVoiceRecorderReturn {
  const processRef = useRef(onProcessRecording);
  processRef.current = onProcessRecording;

  const controllerRef = useRef<VoiceRecorderController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createVoiceRecorderController({
      ensurePermission: async () => {
        const res = await ensureMicrophonePermission();
        return {
          granted: res.granted,
          canAskAgain: res.canAskAgain,
          message: res.message,
        };
      },
      prepareAudioMode: prepareVoiceAudioMode,
      createRecorder: (): VoiceNativeRecorder => {
        const nativeRec = createVoiceRecorder();
        return {
          get uri() {
            return nativeRec.uri;
          },
          prepareToRecordAsync: () =>
            nativeRec.prepareToRecordAsync(VOICE_RECORDING_OPTIONS),
          record: (opts) => nativeRec.record(opts),
          stop: () => nativeRec.stop(),
          getStatus: () => nativeRec.getStatus(),
          addStatusListener: (listener) =>
            nativeRec.addListener('recordingStatusUpdate', (event) => {
              listener({
                isFinished: Boolean(event.isFinished),
                hasError: Boolean(event.hasError),
                error: event.error ?? null,
                url: event.url ?? null,
              });
            }),
        };
      },
      deleteTempFile: deleteTempAudioFile,
      processRecording: (capture, context) => processRef.current(capture, context),
      maxRecordingSeconds: MAX_RECORDING_SECONDS,
      minRecordingMs: MIN_RECORDING_MS,
      meteringPollIntervalMs: METERING_POLL_INTERVAL_MS,
    });
  }

  const controller = controllerRef.current;
  const [state, setState] = useState<VoiceRecorderSnapshot>(() =>
    controller.getState(),
  );

  useEffect(() => {
    const unsubState = controller.subscribeState(setState);
    const appStateSub = AppState.addEventListener('change', (nextAppState) => {
      controller.handleAppStateChange(nextAppState);
    });

    return () => {
      unsubState();
      appStateSub.remove();
      controller.dispose();
    };
  }, [controller]);

  const startSession = useCallback(() => controller.startSession(), [controller]);
  const stopAndSubmit = useCallback(() => controller.stopAndSubmit(), [controller]);
  const cancelSession = useCallback(() => controller.cancelSession(), [controller]);
  const closeSheet = useCallback(() => controller.closeSheet(), [controller]);
  const subscribeTelemetry = useCallback(
    (listener: (t: VoiceTelemetrySnapshot) => void) =>
      controller.subscribeTelemetry(listener),
    [controller],
  );
  const getTelemetry = useCallback(() => controller.getTelemetry(), [controller]);

  return {
    state,
    startSession,
    stopAndSubmit,
    cancelSession,
    closeSheet,
    subscribeTelemetry,
    getTelemetry,
  };
}

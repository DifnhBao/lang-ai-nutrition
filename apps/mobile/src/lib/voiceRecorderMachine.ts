/**
 * Pure deterministic Voice Recording Lifecycle Controller (Phase 4 — D11 & D14).
 *
 * Nguyên tắc kiến trúc:
 * 1. Không import react-native / expo-audio để unit test trực tiếp bằng `node --test`
 *    với dependency injection và deferred Promise.
 * 2. Một nguồn quản lý trạng thái ghi âm duy nhất (single controller, single active recorder).
 * 3. Tách bạch coarse lifecycle state (cho Home/Sheet) và high-frequency telemetry channel
 *    (cho Clock/Waveform) để không làm re-render toàn bộ Home theo từng mẫu metering.
 * 4. Chống race condition theo phiên (monotonic sessionId), single-flight stop,
 *    chờ teardown phiên cũ trước khi khởi tạo recorder mới, và bảo vệ file tạm đang đọc.
 */

export type VoiceRecorderPhase =
  | 'idle'
  | 'requesting_permission'
  | 'preparing'
  | 'recording'
  | 'stopping'
  | 'processing'
  | 'error';

export type VoiceErrorCode =
  | 'permission_denied'
  | 'permission_denied_permanent'
  | 'short_recording'
  | 'prepare_failed'
  | 'recorder_error'
  | 'background_aborted'
  | 'processing_failed'
  | 'processing_timeout';

export interface VoiceRecorderSnapshot {
  phase: VoiceRecorderPhase;
  sheetVisible: boolean;
  /** true trong trạng thái stopping | processing để khóa đóng nhầm */
  busy: boolean;
  errorCode: VoiceErrorCode | null;
  errorMessage: string | null;
  canAskPermissionAgain: boolean;
}

export interface VoiceTelemetrySnapshot {
  sessionId: number;
  elapsedMs: number;
  /** dBFS thực từ native; null khi chưa đo hoặc không khả dụng */
  meteringDb: number | null;
  /** true nếu nhận được mẫu dBFS hợp lệ; false nếu native không trả metering; null khi chưa lấy mẫu */
  meteringAvailable: boolean | null;
  sampleCount: number;
}

export interface VoicePermissionResult {
  granted: boolean;
  canAskAgain?: boolean;
  message?: string;
}

export interface VoiceNativeRecorderStatus {
  isRecording?: boolean;
  durationMillis?: number;
  metering?: number | null;
  url?: string | null;
}

export interface VoiceNativeStatusEvent {
  isFinished: boolean;
  hasError: boolean;
  error: string | null;
  url: string | null;
}

export interface VoiceNativeRecorder {
  uri: string | null;
  prepareToRecordAsync: () => Promise<void>;
  record: (options?: { forDuration?: number }) => void;
  stop: () => Promise<void>;
  getStatus: () => VoiceNativeRecorderStatus;
  addStatusListener?: (
    listener: (event: VoiceNativeStatusEvent) => void,
  ) => { remove: () => void };
}

export interface VoiceProcessContext {
  sessionId: number;
  isCurrentSession: () => boolean;
  /** Bắt buộc gọi ngay sau khi đọc xong file tạm (vd readAudioAsBase64 xong hoặc lỗi) */
  onFileReadFinished: () => void;
}

export interface VoiceRecorderDependencies {
  ensurePermission: () => Promise<VoicePermissionResult>;
  prepareAudioMode: () => Promise<void>;
  createRecorder: () => VoiceNativeRecorder;
  deleteTempFile: (uri: string | null | undefined) => void;
  /**
   * Callback xử lý bản ghi đã dừng (đọc base64 + gửi /parse).
   * Trả Promise<void>: resolve khi xử lý hoàn tất (không tự lưu bữa ăn), reject nếu lỗi.
   */
  processRecording: (
    capture: { uri: string; durationMs: number },
    context: VoiceProcessContext,
  ) => Promise<void>;
  now?: () => number;
  setIntervalFn?: (cb: () => void, ms: number) => unknown;
  clearIntervalFn?: (id: unknown) => void;
  setTimeoutFn?: (cb: () => void, ms: number) => unknown;
  clearTimeoutFn?: (id: unknown) => void;
  maxRecordingSeconds?: number;
  minRecordingMs?: number;
  meteringPollIntervalMs?: number;
  processingTimeoutMs?: number;
}

export interface VoiceRecorderController {
  getState: () => VoiceRecorderSnapshot;
  getTelemetry: () => VoiceTelemetrySnapshot;
  subscribeState: (listener: (state: VoiceRecorderSnapshot) => void) => () => void;
  subscribeTelemetry: (listener: (telemetry: VoiceTelemetrySnapshot) => void) => () => void;
  startSession: () => Promise<void>;
  stopAndSubmit: () => Promise<void>;
  cancelSession: () => Promise<void>;
  closeSheet: () => Promise<void>;
  handleAppStateChange: (nextAppState: string) => void;
  dispose: () => void;
}

interface SessionResources {
  sessionId: number;
  recorder: VoiceNativeRecorder | null;
  statusSub: { remove: () => void } | null;
  pollTimer: unknown | null;
  processingTimer: unknown | null;
  startedAtMs: number;
  nativeFinished: boolean;
  nativeFinishedUrl: string | null;
  nativeHasError: boolean;
  nativeErrorMessage: string | null;
  finalized: boolean;
  stopCalled: boolean;
  capturedUri: string | null;
  fileReadInFlight: boolean;
  pendingDeleteUri: string | null;
  deletedUris: Set<string>;
  validMeteringSeen: boolean;
  missingMeteringCount: number;
  sampleCount: number;
}

const DEFAULT_MAX_RECORDING_SECONDS = 30;
const DEFAULT_MIN_RECORDING_MS = 500;
const DEFAULT_METERING_POLL_MS = 90;
const DEFAULT_PROCESSING_TIMEOUT_MS = 45_000;
const MISSING_METERING_THRESHOLD = 4;

const INITIAL_STATE: VoiceRecorderSnapshot = {
  phase: 'idle',
  sheetVisible: false,
  busy: false,
  errorCode: null,
  errorMessage: null,
  canAskPermissionAgain: true,
};

function makeEmptyTelemetry(sessionId: number): VoiceTelemetrySnapshot {
  return {
    sessionId,
    elapsedMs: 0,
    meteringDb: null,
    meteringAvailable: null,
    sampleCount: 0,
  };
}

function createSessionResources(sessionId: number): SessionResources {
  return {
    sessionId,
    recorder: null,
    statusSub: null,
    pollTimer: null,
    processingTimer: null,
    startedAtMs: 0,
    nativeFinished: false,
    nativeFinishedUrl: null,
    nativeHasError: false,
    nativeErrorMessage: null,
    finalized: false,
    stopCalled: false,
    capturedUri: null,
    fileReadInFlight: false,
    pendingDeleteUri: null,
    deletedUris: new Set(),
    validMeteringSeen: false,
    missingMeteringCount: 0,
    sampleCount: 0,
  };
}

export function createVoiceRecorderController(
  deps: VoiceRecorderDependencies,
): VoiceRecorderController {
  const now = deps.now ?? (() => Date.now());
  const setIntervalFn =
    deps.setIntervalFn ?? ((cb: () => void, ms: number) => setInterval(cb, ms));
  const clearIntervalFn =
    deps.clearIntervalFn ?? ((id: unknown) => clearInterval(id as ReturnType<typeof setInterval>));
  const setTimeoutFn =
    deps.setTimeoutFn ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const clearTimeoutFn =
    deps.clearTimeoutFn ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));

  const maxRecordingSeconds = deps.maxRecordingSeconds ?? DEFAULT_MAX_RECORDING_SECONDS;
  const maxRecordingMs = maxRecordingSeconds * 1000;
  const minRecordingMs = deps.minRecordingMs ?? DEFAULT_MIN_RECORDING_MS;
  const meteringPollIntervalMs = deps.meteringPollIntervalMs ?? DEFAULT_METERING_POLL_MS;
  const processingTimeoutMs = deps.processingTimeoutMs ?? DEFAULT_PROCESSING_TIMEOUT_MS;

  let state: VoiceRecorderSnapshot = { ...INITIAL_STATE };
  let telemetry: VoiceTelemetrySnapshot = makeEmptyTelemetry(0);
  let currentSessionId = 0;
  let activeSession: SessionResources | null = null;
  let teardownPromise: Promise<void> = Promise.resolve();
  let disposed = false;

  const stateListeners = new Set<(s: VoiceRecorderSnapshot) => void>();
  const telemetryListeners = new Set<(t: VoiceTelemetrySnapshot) => void>();

  const emitState = (next: VoiceRecorderSnapshot) => {
    state = next;
    if (disposed) return;
    for (const listener of stateListeners) {
      listener(state);
    }
  };

  const emitTelemetry = (next: VoiceTelemetrySnapshot) => {
    telemetry = next;
    if (disposed) return;
    for (const listener of telemetryListeners) {
      listener(telemetry);
    }
  };

  const setPhase = (
    phase: VoiceRecorderPhase,
    opts?: {
      sheetVisible?: boolean;
      errorCode?: VoiceErrorCode | null;
      errorMessage?: string | null;
      canAskPermissionAgain?: boolean;
    },
  ) => {
    emitState({
      phase,
      sheetVisible: opts?.sheetVisible ?? state.sheetVisible,
      busy: phase === 'stopping' || phase === 'processing',
      errorCode: opts?.errorCode !== undefined ? opts.errorCode : null,
      errorMessage: opts?.errorMessage !== undefined ? opts.errorMessage : null,
      canAskPermissionAgain:
        opts?.canAskPermissionAgain ?? state.canAskPermissionAgain,
    });
  };

  const isCurrent = (sessionId: number): boolean =>
    !disposed && sessionId === currentSessionId;

  const clearSessionTimers = (session: SessionResources) => {
    if (session.pollTimer !== null) {
      clearIntervalFn(session.pollTimer);
      session.pollTimer = null;
    }
    if (session.processingTimer !== null) {
      clearTimeoutFn(session.processingTimer);
      session.processingTimer = null;
    }
  };

  const detachStatusListener = (session: SessionResources) => {
    if (session.statusSub) {
      try {
        session.statusSub.remove();
      } catch {
        // Bỏ qua nếu listener đã được gỡ
      }
      session.statusSub = null;
    }
  };

  /**
   * Xóa file tạm an toàn (idempotent):
   * - Nếu phiên đang đọc file (`fileReadInFlight === true`), xếp lịch xóa ngay khi đọc xong
   *   để KHÔNG xóa file dưới chân `readAudioAsBase64`.
   * - Không bao giờ xóa file thuộc phiên khác.
   */
  const safeDeleteSessionFile = (
    session: SessionResources,
    uri: string | null | undefined,
  ) => {
    if (!uri) return;
    if (session.deletedUris.has(uri)) return;
    if (session.fileReadInFlight && session.capturedUri === uri) {
      session.pendingDeleteUri = uri;
      return;
    }
    session.deletedUris.add(uri);
    try {
      deps.deleteTempFile(uri);
    } catch {
      // Cleanup an toàn khi gọi nhiều lần hoặc OS đã tự dọn
    }
  };

  /**
   * Dừng và giải phóng recorder của riêng 1 phiên (không ảnh hưởng phiên mới).
   */
  const teardownRecorder = async (
    session: SessionResources,
    deleteFile: boolean,
  ): Promise<string | null> => {
    clearSessionTimers(session);
    detachStatusListener(session);

    const recorder = session.recorder;
    session.recorder = null;

    let uri: string | null = session.nativeFinishedUrl ?? session.capturedUri;

    if (recorder) {
      uri = uri ?? recorder.uri ?? null;
      // Chỉ gọi recorder.stop() nếu native CHƯA tự hoàn tất và chưa gọi stop trước đó
      if (!session.nativeFinished && !session.stopCalled) {
        session.stopCalled = true;
        try {
          await recorder.stop();
          uri = recorder.uri ?? uri;
        } catch {
          uri = recorder.uri ?? uri;
        }
      }
    }

    if (deleteFile) {
      safeDeleteSessionFile(session, uri);
    }
    return uri;
  };

  const trackTeardown = (task: Promise<unknown>): Promise<void> => {
    const next = teardownPromise
      .catch(() => undefined)
      .then(() => task.then(() => undefined, () => undefined));
    teardownPromise = next;
    return next;
  };

  const finalizeRecording = async (
    session: SessionResources,
    opts: {
      cancelled: boolean;
      trigger: 'manual' | 'timer_auto' | 'native_finished' | 'background' | 'cancel';
    },
  ): Promise<void> => {
    // Single-flight: mỗi phiên chỉ được hoàn tất tối đa 1 lần
    if (session.finalized) return;
    session.finalized = true;

    const elapsedMs =
      session.startedAtMs > 0 ? Math.max(0, now() - session.startedAtMs) : 0;

    if (opts.cancelled) {
      const cleanupTask = teardownRecorder(session, true);
      await trackTeardown(cleanupTask);
      if (isCurrent(session.sessionId)) {
        emitTelemetry(makeEmptyTelemetry(session.sessionId));
        if (opts.trigger === 'background') {
          setPhase('error', {
            sheetVisible: true,
            errorCode: 'background_aborted',
            errorMessage: 'Ghi âm đã dừng vì ứng dụng chuyển sang nền.',
          });
        } else {
          setPhase('idle', { sheetVisible: false });
        }
      }
      return;
    }

    // Luồng dừng & gửi
    if (isCurrent(session.sessionId)) {
      setPhase('stopping', { sheetVisible: true });
    }

    let uri: string | null = null;
    const stopTask = teardownRecorder(session, false).then((u) => {
      uri = u;
    });
    await trackTeardown(stopTask);

    if (!isCurrent(session.sessionId)) {
      safeDeleteSessionFile(session, uri);
      return;
    }

    if (session.nativeHasError && !uri) {
      safeDeleteSessionFile(session, uri);
      setPhase('error', {
        sheetVisible: true,
        errorCode: 'recorder_error',
        errorMessage:
          session.nativeErrorMessage || 'Đã xảy ra lỗi trong quá trình ghi âm.',
      });
      return;
    }

    if (elapsedMs < minRecordingMs) {
      safeDeleteSessionFile(session, uri);
      setPhase('error', {
        sheetVisible: true,
        errorCode: 'short_recording',
        errorMessage: 'Đoạn ghi âm quá ngắn. Hãy nói rõ các món bạn vừa ăn.',
      });
      return;
    }

    if (!uri) {
      setPhase('error', {
        sheetVisible: true,
        errorCode: 'recorder_error',
        errorMessage: 'Không tạo được tệp ghi âm, vui lòng ghi lại.',
      });
      return;
    }

    session.capturedUri = uri;
    session.fileReadInFlight = true;
    setPhase('processing', { sheetVisible: true });

    let timedOut = false;
    session.processingTimer = setTimeoutFn(() => {
      if (!isCurrent(session.sessionId) || state.phase !== 'processing') return;
      timedOut = true;
      // Vô hiệu hóa phiên đang treo để response trả về muộn không mở ConfirmationCard
      currentSessionId += 1;
      safeDeleteSessionFile(session, session.capturedUri);
      setPhase('error', {
        sheetVisible: true,
        errorCode: 'processing_timeout',
        errorMessage:
          'Hết thời gian chờ máy chủ. Bạn có thể ghi lại hoặc nhập bằng văn bản.',
      });
    }, processingTimeoutMs);

    const onFileReadFinished = () => {
      session.fileReadInFlight = false;
      if (session.pendingDeleteUri) {
        const toDelete = session.pendingDeleteUri;
        session.pendingDeleteUri = null;
        safeDeleteSessionFile(session, toDelete);
      }
    };

    try {
      await deps.processRecording(
        { uri, durationMs: elapsedMs },
        {
          sessionId: session.sessionId,
          isCurrentSession: () => !timedOut && isCurrent(session.sessionId),
          onFileReadFinished,
        },
      );
      clearSessionTimers(session);
      onFileReadFinished();

      if (timedOut || !isCurrent(session.sessionId)) {
        safeDeleteSessionFile(session, uri);
        return;
      }

      // Home or the durable outbox now owns the recording, including during opt-in upload.
      activeSession = null;
      // Hoàn tất handoff sang ConfirmationCard (không tự lưu bữa ăn)
      emitTelemetry(makeEmptyTelemetry(session.sessionId));
      setPhase('idle', { sheetVisible: false });
    } catch (err) {
      clearSessionTimers(session);
      onFileReadFinished();
      safeDeleteSessionFile(session, uri);

      if (timedOut || !isCurrent(session.sessionId)) {
        return;
      }

      setPhase('error', {
        sheetVisible: true,
        errorCode: 'processing_failed',
        errorMessage:
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không xử lý được bản ghi. Vui lòng thử ghi lại.',
      });
    }
  };

  const startSession = async (): Promise<void> => {
    if (disposed) return;
    // Chặn khởi tạo phiên thứ 2 khi đang bận dừng/xử lý hoặc đang chuẩn bị/ghi âm
    if (
      state.phase === 'requesting_permission' ||
      state.phase === 'preparing' ||
      state.phase === 'recording' ||
      state.phase === 'stopping' ||
      state.phase === 'processing'
    ) {
      return;
    }

    const sessionId = ++currentSessionId;
    const session = createSessionResources(sessionId);
    activeSession = session;

    emitTelemetry(makeEmptyTelemetry(sessionId));
    setPhase('requesting_permission', {
      sheetVisible: true,
      errorCode: null,
      errorMessage: null,
    });

    // Đảm bảo tài nguyên recorder của phiên trước đã giải phóng xong trước khi mở phiên mới
    await teardownPromise;
    if (!isCurrent(sessionId)) return;

    try {
      const perm = await deps.ensurePermission();
      if (!isCurrent(sessionId)) return;

      if (!perm.granted) {
        const canAsk = perm.canAskAgain !== false;
        setPhase('error', {
          sheetVisible: true,
          errorCode: canAsk ? 'permission_denied' : 'permission_denied_permanent',
          errorMessage:
            perm.message ??
            (canAsk
              ? 'LẠNG cần quyền micro để ghi âm bữa ăn.'
              : 'Quyền micro đang bị tắt. Hãy bật quyền Micro cho LẠNG trong Cài đặt máy.'),
          canAskPermissionAgain: canAsk,
        });
        return;
      }

      setPhase('preparing', { sheetVisible: true, canAskPermissionAgain: true });

      await deps.prepareAudioMode();
      if (!isCurrent(sessionId)) return;

      const recorder = deps.createRecorder();
      session.recorder = recorder;

      await recorder.prepareToRecordAsync();
      if (!isCurrent(sessionId)) {
        // Phiên đã bị hủy trong lúc prepare -> đảm bảo giải phóng recorder cục bộ & xóa file tạm, không gọi record()
        session.recorder = recorder;
        await trackTeardown(teardownRecorder(session, true));
        return;
      }

      // Đăng ký lắng nghe sự kiện native (auto-stop 30s / lỗi phần cứng)
      if (typeof recorder.addStatusListener === 'function') {
        session.statusSub = recorder.addStatusListener((event) => {
          // Callback native của phiên cũ tuyệt đối không được tác động phiên mới
          if (!isCurrent(sessionId) || session.finalized) return;
          if (event.isFinished) {
            session.nativeFinished = true;
            session.nativeFinishedUrl = event.url ?? session.nativeFinishedUrl;
            session.nativeHasError = Boolean(event.hasError);
            session.nativeErrorMessage = event.error;
            void finalizeRecording(session, {
              cancelled: false,
              trigger: 'native_finished',
            });
          }
        });
      }

      session.startedAtMs = now();
      recorder.record({ forDuration: maxRecordingSeconds });

      // Chỉ chuyển sang 'recording' và bắt đầu đếm giờ sau khi recorder.record() thành công
      setPhase('recording', { sheetVisible: true });
      emitTelemetry({
        sessionId,
        elapsedMs: 0,
        meteringDb: null,
        meteringAvailable: null,
        sampleCount: 0,
      });

      // Một vòng polling duy nhất đọc đồng hồ thực + metering thực (~90ms)
      session.pollTimer = setIntervalFn(() => {
        if (!isCurrent(sessionId) || session.finalized) {
          clearSessionTimers(session);
          return;
        }

        const elapsedMs = Math.max(0, now() - session.startedAtMs);
        if (elapsedMs >= maxRecordingMs) {
          void finalizeRecording(session, {
            cancelled: false,
            trigger: 'timer_auto',
          });
          return;
        }

        let rawMetering: number | null = null;
        try {
          const st = session.recorder?.getStatus();
          if (st && typeof st.metering === 'number' && Number.isFinite(st.metering)) {
            rawMetering = st.metering;
            session.validMeteringSeen = true;
          } else {
            session.missingMeteringCount += 1;
          }
        } catch {
          // Lỗi đọc status không bao giờ làm crash luồng ghi âm
          session.missingMeteringCount += 1;
        }

        session.sampleCount += 1;
        const meteringAvailable: boolean | null = session.validMeteringSeen
          ? true
          : session.missingMeteringCount >= MISSING_METERING_THRESHOLD
            ? false
            : null;

        emitTelemetry({
          sessionId,
          elapsedMs,
          meteringDb: rawMetering,
          meteringAvailable,
          sampleCount: session.sampleCount,
        });
      }, meteringPollIntervalMs);
    } catch (err) {
      await trackTeardown(teardownRecorder(session, true));
      if (!isCurrent(sessionId)) return;
      setPhase('error', {
        sheetVisible: true,
        errorCode: 'prepare_failed',
        errorMessage:
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không khởi động được micro. Vui lòng thử ghi lại.',
      });
    }
  };

  const stopAndSubmit = async (): Promise<void> => {
    if (disposed) return;
    if (state.phase !== 'recording' || !activeSession) return;
    await finalizeRecording(activeSession, {
      cancelled: false,
      trigger: 'manual',
    });
  };

  const cancelSession = async (): Promise<void> => {
    if (disposed) return;
    // Khi đang dừng/gửi, khóa bận theo luồng hiện có (chờ xử lý hoặc timeout)
    if (state.phase === 'stopping' || state.phase === 'processing') {
      return;
    }

    const session = activeSession;
    // Vô hiệu hóa mọi Promise đang chờ của phiên này (permission/prepare)
    const cancelToken = ++currentSessionId;
    activeSession = null;

    // Đóng Sheet và đưa về idle ngay lập tức, đồng thời xếp hàng teardownPromise để phiên mới (nếu mở liền sau) phải chờ giải phóng recorder cũ xong
    emitTelemetry(makeEmptyTelemetry(cancelToken));
    setPhase('idle', { sheetVisible: false });

    if (session && !session.finalized) {
      session.finalized = true;
      await trackTeardown(teardownRecorder(session, true));
    }
  };

  const closeSheet = async (): Promise<void> => {
    if (disposed) return;
    if (state.phase === 'stopping' || state.phase === 'processing') {
      return;
    }
    if (
      state.phase === 'requesting_permission' ||
      state.phase === 'preparing' ||
      state.phase === 'recording'
    ) {
      await cancelSession();
      return;
    }
    setPhase('idle', { sheetVisible: false });
  };

  const handleAppStateChange = (nextAppState: string): void => {
    if (disposed) return;
    // KHÔNG hủy phiên khi Android hiển thị hộp thoại xin quyền micro hoặc đổi focus tạm thời
    if (state.phase === 'requesting_permission') {
      return;
    }
    if (nextAppState !== 'background') {
      return;
    }
    if (
      (state.phase === 'preparing' || state.phase === 'recording') &&
      activeSession
    ) {
      const session = activeSession;
      if (state.phase === 'preparing') {
        // Vô hiệu hóa phiên đang chuẩn bị và hiện thông báo rõ ràng
        currentSessionId += 1;
        activeSession = null;
        session.finalized = true;
        void trackTeardown(teardownRecorder(session, true));
        emitTelemetry(makeEmptyTelemetry(currentSessionId));
        setPhase('error', {
          sheetVisible: true,
          errorCode: 'background_aborted',
          errorMessage: 'Ghi âm đã dừng vì ứng dụng chuyển sang nền.',
        });
        return;
      }
      void finalizeRecording(session, {
        cancelled: true,
        trigger: 'background',
      });
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    currentSessionId += 1;

    const session = activeSession;
    activeSession = null;

    if (session) {
      session.finalized = true;
      clearSessionTimers(session);
      detachStatusListener(session);
      const uriToDelete = session.capturedUri ?? session.nativeFinishedUrl ?? session.recorder?.uri;
      void teardownRecorder(session, false).then((stoppedUri) => {
        safeDeleteSessionFile(session, stoppedUri ?? uriToDelete);
      });
    }

    stateListeners.clear();
    telemetryListeners.clear();
  };

  return {
    getState: () => state,
    getTelemetry: () => telemetry,
    subscribeState: (listener) => {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
    subscribeTelemetry: (listener) => {
      telemetryListeners.add(listener);
      return () => {
        telemetryListeners.delete(listener);
      };
    },
    startSession,
    stopAndSubmit,
    cancelSession,
    closeSheet,
    handleAppStateChange,
    dispose,
  };
}

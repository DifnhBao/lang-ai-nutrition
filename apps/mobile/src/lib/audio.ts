import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { File } from 'expo-file-system';

export const MAX_RECORDING_SECONDS = 30;
export const MIN_RECORDING_MS = 500;

/**
 * Cấu hình ghi âm giọng nói tối ưu cho tiếng Việt:
 * mono 16kHz, AAC trong container .m4a (~32kbps -> 30 giây chỉ ~120–240KB).
 * Lưu trong thư mục cache tạm, tuyệt đối không tải lên Storage.
 */
export const VOICE_RECORDING_OPTIONS: RecordingOptions = {
  directory: 'cache',
  extension: '.m4a',
  /** Bật native metering ngay trong constructor AudioRecorder (expo-audio@58.0.12 AudioRecorder.kt) */
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: {
    extension: '.m4a',
    sampleRate: 16000,
    outputFormat: 'mpeg4',
    audioEncoder: 'aac',
    audioSource: 'voice_recognition',
  },
  ios: {
    extension: '.m4a',
    sampleRate: 16000,
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.MEDIUM,
  },
  web: {
    mimeType: 'audio/mp4',
    bitsPerSecond: 32000,
  },
};

export interface MicPermissionResult {
  granted: boolean;
  justPrompted: boolean;
  canAskAgain: boolean;
  message?: string;
}

/**
 * Kiểm tra & xin quyền micro thân thiện, phân biệt từ chối tạm thời và từ chối vĩnh viễn.
 */
export async function ensureMicrophonePermission(): Promise<MicPermissionResult> {
  const existing = await getRecordingPermissionsAsync();
  if (existing.granted) {
    return { granted: true, justPrompted: false, canAskAgain: true };
  }

  const requested = await requestRecordingPermissionsAsync();
  if (requested.granted) {
    return { granted: true, justPrompted: true, canAskAgain: true };
  }

  const canAskAgain = requested.canAskAgain !== false;
  return {
    granted: false,
    justPrompted: true,
    canAskAgain,
    message: canAskAgain
      ? 'LẠNG cần quyền micro để ghi âm bữa ăn. Bạn có thể bấm Ghi lại để cấp quyền.'
      : 'Quyền micro đang bị tắt. Hãy bật quyền Micro cho LẠNG trong Cài đặt máy.',
  };
}

export async function prepareVoiceAudioMode(): Promise<void> {
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
    interruptionMode: 'doNotMix',
    shouldPlayInBackground: false,
    shouldRouteThroughEarpiece: false,
  });
}

export function createVoiceRecorder(): AudioRecorder {
  return new AudioModule.AudioRecorder(VOICE_RECORDING_OPTIONS);
}

export interface EncodedAudioPayload {
  base64: string;
  sizeBytes: number;
  mime: 'audio/mp4';
}

/**
 * Đọc file ghi âm tạm thành chuỗi base64 bằng API mới của expo-file-system (SDK 58).
 */
export async function readAudioAsBase64(uri: string): Promise<EncodedAudioPayload> {
  const file = new File(uri);
  if (!file.exists) {
    throw new Error('Không tìm thấy tệp ghi âm tạm.');
  }
  const base64 = await file.base64();
  if (!base64) {
    throw new Error('Tệp ghi âm trống, vui lòng thử nói lại.');
  }
  return {
    base64,
    sizeBytes: file.size,
    mime: 'audio/mp4',
  };
}

/**
 * Xóa sạch tệp ghi âm tạm trên máy sau khi xác nhận, hủy hoặc lỗi.
 */
export function deleteTempAudioFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Bỏ qua nếu hệ điều hành đã tự dọn cache
  }
}

export function formatRecordingClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.min(MAX_RECORDING_SECONDS, Math.floor(elapsedMs / 1000)));
  const sec = String(totalSec).padStart(2, '0');
  return `00:${sec}`;
}

/** Định dạng đồng hồ gọn cho VoiceRecordingSheet theo Reference 01 (vd: "0:08") */
export function formatVoiceSheetClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.min(MAX_RECORDING_SECONDS, Math.floor(elapsedMs / 1000)));
  const mins = Math.floor(totalSec / 60);
  const sec = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${sec}`;
}

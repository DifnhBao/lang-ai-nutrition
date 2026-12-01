/**
 * Pure deterministic audio metering normalization & waveform shaping for Phase 4.
 *
 * Nguyên tắc:
 * - Không import react-native để unit test trực tiếp bằng `node --test`.
 * - 100% tính từ mẫu metering dBFS thực của microphone (expo-audio Android/iOS).
 * - TUYỆT ĐỐI KHÔNG dùng Math.random() hay sinh sóng âm giả.
 * - Phân biệt rạch ròi giữa:
 *   + Metering không khả dụng (undefined / null / NaN / Infinity) -> trả `null`
 *   + Im lặng thực tế (-160 dBFS hoặc <= -55 dBFS) -> trả `0`
 *   + Âm thanh cực đại (0 dBFS) -> trả `1` (không bị kiểm tra truthy/falsy hiểu nhầm là missing)
 */

export const WAVEFORM_BAR_COUNT = 25;
export const METERING_POLL_INTERVAL_MS = 90;

/**
 * Ngưỡng chuẩn hóa ban đầu (dBFS) cho Android MediaRecorder.getMaxAmplitude() / iOS AVAudioRecorder.
 * Có thể tinh chỉnh thêm sau Device QA trên Samsung Galaxy S23 FE.
 */
export const METERING_MIN_DB = -55;
export const METERING_MAX_DB = -6;

/**
 * Chuẩn hóa giá trị dBFS thực từ native về thang [0, 1].
 * Trả `null` nếu không phải số hữu hạn (metering không khả dụng).
 */
export function normalizeMeteringDb(
  db: number | null | undefined,
  minDb = METERING_MIN_DB,
  maxDb = METERING_MAX_DB,
): number | null {
  if (typeof db !== 'number' || !Number.isFinite(db)) {
    return null;
  }
  if (maxDb <= minDb) {
    return db >= maxDb ? 1 : 0;
  }
  if (db <= minDb) {
    return 0;
  }
  if (db >= maxDb) {
    return 1;
  }
  const linear = (db - minDb) / (maxDb - minDb);
  // Đường cong nhẹ giúp giọng nói thông thường (-35 đến -15 dBFS) rõ nét hơn mà vẫn giữ im lặng = 0
  return Math.max(0, Math.min(1, Math.pow(linear, 0.85)));
}

/**
 * Làm mượt mức âm lượng (EMA bất đối xứng: tăng nhanh khi bắt đầu nói, hạ dịu khi ngắt lời).
 */
export function smoothMeteringLevel(
  previous: number,
  target: number,
  attackAlpha = 0.48,
  decayAlpha = 0.26,
): number {
  const safePrev = Number.isFinite(previous) ? Math.max(0, Math.min(1, previous)) : 0;
  const safeNext = Number.isFinite(target) ? Math.max(0, Math.min(1, target)) : 0;
  const alpha = safeNext >= safePrev ? attackAlpha : decayAlpha;
  return safePrev + (safeNext - safePrev) * alpha;
}

/** Tạo mảng lịch sử rỗng toàn 0 cho phiên ghi âm mới */
export function createWaveformHistory(capacity = WAVEFORM_BAR_COUNT): number[] {
  const safeCap = Math.max(1, Math.floor(capacity));
  return new Array<number>(safeCap).fill(0);
}

/** Đẩy 1 mẫu mới vào cuối lịch sử (immutable, giới hạn cố định theo capacity) */
export function pushWaveformSample(
  history: readonly number[],
  sample: number,
  capacity = WAVEFORM_BAR_COUNT,
): number[] {
  const safeCap = Math.max(1, Math.floor(capacity));
  const clamped = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0;
  const trimmed =
    history.length >= safeCap
      ? history.slice(history.length - safeCap + 1)
      : [...new Array<number>(safeCap - 1 - history.length).fill(0), ...history];
  return [...trimmed, clamped];
}

/**
 * Chuyển lịch sử mẫu thực thành 25 thanh đối xứng từ tâm ra hai mép (phong cách Reference 01):
 * - Mẫu mới nhất nằm ở trung tâm, các mẫu gần hơn tỏa đều sang trái/phải.
 * - Mép ngoài giảm biên độ tự nhiên (taper) để tạo dáng thanh lịch như mockup.
 * - Khi im lặng (toàn bộ lịch sử = 0), toàn bộ thanh đều trả 0 (trạng thái tĩnh phẳng, không nhiễu giả).
 */
export function computeSymmetricWaveformBars(
  history: readonly number[],
  barCount = WAVEFORM_BAR_COUNT,
): number[] {
  const safeCount = Math.max(3, Math.floor(barCount));
  const center = (safeCount - 1) / 2;
  const maxDist = Math.max(1, center);
  const bars = new Array<number>(safeCount);

  for (let i = 0; i < safeCount; i++) {
    const dist = Math.abs(i - center);
    const sampleOffset = Math.round(dist);
    const histIdx = history.length - 1 - sampleOffset;
    const rawLevel = histIdx >= 0 && histIdx < history.length ? history[histIdx] : 0;
    const clamped = Number.isFinite(rawLevel) ? Math.max(0, Math.min(1, rawLevel)) : 0;

    // Taper nhẹ ở 2 mép ngoài (tâm = 1.0, rìa ngoài cùng = 0.28)
    const edgeFactor = 1 - 0.72 * Math.pow(dist / maxDist, 1.45);
    bars[i] = Math.max(0, Math.min(1, clamped * edgeFactor));
  }

  return bars;
}

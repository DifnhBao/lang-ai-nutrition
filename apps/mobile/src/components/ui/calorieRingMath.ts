/**
 * Pure deterministic math for CalorieRing (không import react-native để unit test trực tiếp).
 * Tách biệt hoàn toàn phần clamp hiển thị (clampedRatio 0..1) khỏi số liệu dinh dưỡng thực tế.
 */

export type CalorieRingStatus = 'unset' | 'empty' | 'progress' | 'complete' | 'over';

export interface CalorieRingState {
  status: CalorieRingStatus;
  consumed: number;
  target: number;
  /** Tỷ lệ thực (có thể > 1 khi vượt mục tiêu) */
  rawRatio: number;
  /** Tỷ lệ hiển thị đã clamp về [0, 1] chỉ dùng để vẽ cung tròn */
  clampedRatio: number;
  /** Phần trăm thực làm tròn nguyên (vd: 72, 110) */
  pct: number;
  /** Kcal còn thiếu (>= 0) */
  remaining: number;
  /** Kcal vượt mục tiêu (>= 0) */
  overBy: number;
}

export interface RingArcNode {
  key: number;
  /** Tọa độ tâm thực (float) dùng cho GPU translateX/translateY để tránh gợn pixel Yoga */
  cx: number;
  cy: number;
  width: number;
  height: number;
  angleDeg: number;
  color: string;
}

export function computeCalorieRingState(
  consumedInput: number | null | undefined,
  targetInput: number | null | undefined,
  overThresholdKcal = 80,
): CalorieRingState {
  const safeTarget =
    targetInput !== null &&
    targetInput !== undefined &&
    Number.isFinite(targetInput) &&
    targetInput > 0
      ? targetInput
      : 0;

  const safeConsumed =
    consumedInput !== null &&
    consumedInput !== undefined &&
    Number.isFinite(consumedInput) &&
    consumedInput > 0
      ? consumedInput
      : 0;

  if (safeTarget <= 0) {
    return {
      status: 'unset',
      consumed: Math.round(safeConsumed),
      target: 0,
      rawRatio: 0,
      clampedRatio: 0,
      pct: 0,
      remaining: 0,
      overBy: 0,
    };
  }

  const rawRatio = safeConsumed / safeTarget;
  const clampedRatio = Math.max(0, Math.min(1, rawRatio));
  const pct = Math.round(rawRatio * 100);
  const diff = Math.round(safeTarget - safeConsumed);
  const remaining = Math.max(0, diff);
  const overBy = Math.max(0, -diff);

  let status: CalorieRingStatus;
  if (safeConsumed <= 0) {
    status = 'empty';
  } else if (diff > 0) {
    status = 'progress';
  } else if (overBy > overThresholdKcal) {
    status = 'over';
  } else {
    status = 'complete';
  }

  return {
    status,
    consumed: Math.round(safeConsumed),
    target: Math.round(safeTarget),
    rawRatio,
    clampedRatio,
    pct,
    remaining,
    overBy,
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/** Nội suy mượt giữa 2 màu hex (#RRGGBB) theo t trong [0, 1] */
export function interpolateHexColor(startHex: string, endHex: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHexRgb(startHex);
  const [r2, g2, b2] = parseHexRgb(endHex);
  const r = r1 + (r2 - r1) * clamped;
  const g = g1 + (g2 - g1) * clamped;
  const b = b1 + (b2 - b1) * clamped;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`.toUpperCase();
}

/** Nội suy qua danh sách 2+ màu dừng (gradient stops) */
export function sampleGradientColor(stops: ReadonlyArray<string>, t: number): string {
  if (stops.length === 0) return '#214E39';
  if (stops.length === 1) return stops[0];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  return interpolateHexColor(stops[idx], stops[idx + 1], localT);
}

/**
 * Sinh các đoạn capsule tiếp tuyến + 2 đầu tròn chuẩn cho trạng thái đang tiến tới mục tiêu ('progress'):
 * - Trạng thái 'complete' (100%) và 'over' (> ngưỡng) dùng thẳng vòng border liền mạch (0 node)
 *   để loại bỏ hoàn toàn điểm nối sáng/tối ở 12 giờ và giảm tối đa số lượng View.
 * - Với 'progress' (0 < ratio < 1): dùng tọa độ tâm float cho GPU transform (tránh gợn pixel do Yoga làm tròn left/top)
 *   kết hợp đoạn capsule xoay tiếp tuyến ở giữa cung -> mép cong liền mịn không cần tăng số View.
 */
export function buildRingArcNodes(params: {
  size: number;
  strokeWidth: number;
  clampedRatio: number;
  status?: CalorieRingStatus;
  gradientStops: ReadonlyArray<string>;
}): RingArcNode[] {
  const {
    size,
    strokeWidth,
    clampedRatio,
    status = 'progress',
    gradientStops,
  } = params;

  if (
    status !== 'progress' ||
    clampedRatio <= 0 ||
    clampedRatio >= 1 ||
    size <= strokeWidth ||
    strokeWidth <= 0
  ) {
    return [];
  }

  const half = size / 2;
  const radius = half - strokeWidth / 2;
  const sweepRad = clampedRatio * Math.PI * 2;
  const arcLength = radius * sweepRad;

  // Khoảng bước vừa phải (~0.42 * strokeWidth) -> ~58 View ở 75%, ít hơn bản trước nhưng mịn hơn nhờ capsule tiếp tuyến
  const targetStep = Math.max(3.0, strokeWidth * 0.42);
  const rawSteps = Math.ceil(arcLength / targetStep);
  const steps = Math.max(2, Math.min(96, rawSteps));
  const actualStepArc = arcLength / steps;

  const nodes: RingArcNode[] = [];
  for (let i = 0; i <= steps; i++) {
    const progressOnArc = i / steps;
    const angle = progressOnArc * sweepRad;
    const cx = half + radius * Math.sin(angle);
    const cy = half - radius * Math.cos(angle);
    const isEndpoint = i === 0 || i === steps;

    // Đầu và cuối là hình tròn đúng đường kính strokeWidth (bo tròn chuẩn, không thò quá góc);
    // Các đoạn giữa là viên nang ngắn xoay tiếp tuyến lấp phẳng mép ngoài/trong của cung tròn.
    const nodeWidth = isEndpoint
      ? strokeWidth
      : strokeWidth + Math.min(actualStepArc * 0.85, strokeWidth * 0.5);

    const colorT = progressOnArc * clampedRatio;
    nodes.push({
      key: i,
      cx,
      cy,
      width: nodeWidth,
      height: strokeWidth,
      angleDeg: isEndpoint ? 0 : (angle * 180) / Math.PI,
      color: sampleGradientColor(gradientStops, colorT),
    });
  }

  return nodes;
}

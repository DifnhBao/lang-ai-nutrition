/**
 * Pure formatting & presentation helpers for LẠNG UI V2.
 * Không import react-native để có thể unit test trực tiếp bằng Node test runner.
 */

/** Định dạng số nguyên gọn theo dấu chấm nghìn kiểu Việt Nam (vd: 1.240) */
export function formatViNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}`;
}

/** Định dạng số thập phân theo dấu phẩy kiểu Việt Nam (vd: 70,0 hoặc 22,9) */
export function formatViDecimal(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const fixed = value.toFixed(fractionDigits);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

/** Định dạng ngày ngắn gọn theo giờ VN (vd: "T7, 28/11") — giữ tương thích V1 */
export function formatVietnamShortDate(now = new Date()): string {
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const dayLabel = days[vn.getUTCDay()] ?? '';
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  return `${dayLabel}, ${dd}/${mm}`;
}

/** Định dạng ngày đầy đủ kiểu Việt Nam cho Header Home V2 (vd: "Thứ Tư, 08 tháng 1") */
export function formatVietnamFullDate(now = new Date()): string {
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const days = [
    'Chủ Nhật',
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
  ];
  const dayLabel = days[vn.getUTCDay()] ?? '';
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const month = vn.getUTCMonth() + 1;
  return `${dayLabel}, ${dd} tháng ${month}`;
}

/**
 * Tính chỉ số BMI thuần túy từ cân nặng (kg) và chiều cao (cm).
 * Trả null nếu thiếu dữ liệu hoặc không hợp lệ — tuyệt đối không chẩn đoán sức khỏe (D04).
 */
export function calcBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined,
): number | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    heightCm === null ||
    heightCm === undefined
  ) {
    return null;
  }
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm)) return null;
  if (weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Number.isFinite(bmi) ? Math.round(bmi * 10) / 10 : null;
}

import type { TextStyle, ViewStyle } from 'react-native';

/**
 * LẠNG Design System Tokens — "Warm Clean Organic"
 * Tối ưu độ tương phản dịu mắt cho màn AMOLED Samsung S23 FE,
 * 100% React Native thuần (không phụ thuộc thư viện native).
 */
export const COLORS = {
  // Surfaces
  canvas: '#F5F6F3',
  surface: '#FFFFFF',
  surfaceSubtle: '#F3F4F1',
  border: '#E8ECE6',
  borderStrong: '#D5DBD2',

  // Typography
  ink: '#111827',
  inkSecondary: '#4B5563',
  inkMuted: '#6B7280',
  inkSubtle: '#9CA3AF',

  // Brand (Xanh lá mạ sâu)
  brand: '#16A34A',
  brandDark: '#15803D',
  brandSoft: '#ECFDF5',
  brandBorder: '#BBF7D0',

  // Semantic Macros (cố định toàn app)
  protein: '#2563EB',
  proteinSoft: '#EFF6FF',
  carb: '#D97706',
  carbSoft: '#FEF3C7',
  fat: '#E11D48',
  fatSoft: '#FFF1F2',

  // Status (tonal, không gây lo âu)
  amber: '#D97706',
  amberDark: '#92400E',
  amberSoft: '#FFFBEB',
  amberBorder: '#FDE68A',

  orange: '#EA580C',

  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
} as const;

export const RADII = {
  hero: 24,
  card: 16,
  control: 12,
  pill: 999,
} as const;

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
} as const;

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const CARD_SHADOW: ViewStyle = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.04,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

/** Định dạng số nguyên gọn theo dấu chấm nghìn kiểu Việt Nam (vd: 1.240) */
export function formatViNumber(value: number): string {
  const rounded = Math.round(value);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Định dạng ngày ngắn gọn theo giờ VN (vd: "T7, 28/11") */
export function formatVietnamShortDate(now = new Date()): string {
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const dayLabel = days[vn.getUTCDay()] ?? '';
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  return `${dayLabel}, ${dd}/${mm}`;
}

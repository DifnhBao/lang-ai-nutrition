import type { TextStyle, ViewStyle } from 'react-native';
import {
  calcBmi,
  formatViDecimal,
  formatVietnamFullDate,
  formatVietnamShortDate,
  formatViNumber,
} from './formatters';

/**
 * LẠNG Design System Tokens V2 — "Vietnamese Organic × Premium Lifestyle"
 * Tối ưu độ tương phản dịu mắt (WCAG AA/AAA) cho màn AMOLED Samsung Galaxy S23 FE,
 * 100% React Native thuần (không phụ thuộc thư viện native).
 *
 * Duy trì đầy đủ alias tương thích V1 trong giai đoạn chuyển đổi (Phase 1 -> Phase 7).
 */
export const COLORS = {
  // Brand Core V2
  forest: '#214E39',
  forestPressed: '#1A3F2E',
  forestMid: '#2F654A',
  sage: '#DCE8D2',
  sageSoft: '#EDF4E7',
  sageBorder: '#C3D8B5',
  lime: '#C6E58A',
  limeDeep: '#5F9642',
  sand: '#E9CBA7',
  sandSoft: '#F3E9D8',

  // Surfaces & Backgrounds V2
  canvas: '#F7F5EE',
  surface: '#FCFBF7',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#EFECE2',
  illustrationBg: '#F4F1E7',
  backdrop: 'rgba(20, 35, 25, 0.52)',

  // Borders & Dividers V2
  border: '#E5E1D5',
  borderStrong: '#CFCAB9',
  divider: '#EAE6DA',

  // Typography V2 (Deep Ink hierarchy — kiểm chứng tương phản trên nền Warm Ivory)
  ink: '#263D2E',
  inkSecondary: '#4A5F52',
  inkMuted: '#5D7064',
  inkSubtle: '#6D7E73',
  inkOnForest: '#FFFFFF',
  inkOnForestMuted: '#CBE0CE',

  // Brand Aliases (tương thích V1 — giữ nguyên key cho các màn hình chưa migrate)
  brand: '#214E39',
  brandDark: '#1A3F2E',
  brandSoft: '#EDF4E7',
  brandBorder: '#C3D8B5',

  // Semantic Macros (cố định toàn app — bất biến)
  protein: '#2563EB',
  proteinTrack: '#DBEAFE',
  proteinSoft: '#EFF6FF',
  carb: '#D97706',
  carbText: '#B45309',
  carbTrack: '#FDE68A',
  carbSoft: '#FEF3C7',
  fat: '#E11D48',
  fatTrack: '#FECDD3',
  fatSoft: '#FFF1F2',

  // Status & Feedback V2 (tonal, dịu mắt, giữ đầy đủ warning/error/disabled)
  warning: '#D97706',
  warningText: '#925203',
  warningSoft: '#FDF4E1',
  warningBorder: '#F2D399',
  overTarget: '#D95D24',
  overTargetSoft: '#FDECE3',

  danger: '#C83232',
  dangerSoft: '#FCEAEA',
  dangerBorder: '#F5C2C2',

  disabledBg: '#DDD9CE',
  disabledInk: '#85918A',

  // Status Aliases (tương thích V1)
  amber: '#D97706',
  amberDark: '#925203',
  amberSoft: '#FDF4E1',
  amberBorder: '#F2D399',
  orange: '#D95D24',
} as const;

export type ColorToken = keyof typeof COLORS;

export const RADII = {
  sheet: 28,
  hero: 22,
  card: 18,
  control: 14,
  chip: 12,
  pill: 999,
} as const;

export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const BORDER_WIDTH = {
  hairline: 1,
  focused: 1.5,
} as const;

export const TOUCH_TARGET = {
  min: 44,
  buttonLg: 52,
  buttonMd: 46,
  buttonSm: 40,
  captureBar: 56,
} as const;

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const SHADOWS: Record<'card' | 'elevated' | 'cta' | 'sheet', ViewStyle> = {
  card: {
    // Ưu tiên viền mảnh + nền kem sáng, triệt tiêu quầng bóng xám Android trên card thường
    shadowColor: '#214E39',
    shadowOpacity: 0.02,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 0,
  },
  elevated: {
    shadowColor: '#214E39',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cta: {
    shadowColor: '#214E39',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  sheet: {
    shadowColor: '#13271B',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
};

/** Alias tương thích V1 */
export const CARD_SHADOW: ViewStyle = SHADOWS.card;

export {
  calcBmi,
  formatViDecimal,
  formatVietnamFullDate,
  formatVietnamShortDate,
  formatViNumber,
};

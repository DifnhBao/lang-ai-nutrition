import type { TextStyle } from 'react-native';
import { COLORS, TABULAR_NUMS } from './tokens';

/**
 * Hệ thống phân cấp chữ V2 cho LẠNG:
 * - Tối ưu đọc tiếng Việt có dấu nhiều tầng (lineHeight >= 1.28x tiêu đề, >= 1.38x thân chữ)
 * - Dùng TABULAR_NUMS cho mọi số đo dinh dưỡng
 * - Khống chế maxFontSizeMultiplier hợp lý để tránh vỡ vòng tròn / nút bấm khi phóng to font hệ thống
 */
export const FONT_SCALE_CAPS = {
  tight: 1.15,
  control: 1.25,
  body: 1.35,
} as const;

export const TYPOGRAPHY: Record<
  | 'heroMetric'
  | 'displayNumber'
  | 'screenTitle'
  | 'sheetTitle'
  | 'sectionTitle'
  | 'cardTitle'
  | 'bodyStrong'
  | 'body'
  | 'captionStrong'
  | 'caption'
  | 'micro'
  | 'buttonLg'
  | 'buttonMd'
  | 'buttonSm',
  TextStyle
> = {
  heroMetric: {
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 38,
    letterSpacing: -0.8,
    color: COLORS.ink,
    ...TABULAR_NUMS,
  },
  displayNumber: {
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
    letterSpacing: -0.5,
    color: COLORS.ink,
    ...TABULAR_NUMS,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.4,
    color: COLORS.ink,
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 25,
    letterSpacing: -0.2,
    color: COLORS.ink,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
    letterSpacing: -0.1,
    color: COLORS.ink,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    color: COLORS.ink,
  },
  bodyStrong: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    color: COLORS.ink,
  },
  body: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: COLORS.inkSecondary,
  },
  captionStrong: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  micro: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    letterSpacing: 0.1,
    color: COLORS.inkMuted,
  },
  buttonLg: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: 0.1,
    color: COLORS.inkOnForest,
  },
  buttonMd: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
    color: COLORS.ink,
  },
  buttonSm: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.ink,
  },
};

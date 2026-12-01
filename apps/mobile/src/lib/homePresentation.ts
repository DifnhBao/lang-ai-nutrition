/**
 * Pure presentation view-model helpers for Home Screen V2 (Phase 3).
 *
 * Nguyên tắc:
 * - Không import react-native để unit test trực tiếp bằng `node --test`.
 * - Chỉ tạo view-model phục vụ hiển thị; KHÔNG thay đổi dữ liệu dinh dưỡng nguồn,
 *   công thức tính macro hay ngưỡng vượt mục tiêu (+80 kcal).
 */
import type { AvailableIllustrationId } from '../assets/illustrationResolver';
import type {
  FoodSource,
  FoodState,
  ItemFlag,
  MealSlot,
} from '../shared/schemas/domain';

export const DEFAULT_OVER_TARGET_KCAL = 80;

export type DaySummaryStatus = 'unset' | 'empty' | 'progress' | 'complete' | 'over';

export interface DaySummaryTotalsLike {
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
}

export interface DaySummaryTargetProfileLike {
  target_kcal: number;
  target_protein_g: number;
  target_carb_g: number;
  target_fat_g: number;
}

export interface DaySummaryMacroViewModel {
  kind: 'protein' | 'carb' | 'fat';
  label: string;
  current: number;
  target: number;
  valueText: string;
}

export interface DaySummaryViewModel {
  hasTarget: boolean;
  status: DaySummaryStatus;
  consumedKcal: number;
  targetKcal: number;
  remainingKcal: number;
  overByKcal: number;
  pct: number;
  ringDisplayMode: 'remaining' | 'eaten';
  isOverTarget: boolean;
  rightHeading: string;
  rightPrimaryValue: string;
  rightTargetSuffix: string;
  macros: readonly [
    DaySummaryMacroViewModel,
    DaySummaryMacroViewModel,
    DaySummaryMacroViewModel,
  ];
}

export interface MealLogItemLike {
  id: string;
  pot_id?: string | null;
  display_name: string;
  state: FoodState;
  grams?: number | null;
  portion_fraction?: number | null;
  kcal: number;
  source: FoodSource;
  flags: readonly ItemFlag[];
}

export interface MealLogLike {
  id: string;
  eaten_at: string;
  meal_slot?: MealSlot | null;
  total_kcal: number;
  total_protein_g: number;
  total_carb_g: number;
  total_fat_g: number;
  meal_log_items: readonly MealLogItemLike[];
}

export interface MealCardPresentation {
  slotLabel: string;
  timeLabel: string;
  /** Chuỗi tóm tắt đầy đủ dùng cho accessibility & kiểm thử */
  itemSummary: string;
  /** Phần tên các món hiển thị (tối đa 2 món đầu), tách riêng khỏi +N món để không cắt mất +N món */
  itemSummaryNames: string;
  /** Nhãn "+N món" khi bữa có >= 3 món (null nếu <= 2 món) */
  extraItemsLabel: string | null;
  kcalText: string;
  assetId: AvailableIllustrationId;
  /** Hiển thị huy hiệu số món cho bữa >= 2 món để không gây hiểu nhầm bữa chỉ có 1 món */
  itemCountBadge: number | null;
  hasAiEstimate: boolean;
  macroLine: string;
}

function safeNonNegative(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function formatViInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}`;
}

function formatVietnamTimePure(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const mm = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Bữa sáng',
  lunch: 'Bữa trưa',
  dinner: 'Bữa tối',
  snack: 'Bữa phụ',
};

/**
 * Tính view-model hiển thị cho Hero & DaySummary.
 * - KHÔNG tạo mục tiêu mặc định giả (2.500 kcal) khi profile === null hoặc target_kcal <= 0.
 * - Đồng bộ 100% ngữ nghĩa giữa con số hiển thị và thanh tiến độ (đã nạp / mục tiêu).
 * - Bảo toàn ngưỡng nghiệp vụ vượt mục tiêu +80 kcal hiện có.
 */
export function computeDaySummaryViewModel(params: {
  profile: DaySummaryTargetProfileLike | null | undefined;
  totals: DaySummaryTotalsLike | null | undefined;
  showEatenMode: boolean;
  hasProfileError?: boolean;
  overThresholdKcal?: number;
}): DaySummaryViewModel {
  const {
    profile,
    totals,
    showEatenMode,
    hasProfileError = false,
    overThresholdKcal = DEFAULT_OVER_TARGET_KCAL,
  } = params;

  const targetKcal = profile ? Math.round(safeNonNegative(profile.target_kcal)) : 0;
  const targetProtein = profile ? Math.round(safeNonNegative(profile.target_protein_g)) : 0;
  const targetCarb = profile ? Math.round(safeNonNegative(profile.target_carb_g)) : 0;
  const targetFat = profile ? Math.round(safeNonNegative(profile.target_fat_g)) : 0;

  const consumedKcal = Math.round(safeNonNegative(totals?.kcal));
  const consumedProtein = Math.round(safeNonNegative(totals?.protein_g));
  const consumedCarb = Math.round(safeNonNegative(totals?.carb_g));
  const consumedFat = Math.round(safeNonNegative(totals?.fat_g));

  const hasTarget = targetKcal > 0;
  const diff = hasTarget ? targetKcal - consumedKcal : 0;
  const remainingKcal = hasTarget ? Math.max(0, diff) : 0;
  const overByKcal = hasTarget ? Math.max(0, -diff) : 0;
  const pct = hasTarget ? Math.round((consumedKcal / targetKcal) * 100) : 0;

  let status: DaySummaryStatus;
  if (!hasTarget) {
    status = 'unset';
  } else if (consumedKcal <= 0) {
    status = 'empty';
  } else if (diff > 0) {
    status = 'progress';
  } else if (overByKcal > overThresholdKcal) {
    status = 'over';
  } else {
    status = 'complete';
  }

  const ringDisplayMode: 'remaining' | 'eaten' =
    showEatenMode && hasTarget ? 'eaten' : 'remaining';

  let rightHeading: string;
  let rightPrimaryValue: string;
  let rightTargetSuffix: string;

  const unsetSuffix = hasProfileError
    ? 'kcal · Không tải được mục tiêu'
    : 'kcal · Chưa đặt mục tiêu';

  if (!showEatenMode) {
    // Chế độ mặc định (khớp Reference 01):
    // Vòng trái hiển thị "Còn lại" (hoặc Đủ / Vượt), cột phải hiển thị "Đã nạp" kèm thanh tiến độ đã nạp/mục tiêu.
    rightHeading = 'Đã nạp';
    rightPrimaryValue = formatViInt(consumedKcal);
    rightTargetSuffix = hasTarget
      ? `/ ${formatViInt(targetKcal)} kcal`
      : unsetSuffix;
  } else {
    // Chế độ chạm đổi góc nhìn:
    // Vòng trái hiển thị "Đã nạp", cột phải hiển thị phần còn lại / trạng thái mục tiêu & chi tiết current/target trên từng macro.
    if (!hasTarget) {
      rightHeading = 'Đã nạp';
      rightPrimaryValue = formatViInt(consumedKcal);
      rightTargetSuffix = unsetSuffix;
    } else if (status === 'over') {
      rightHeading = 'Vượt mục tiêu';
      rightPrimaryValue = `+${formatViInt(overByKcal)}`;
      rightTargetSuffix = `kcal · ${pct}%`;
    } else if (status === 'complete') {
      rightHeading = 'Đạt mục tiêu';
      rightPrimaryValue = 'Đủ';
      rightTargetSuffix = `/ ${formatViInt(targetKcal)} kcal · ${pct}%`;
    } else {
      rightHeading = 'Còn thiếu';
      rightPrimaryValue = formatViInt(remainingKcal);
      rightTargetSuffix = `kcal · ${pct}%`;
    }
  }

  const formatMacroValue = (current: number, target: number): string => {
    if (showEatenMode && target > 0) {
      return `${formatViInt(current)}/${formatViInt(target)}g`;
    }
    return `${formatViInt(current)} g`;
  };

  const macros: readonly [
    DaySummaryMacroViewModel,
    DaySummaryMacroViewModel,
    DaySummaryMacroViewModel,
  ] = [
    {
      kind: 'protein',
      label: 'Đạm',
      current: consumedProtein,
      target: targetProtein,
      valueText: formatMacroValue(consumedProtein, targetProtein),
    },
    {
      kind: 'carb',
      label: 'Tinh bột',
      current: consumedCarb,
      target: targetCarb,
      valueText: formatMacroValue(consumedCarb, targetCarb),
    },
    {
      kind: 'fat',
      label: 'Chất béo',
      current: consumedFat,
      target: targetFat,
      valueText: formatMacroValue(consumedFat, targetFat),
    },
  ];

  return {
    hasTarget,
    status,
    consumedKcal,
    targetKcal,
    remainingKcal,
    overByKcal,
    pct,
    ringDisplayMode,
    isOverTarget: status === 'over',
    rightHeading,
    rightPrimaryValue,
    rightTargetSuffix,
    macros,
  };
}

/**
 * Xây dựng dữ liệu hiển thị cho mỗi thẻ Nhật ký bữa ăn từ dữ liệu thực tế `meal_log_items`.
 * - Không bao giờ suy đoán tên món từ tổng kcal hoặc macro.
 * - Với bữa nhiều món: chỉ dùng hình món chính nếu là món hoàn chỉnh/Nồi (kèm huy hiệu số món),
 *   còn lại dùng fallback bát cơm trung tính kèm huy hiệu số món để không gây hiểu nhầm bữa chỉ có 1 món.
 */
export function buildMealCardPresentation(
  meal: MealLogLike,
  resolveItemAsset: (item: MealLogItemLike) => AvailableIllustrationId,
): MealCardPresentation {
  const slotLabel = meal.meal_slot ? MEAL_SLOT_LABELS[meal.meal_slot] : 'Bữa ăn';
  const timeLabel = formatVietnamTimePure(meal.eaten_at);
  const items = meal.meal_log_items ?? [];

  const validNames = items
    .map((it) => it.display_name.trim())
    .filter((name) => name.length > 0);

  let itemSummary: string;
  let itemSummaryNames: string;
  let extraItemsLabel: string | null = null;

  if (validNames.length === 0) {
    itemSummary = 'Chưa có chi tiết món';
    itemSummaryNames = itemSummary;
  } else if (validNames.length === 1) {
    itemSummary = validNames[0];
    itemSummaryNames = validNames[0];
  } else if (validNames.length === 2) {
    itemSummary = `${validNames[0]}, ${validNames[1]}`;
    itemSummaryNames = itemSummary;
  } else {
    itemSummaryNames = `${validNames[0]}, ${validNames[1]}`;
    extraItemsLabel = `+${validNames.length - 2} món`;
    itemSummary = `${itemSummaryNames} ${extraItemsLabel}`;
  }

  let assetId: AvailableIllustrationId = 'fallback_meal_bowl';
  let itemCountBadge: number | null = null;

  if (items.length === 1) {
    assetId = resolveItemAsset(items[0]);
  } else if (items.length > 1) {
    itemCountBadge = items.length;
    // Tìm món chính hoàn chỉnh (dish_* hoặc pot_*) có kcal cao nhất; nếu chỉ là nhiều nguyên liệu rời -> fallback_meal_bowl
    let bestPrimaryAsset: AvailableIllustrationId | null = null;
    let bestPrimaryKcal = -1;

    for (const item of items) {
      const candidate = resolveItemAsset(item);
      const isCompleteDishOrPot =
        Boolean(item.pot_id) ||
        candidate.startsWith('dish_') ||
        candidate.startsWith('pot_');

      if (isCompleteDishOrPot && candidate !== 'fallback_meal_bowl') {
        const itemKcal = safeNonNegative(item.kcal);
        if (itemKcal > bestPrimaryKcal) {
          bestPrimaryKcal = itemKcal;
          bestPrimaryAsset = candidate;
        }
      }
    }

    assetId = bestPrimaryAsset ?? 'fallback_meal_bowl';
  }

  const hasAiEstimate = items.some(
    (it) => it.source === 'ai_estimate' || it.flags.includes('ai_estimate'),
  );

  const macroLine = `Đạm ${formatViInt(safeNonNegative(meal.total_protein_g))}g · Tinh bột ${formatViInt(safeNonNegative(meal.total_carb_g))}g · Chất béo ${formatViInt(safeNonNegative(meal.total_fat_g))}g`;

  return {
    slotLabel,
    timeLabel,
    itemSummary,
    itemSummaryNames,
    extraItemsLabel,
    kcalText: `${formatViInt(safeNonNegative(meal.total_kcal))} kcal`,
    assetId,
    itemCountBadge,
    hasAiEstimate,
    macroLine,
  };
}

/** Định dạng khẩu phần chi tiết cho từng dòng món trong Accordion Nhật ký */
export function formatMealItemPortion(item: Pick<MealLogItemLike, 'grams' | 'portion_fraction'>): string {
  if (item.grams !== null && item.grams !== undefined && Number.isFinite(item.grams) && item.grams > 0) {
    return `${formatViInt(item.grams)}g`;
  }
  if (
    item.portion_fraction !== null &&
    item.portion_fraction !== undefined &&
    Number.isFinite(item.portion_fraction) &&
    item.portion_fraction > 0
  ) {
    return `${Math.round(item.portion_fraction * 100)}% nồi`;
  }
  return '';
}

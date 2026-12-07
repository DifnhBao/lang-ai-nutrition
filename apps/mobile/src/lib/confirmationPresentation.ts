/**
 * Pure presentation view-model helpers for AI Confirmation V2 (Phase 5).
 *
 * Nguyên tắc:
 * - Không import react-native để unit test trực tiếp bằng `node --test`.
 * - Chỉ phục vụ trình bày, định dạng, gom nhóm hiển thị và trạng thái tương tác UI.
 * - KHÔNG thay đổi công thức dinh dưỡng (`nutrition.ts`) hay logic nghiệp vụ (`confirmation.ts`).
 */
import type { FoodSource, FoodState, ItemFlag } from '../shared/schemas/domain';
import type { FoodCandidate, NutritionMacros, ParseIntent } from '../shared/schemas/parse';
import type { AvailableIllustrationId } from '../assets/illustrationResolver';

export function getPantryHint(row: {
  potId: string | null;
  isOilSuggestion: boolean;
  selectedFoodId: string | null;
  candidates: ReadonlyArray<Pick<FoodCandidate, 'food_id' | 'in_pantry'>>;
}): string | null {
  if (row.potId || row.isOilSuggestion) return null;
  if (row.candidates.some((item) => item.food_id === row.selectedFoodId && item.in_pantry)) {
    return 'Trong Tủ đồ';
  }
  return row.candidates.slice(0, 3).some((item) => item.in_pantry) ? 'Có gợi ý trong Tủ đồ' : null;
}

export type ConfirmationMode = 'skeleton' | 'meal' | 'eat_from_pot' | 'cook';

export interface ConfirmationHeaderCopy {
  mode: ConfirmationMode;
  title: string;
  subtitle: string;
  modeTag: string | null;
  primaryCtaLabel: string;
}

export interface ConfirmationItemLike {
  localId: string;
  display_name: string;
  grams: number;
  state: FoodState;
  potId: string | null;
  portionFraction: number | null;
  potTotalCookedGrams: number | null;
  decomposedFrom: string | null;
  isOilSuggestion: boolean;
  source: FoodSource;
  flags: readonly ItemFlag[];
  nutrition: NutritionMacros;
}

export type ConfirmationDisplayBlock<T extends ConfirmationItemLike> =
  | { kind: 'single_group'; rows: T[] }
  | { kind: 'decomposed_group'; dishName: string; rows: T[] };

export interface MacroEnergyShareItem {
  kind: 'protein' | 'carb' | 'fat';
  label: string;
  shortLabel: string;
  grams: number;
  gramsText: string;
  energyKcal: number;
  sharePct: number;
  accessibilityLabel: string;
}

export interface ConfirmationNutritionSummaryVM {
  totalKcal: number;
  totalKcalText: string;
  macroEnergyTotal: number;
  hasEnergyBreakdown: boolean;
  compactLine: string;
  macros: readonly [
    MacroEnergyShareItem,
    MacroEnergyShareItem,
    MacroEnergyShareItem,
  ];
}

export interface QuickStepperPresentation {
  mode: 'grams' | 'pot_grams' | 'pot_fraction';
  valueLabel: string;
  stepDelta: number;
  minValue: number;
  decrementA11y: string;
  incrementA11y: string;
}

export interface ExpandAllButtonState {
  visible: boolean;
  allExpanded: boolean;
  label: string;
  nextAction: 'expand_all' | 'collapse_all';
}

function safeNonNegative(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

export function formatViIntPure(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}`;
}

/**
 * Định dạng gọn tỷ lệ phần Nồi cho stepper / tóm tắt (đồng nhất với `formatPotFractionLabel`).
 */
export function formatPotFractionCompact(fraction: number | null): string {
  if (!fraction || !Number.isFinite(fraction) || fraction <= 0) return '0%';
  if (Math.abs(fraction - 0.5) < 0.01) return '1/2';
  if (Math.abs(fraction - 1 / 3) < 0.01) return '1/3';
  if (Math.abs(fraction - 2 / 3) < 0.01) return '2/3';
  if (Math.abs(fraction - 0.25) < 0.01) return '1/4';
  if (Math.abs(fraction - 0.75) < 0.01) return '3/4';
  if (Math.abs(fraction - 0.2) < 0.01) return '1/5';
  return `${Math.round(fraction * 100)}%`;
}

/**
 * Tiêu đề, phụ đề, nhãn ngữ cảnh và nhãn nút CTA chính theo từng intent / trạng thái thật.
 */
export function buildConfirmationHeaderCopy(params: {
  isSkeleton: boolean;
  inputKind: 'text' | 'audio';
  intent: ParseIntent | null | undefined;
  hasPotItem: boolean;
}): ConfirmationHeaderCopy {
  const { isSkeleton, inputKind, intent, hasPotItem } = params;

  if (isSkeleton) {
    return {
      mode: 'skeleton',
      title: inputKind === 'audio' ? 'Đang nghe & phân tích...' : 'Đang phân tích...',
      subtitle: 'Đang bóc tách món ăn và tra bảng dinh dưỡng.',
      modeTag: null,
      primaryCtaLabel: 'Xác nhận bữa ăn',
    };
  }

  if (intent === 'cook') {
    return {
      mode: 'cook',
      title: 'Tạo Nồi mới',
      subtitle: 'Kiểm tra nguyên liệu sống và lượng dầu trước khi lưu.',
      modeTag: 'Nấu mẻ',
      primaryCtaLabel: 'Tạo Nồi mới',
    };
  }

  if (hasPotItem || intent === 'eat_from_pot') {
    return {
      mode: 'eat_from_pot',
      title: 'Đã phân tích bữa ăn',
      subtitle: 'Kiểm tra phần ăn từ Nồi và các món đi kèm trước khi lưu.',
      modeTag: 'Ăn từ Nồi',
      primaryCtaLabel: 'Xác nhận bữa ăn',
    };
  }

  return {
    mode: 'meal',
    title: 'Đã phân tích bữa ăn',
    subtitle: 'Kiểm tra và điều chỉnh thông tin trước khi lưu.',
    modeTag: null,
    primaryCtaLabel: 'Xác nhận bữa ăn',
  };
}

/**
 * Ánh xạ nguồn dữ liệu thực phẩm sang tiếng Việt đời thường,
 * không lộ thuật ngữ nội bộ (`vn_fct`, `usda`), vẫn giữ phân biệt rõ 4 nhóm nguồn.
 */
export function formatFoodSourceLabel(
  source: FoodSource,
  options?: { isPotRow?: boolean; isOilSuggestion?: boolean },
): string {
  if (options?.isPotRow) {
    return 'Nguồn: Nồi của bạn';
  }
  switch (source) {
    case 'vn_fct':
    case 'usda':
      return options?.isOilSuggestion
        ? 'Nguồn: Cơ sở dữ liệu dinh dưỡng (gợi ý)'
        : 'Nguồn: Cơ sở dữ liệu dinh dưỡng';
    case 'label':
      return 'Nguồn: Nhãn sản phẩm';
    case 'user':
      return 'Nguồn: Món riêng của bạn';
    case 'ai_estimate':
      return 'Nguồn: AI ước tính (nên kiểm tra lại)';
    default:
      return 'Nguồn: Cơ sở dữ liệu dinh dưỡng';
  }
}

/**
 * View-model cho thẻ Tổng dinh dưỡng (D16):
 * - Tổng kcal chính LUÔN lấy từ `totals.kcal` (tính từ `sumNutrition`), KHÔNG ghi đè bằng 4-4-9.
 * - Thanh tiến độ hiển thị tỷ trọng năng lượng thật của 3 macro trong chính bữa ăn / Nồi hiện tại.
 * - An toàn với tổng = 0, NaN hoặc Infinity (không sinh NaN/Infinity).
 */
export function buildConfirmationNutritionSummary(
  totals: NutritionMacros | null | undefined,
): ConfirmationNutritionSummaryVM {
  const totalKcal = safeNonNegative(totals?.kcal);
  const proteinG = safeNonNegative(totals?.protein_g);
  const carbG = safeNonNegative(totals?.carb_g);
  const fatG = safeNonNegative(totals?.fat_g);

  const proteinEnergy = proteinG * 4;
  const carbEnergy = carbG * 4;
  const fatEnergy = fatG * 9;
  const macroEnergyTotal = proteinEnergy + carbEnergy + fatEnergy;
  const hasEnergyBreakdown = Number.isFinite(macroEnergyTotal) && macroEnergyTotal > 0;

  const pctFor = (energy: number): number => {
    if (!hasEnergyBreakdown) return 0;
    const raw = (energy / macroEnergyTotal) * 100;
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.min(100, Math.round(raw)));
  };

  const pRound = Math.round(proteinG);
  const cRound = Math.round(carbG);
  const fRound = Math.round(fatG);

  const pPct = pctFor(proteinEnergy);
  const cPct = pctFor(carbEnergy);
  const fPct = pctFor(fatEnergy);

  const totalKcalText = formatViIntPure(totalKcal);

  return {
    totalKcal,
    totalKcalText,
    macroEnergyTotal: hasEnergyBreakdown ? macroEnergyTotal : 0,
    hasEnergyBreakdown,
    compactLine: `${totalKcalText} kcal · Đạm ${pRound}g · TB ${cRound}g · Béo ${fRound}g`,
    macros: [
      {
        kind: 'protein',
        label: 'Đạm',
        shortLabel: 'Đạm',
        grams: proteinG,
        gramsText: `${pRound} g`,
        energyKcal: proteinEnergy,
        sharePct: pPct,
        accessibilityLabel: hasEnergyBreakdown
          ? `Đạm ${pRound} gam, chiếm ${pPct}% tỷ trọng năng lượng`
          : `Đạm ${pRound} gam`,
      },
      {
        kind: 'carb',
        label: 'Tinh bột',
        shortLabel: 'TB',
        grams: carbG,
        gramsText: `${cRound} g`,
        energyKcal: carbEnergy,
        sharePct: cPct,
        accessibilityLabel: hasEnergyBreakdown
          ? `Tinh bột ${cRound} gam, chiếm ${cPct}% tỷ trọng năng lượng`
          : `Tinh bột ${cRound} gam`,
      },
      {
        kind: 'fat',
        label: 'Chất béo',
        shortLabel: 'Béo',
        grams: fatG,
        gramsText: `${fRound} g`,
        energyKcal: fatEnergy,
        sharePct: fPct,
        accessibilityLabel: hasEnergyBreakdown
          ? `Chất béo ${fRound} gam, chiếm ${fPct}% tỷ trọng năng lượng`
          : `Chất béo ${fRound} gam`,
      },
    ],
  };
}

/**
 * Cấu hình hiển thị stepper nhanh trên mặt gọn từng dòng (D18),
 * giữ nguyên 100% quy tắc bước chỉnh & giá trị tối thiểu hiện hành.
 */
export function buildQuickStepperPresentation(
  row: Pick<
    ConfirmationItemLike,
    'display_name' | 'grams' | 'potId' | 'portionFraction' | 'potTotalCookedGrams' | 'isOilSuggestion'
  >,
): QuickStepperPresentation {
  const isPotRow = row.potId !== null;
  const safeGrams = Math.round(safeNonNegative(row.grams));

  if (isPotRow) {
    if (row.potTotalCookedGrams && row.potTotalCookedGrams > 0) {
      return {
        mode: 'pot_grams',
        valueLabel: `${safeGrams}g`,
        stepDelta: 50,
        minValue: 10,
        decrementA11y: `Giảm 50 gam cho ${row.display_name}`,
        incrementA11y: `Tăng 50 gam cho ${row.display_name}`,
      };
    }

    return {
      mode: 'pot_fraction',
      valueLabel: formatPotFractionCompact(row.portionFraction),
      stepDelta: 5,
      minValue: 5,
      decrementA11y: `Giảm 5% nồi cho ${row.display_name}`,
      incrementA11y: `Tăng 5% nồi cho ${row.display_name}`,
    };
  }

  if (row.isOilSuggestion) {
    return {
      mode: 'grams',
      valueLabel: `${safeGrams}g`,
      stepDelta: 5,
      minValue: 1,
      decrementA11y: `Giảm 5 gam cho ${row.display_name}`,
      incrementA11y: `Tăng 5 gam cho ${row.display_name}`,
    };
  }

  return {
    mode: 'grams',
    valueLabel: `${safeGrams}g`,
    stepDelta: 50,
    minValue: 10,
    decrementA11y: `Giảm 50 gam cho ${row.display_name}`,
    incrementA11y: `Tăng 50 gam cho ${row.display_name}`,
  };
}

/**
 * Gom các dòng thường liên tiếp vào 1 SurfaceCard (giống Reference 01) và tách riêng nhóm phân rã món ghép.
 * Bảo toàn thứ tự xuất hiện của từng nhóm/món.
 */
export function buildConfirmationDisplayBlocks<T extends ConfirmationItemLike>(
  items: ReadonlyArray<T>,
): ConfirmationDisplayBlock<T>[] {
  const blocks: ConfirmationDisplayBlock<T>[] = [];
  const groupByDish = new Map<string, Extract<ConfirmationDisplayBlock<T>, { kind: 'decomposed_group' }>>();

  for (const row of items) {
    const dish = row.flags.includes('decomposed') ? row.decomposedFrom : null;
    if (dish && dish.trim().length > 0) {
      const key = dish.trim().toLowerCase();
      let group = groupByDish.get(key);
      if (!group) {
        group = { kind: 'decomposed_group', dishName: dish, rows: [] };
        groupByDish.set(key, group);
        blocks.push(group);
      }
      group.rows.push(row);
    } else {
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock && lastBlock.kind === 'single_group') {
        lastBlock.rows.push(row);
      } else {
        blocks.push({ kind: 'single_group', rows: [row] });
      }
    }
  }

  return blocks;
}

/**
 * Trạng thái nút phụ "Chỉnh chi tiết" / "Thu gọn chi tiết" (D15):
 * - Ẩn khi skeleton, danh sách rỗng hoặc bàn phím đang mở.
 * - Khi tất cả các dòng đang mở -> "Thu gọn chi tiết" (`collapse_all`).
 * - Khi đóng hết hoặc chỉ mở một phần -> "Chỉnh chi tiết" (`expand_all`).
 */
export function computeExpandAllButtonState(params: {
  itemIds: ReadonlyArray<string>;
  expandedRows: Readonly<Record<string, boolean>>;
  isSkeleton: boolean;
  keyboardOpen: boolean;
}): ExpandAllButtonState {
  const { itemIds, expandedRows, isSkeleton, keyboardOpen } = params;
  if (isSkeleton || keyboardOpen || itemIds.length === 0) {
    return {
      visible: false,
      allExpanded: false,
      label: 'Chỉnh chi tiết',
      nextAction: 'expand_all',
    };
  }

  const allExpanded = itemIds.every((id) => Boolean(expandedRows[id]));
  return {
    visible: true,
    allExpanded,
    label: allExpanded ? 'Thu gọn chi tiết' : 'Chỉnh chi tiết',
    nextAction: allExpanded ? 'collapse_all' : 'expand_all',
  };
}

/**
 * Sinh map `expandedRows` tiếp theo khi người dùng bấm nút "Chỉnh chi tiết" / "Thu gọn chi tiết".
 */
export function buildNextExpandedRowsForToggleAll(
  itemIds: ReadonlyArray<string>,
  expandedRows: Readonly<Record<string, boolean>>,
): Record<string, boolean> {
  const allExpanded = itemIds.length > 0 && itemIds.every((id) => Boolean(expandedRows[id]));
  if (allExpanded) {
    return {};
  }
  const next: Record<string, boolean> = {};
  for (const id of itemIds) {
    next[id] = true;
  }
  return next;
}

/**
 * Tạo map `expandedRows` mặc định khi nhận kết quả `/parse` mới:
 * Chỉ tự mở các dòng có cờ `low_confidence` hoặc `ai_estimate` (Progressive Disclosure).
 */
export function buildInitialExpandedRows(
  items: ReadonlyArray<Pick<ConfirmationItemLike, 'localId' | 'flags'>>,
): Record<string, boolean> {
  const autoExpand: Record<string, boolean> = {};
  for (const row of items) {
    if (row.flags.includes('low_confidence') || row.flags.includes('ai_estimate')) {
      autoExpand[row.localId] = true;
    }
  }
  return autoExpand;
}

/**
 * Guard tương tác UI chống double-submit và khóa thao tác khi đang lưu (`saving`) hoặc đang đợi phản hồi đồng bộ.
 */
export function evaluateConfirmationSubmitAction(params: {
  saving: boolean;
  syncLocked: boolean;
  itemCount: number;
}): { allowed: boolean; reason: 'ok' | 'busy' | 'empty' } {
  if (params.saving || params.syncLocked) {
    return { allowed: false, reason: 'busy' };
  }
  if (params.itemCount <= 0) {
    return { allowed: false, reason: 'empty' };
  }
  return { allowed: true, reason: 'ok' };
}

/**
 * Quyết định cập nhật / giữ snapshot cho phiên Confirmation:
 * - Khi `visible === false`: giữ nguyên snapshot đang hiển thị trong 190ms animation đóng (tránh flash empty state).
 * - Khi `visible === true` và có `parseResult` mới (khác tham chiếu trước đó): reset và nạp phiên mới.
 * - Khi `visible === true`, `loading === true` và chưa có `parseResult`: chuyển sang skeleton sạch.
 */
export function resolveConfirmationSessionUpdate<T>(params: {
  visible: boolean;
  loading: boolean;
  parseResult: T | null;
  lastAppliedParse: T | null;
}): 'keep_snapshot' | 'apply_parse' | 'enter_skeleton' | 'noop' {
  if (!params.visible) {
    return 'keep_snapshot';
  }
  if (params.parseResult !== null) {
    return params.parseResult !== params.lastAppliedParse ? 'apply_parse' : 'noop';
  }
  if (params.loading) {
    return 'enter_skeleton';
  }
  return 'noop';
}

/**
 * V02 — Nhãn đếm số lượng thực phẩm / nguyên liệu hiển thị ngay trước danh sách.
 * - Không hiển thị khi đang skeleton hoặc danh sách rỗng.
 * - Dùng `items.length` (mỗi dòng nguyên liệu tính đúng 1 lần, không đếm trùng nhóm phân rã).
 */
export function buildConfirmationItemCountLabel(params: {
  itemCount: number;
  isCookMode: boolean;
  isSkeleton: boolean;
}): string | null {
  if (params.isSkeleton || !Number.isFinite(params.itemCount) || params.itemCount <= 0) {
    return null;
  }
  const safeCount = Math.floor(params.itemCount);
  const prefix = params.isCookMode ? 'Nguyên liệu' : 'Thực phẩm';
  return `${prefix} — ${safeCount} món`;
}

function normalizeForPairCheck(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsWholePhrase(norm: string, phrases: readonly string[]): boolean {
  if (!norm) return false;
  const padded = ` ${norm} `;
  return phrases.some((p) => padded.includes(` ${p} `));
}

export interface ConfirmationIllustrationResolvers {
  resolveFood: (query: {
    name: string | null | undefined;
    state: FoodState;
    source: FoodSource;
  }) => AvailableIllustrationId;
  resolvePot: (name: string | null | undefined) => AvailableIllustrationId;
}

/**
 * V03 — Chọn hình minh họa nhất quán với trạng thái Sống/Chín người dùng đang chọn trong Confirmation:
 * - Không sửa `illustrationResolver.ts` toàn cục hay `display_name` nghiệp vụ.
 * - Dựa trên kết quả đã qua toàn bộ Composite Dish Guard, Pot resolver, Label & D11 của `illustrationResolver.ts`,
 *   chỉ điều chỉnh trong phạm vi các cặp ảnh Sống/Chín đã xác minh tồn tại trong `assetRegistry.ts`
 *   khi người dùng chủ động đảo `state` (`raw` <-> `cooked`) trên một dòng có tên vẫn giữ từ mô tả trạng thái cũ.
 */
export function resolveConfirmationItemIllustration(
  params: {
    name: string | null | undefined;
    state: FoodState;
    source: FoodSource;
    isPot?: boolean;
  },
  resolvers: ConfirmationIllustrationResolvers,
): AvailableIllustrationId {
  const { name, state, source, isPot = false } = params;

  // 1. Món Nồi -> giữ nguyên resolver món Nồi
  if (isPot) {
    return resolvers.resolvePot(name);
  }

  // 2. Nhãn sản phẩm đóng gói (M5) -> giữ nguyên fallback sản phẩm đóng gói
  if (source === 'label') {
    return resolvers.resolveFood({ name, state, source });
  }

  // 3. Phân giải nền qua resolver đã khóa (bảo toàn 100% Composite Dish Guard, món Việt hoàn chỉnh & D11)
  const baseAsset = resolvers.resolveFood({ name, state, source });
  if (state !== 'raw' && state !== 'cooked') {
    return baseAsset;
  }

  const norm = normalizeForPairCheck(name);

  // 4. Ưu tiên trạng thái người dùng đang chọn cho các cặp nguyên liệu Sống/Chín đã xác minh
  if (state === 'raw') {
    if (baseAsset === 'ing_chicken_breast_cooked') {
      if (containsWholePhrase(norm, ['dui ga', 'dui toi ga', 'toi ga', 'ma dui', 'canh ga'])) {
        return 'ing_chicken_drumstick';
      }
      return 'ing_chicken_breast';
    }
    if (baseAsset === 'ing_pork_cooked') {
      if (containsWholePhrase(norm, ['ba chi', 'ba roi'])) {
        return 'ing_pork_belly';
      }
      return 'ing_pork_lean';
    }
    if (baseAsset === 'ing_beef_cooked') {
      return 'ing_beef';
    }
    if (baseAsset === 'ing_egg_fried') {
      return 'ing_eggs';
    }
    if (baseAsset === 'ing_leafy_greens_boiled') {
      return 'ing_leafy_greens';
    }
    if (baseAsset === 'ing_white_rice') {
      return 'ing_rice_grain';
    }
    // D11.2: ảnh tôm chín đỏ cam tuyệt đối không dùng khi người dùng chuyển sang Sống
    if (baseAsset === 'ing_shrimp') {
      return 'fallback_protein_group';
    }
    return baseAsset;
  }

  // state === 'cooked'
  if (baseAsset === 'ing_chicken_breast' || baseAsset === 'ing_chicken_drumstick') {
    return 'ing_chicken_breast_cooked';
  }
  if (baseAsset === 'ing_pork_belly' || baseAsset === 'ing_pork_lean') {
    return 'ing_pork_cooked';
  }
  if (baseAsset === 'ing_beef') {
    return 'ing_beef_cooked';
  }
  if (baseAsset === 'ing_leafy_greens') {
    return 'ing_leafy_greens_boiled';
  }
  if (baseAsset === 'ing_rice_grain') {
    return 'ing_white_rice';
  }

  return baseAsset;
}

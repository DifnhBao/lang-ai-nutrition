/**
 * Pure TypeScript Illustration Resolver for LẠNG Illustration System V1 (Phase 2D.2).
 *
 * Nguyên tắc bất biến:
 * 1. KHÔNG import react-native hay require('*.png') để chạy trực tiếp trong node --test.
 * 2. CHỈ phục vụ trình bày giao diện; KHÔNG quyết định thực phẩm hay tính toán dinh dưỡng.
 * 3. KHÔNG BAO GIỜ trả về hình gây hiểu nhầm trạng thái Sống/Chín (D11):
 *    - Không dùng ảnh sống cho thực phẩm chín có khác biệt thị giác rõ (ức gà, thịt heo,
 *      thịt bò, cánh gà nướng, cá basa/hồi/nục/diêu hồng/chim chín, đậu phụ chiên).
 *    - Không dùng ảnh chín cho thực phẩm sống (cơm trắng cho gạo tẻ, tôm luộc đỏ cam cho tôm thẻ tươi).
 * 4. Luôn trả về một AvailableIllustrationId tồn tại thực tế trong assetRegistry.ts.
 */

export type AvailableIllustrationId =
  // 6 món ăn Việt (P0 + Batch 1)
  | 'dish_pho_bo'
  | 'dish_bun_bo_hue'
  | 'dish_com_tam'
  | 'dish_com_ga'
  | 'dish_banh_mi_thit'
  | 'dish_tra_da'
  // 37 nguyên liệu (4 P0 + 33 Batch 2–4B)
  | 'ing_chicken_breast'
  | 'ing_chicken_breast_cooked'
  | 'ing_chicken_drumstick'
  | 'ing_pork_belly'
  | 'ing_pork_cooked'
  | 'ing_pork_lean'
  | 'ing_beef'
  | 'ing_beef_cooked'
  | 'ing_eggs'
  | 'ing_egg_fried'
  | 'ing_tofu'
  | 'ing_fish_white_fillet'
  | 'ing_salmon'
  | 'ing_fish_whole'
  | 'ing_canned_tuna'
  | 'ing_shrimp'
  | 'ing_white_rice'
  | 'ing_rice_grain'
  | 'ing_fresh_noodles'
  | 'ing_sweet_potato'
  | 'ing_oats'
  | 'ing_bread'
  | 'ing_banana'
  | 'ing_guava'
  | 'ing_apple'
  | 'ing_milk_carton'
  | 'ing_yogurt'
  | 'ing_whey_protein'
  | 'ing_peanut_butter'
  | 'ing_leafy_greens'
  | 'ing_leafy_greens_boiled'
  | 'ing_broccoli'
  | 'ing_tomato'
  | 'ing_cucumber'
  | 'ing_cooking_oil'
  | 'ing_fish_sauce'
  | 'ing_seasoning'
  // 5 món Nồi (1 P0 + 4 Batch 4B)
  | 'pot_thit_kho_trung'
  | 'pot_ca_kho_to'
  | 'pot_canh_rau'
  | 'pot_canh_chua'
  | 'pot_mon_xao'
  // 6 fallback cốt lõi & mở rộng (3 Batch 1 + 3 Batch 2/3/4B — D12)
  | 'fallback_meal_bowl'
  | 'fallback_packaged_item'
  | 'fallback_veg_basket'
  | 'fallback_protein_group'
  | 'fallback_carb_group'
  | 'fallback_pot_clay';

export const AVAILABLE_ILLUSTRATION_IDS: ReadonlySet<AvailableIllustrationId> = new Set([
  'dish_pho_bo',
  'dish_bun_bo_hue',
  'dish_com_tam',
  'dish_com_ga',
  'dish_banh_mi_thit',
  'dish_tra_da',
  'ing_chicken_breast',
  'ing_chicken_breast_cooked',
  'ing_chicken_drumstick',
  'ing_pork_belly',
  'ing_pork_cooked',
  'ing_pork_lean',
  'ing_beef',
  'ing_beef_cooked',
  'ing_eggs',
  'ing_egg_fried',
  'ing_tofu',
  'ing_fish_white_fillet',
  'ing_salmon',
  'ing_fish_whole',
  'ing_canned_tuna',
  'ing_shrimp',
  'ing_white_rice',
  'ing_rice_grain',
  'ing_fresh_noodles',
  'ing_sweet_potato',
  'ing_oats',
  'ing_bread',
  'ing_banana',
  'ing_guava',
  'ing_apple',
  'ing_milk_carton',
  'ing_yogurt',
  'ing_whey_protein',
  'ing_peanut_butter',
  'ing_leafy_greens',
  'ing_leafy_greens_boiled',
  'ing_broccoli',
  'ing_tomato',
  'ing_cucumber',
  'ing_cooking_oil',
  'ing_fish_sauce',
  'ing_seasoning',
  'pot_thit_kho_trung',
  'pot_ca_kho_to',
  'pot_canh_rau',
  'pot_canh_chua',
  'pot_mon_xao',
  'fallback_meal_bowl',
  'fallback_packaged_item',
  'fallback_veg_basket',
  'fallback_protein_group',
  'fallback_carb_group',
  'fallback_pot_clay',
]);

export type IllustrationCategory =
  | 'meal'
  | 'packaged'
  | 'produce'
  | 'pot'
  | 'protein'
  | 'carb';

export type MatchLevel = 'exact' | 'representative' | 'fallback';

export type FoodLikeKind = 'ingredient' | 'dish' | 'packaged';
export type FoodLikeState = 'raw' | 'cooked' | 'na';
export type FoodLikeSource = 'vn_fct' | 'usda' | 'label' | 'ai_estimate' | 'user';

export interface FoodIllustrationQuery {
  name?: string | null;
  sourceRef?: string | null;
  kind?: FoodLikeKind | null;
  state?: FoodLikeState | null;
  source?: FoodLikeSource | null;
  category?: IllustrationCategory | null;
}

export interface FoodIllustrationResolution {
  assetId: AvailableIllustrationId;
  plannedAssetId: string;
  matchLevel: MatchLevel;
  isReadyInCurrentBuild: boolean;
  matchedBy: 'source_ref' | 'canonical_name' | 'alias' | 'category' | 'fallback';
}

interface SourceRefEntry {
  plannedAssetId: AvailableIllustrationId;
  matchLevel: MatchLevel;
  pendingFallback: AvailableIllustrationId;
}

/**
 * Bảng ánh xạ cho toàn bộ 80 source_ref duy nhất trong tools/data/foods_v1.csv (Phase 2D.2 · D11).
 * Độ phủ trung thực theo ngoại quan ảnh thật:
 * - 40 Exact (50,00%)
 * - 33 Representative (41,25%)
 * - 7 Intentional Safe Fallback (`fallback_protein_group`, 8,75%):
 *   Tôm thẻ tươi (raw), Cá basa chín, Cá hồi áp chảo, Cá nục chín, Cá diêu hồng chín,
 *   Cá chim chín, Đậu phụ chiên — không dùng ảnh sai trạng thái Sống/Chín.
 */
export const SOURCE_REF_ASSET_MAP: Readonly<Record<string, SourceRefEntry>> = {
  // Thịt & Gia cầm (D11.1)
  'FDC-171077': { plannedAssetId: 'ing_chicken_breast', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-171477': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-P01': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-172388': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-172385': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-172389': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-P02': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-172393': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-M01': { plannedAssetId: 'ing_pork_belly', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-M01C': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-M02': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-168249': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-M03': { plannedAssetId: 'ing_pork_lean', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-168345': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-M04': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-168255': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-M05': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-B01': { plannedAssetId: 'ing_beef', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-174036': { plannedAssetId: 'ing_beef_cooked', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },

  // Trứng & Đậu (D11.3: Đậu phụ chiên dùng fallback_protein_group)
  'VN-E01': { plannedAssetId: 'ing_eggs', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-173424': { plannedAssetId: 'ing_eggs', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-173423': { plannedAssetId: 'ing_egg_fried', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-172183': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-E02': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-E02C': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-D01': { plannedAssetId: 'ing_tofu', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-D01C': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },

  // Cá & Hải sản (D11.2 & D11.3: Tôm sống & 5 dòng cá chín dùng fallback_protein_group)
  'VN-F01': { plannedAssetId: 'ing_fish_white_fillet', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-F01C': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'FDC-175167': { plannedAssetId: 'ing_salmon', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'FDC-175168': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'FDC-175159': { plannedAssetId: 'ing_fish_white_fillet', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-175158': { plannedAssetId: 'ing_canned_tuna', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-F02': { plannedAssetId: 'ing_fish_whole', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },
  'VN-F02C': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'VN-F03': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'FDC-175177': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'VN-F04': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_protein_group' },
  'VN-F04C': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'VN-F05': { plannedAssetId: 'fallback_protein_group', matchLevel: 'fallback', pendingFallback: 'fallback_protein_group' },
  'FDC-175180': { plannedAssetId: 'ing_shrimp', matchLevel: 'exact', pendingFallback: 'fallback_protein_group' },

  // Tinh bột
  'VN-C01C': { plannedAssetId: 'ing_white_rice', matchLevel: 'exact', pendingFallback: 'fallback_carb_group' },
  'VN-C01': { plannedAssetId: 'ing_rice_grain', matchLevel: 'exact', pendingFallback: 'fallback_carb_group' },
  'VN-C02': { plannedAssetId: 'ing_fresh_noodles', matchLevel: 'exact', pendingFallback: 'fallback_carb_group' },
  'VN-C03': { plannedAssetId: 'ing_fresh_noodles', matchLevel: 'representative', pendingFallback: 'fallback_carb_group' },
  'VN-C04': { plannedAssetId: 'ing_sweet_potato', matchLevel: 'exact', pendingFallback: 'fallback_carb_group' },
  'VN-C04C': { plannedAssetId: 'ing_sweet_potato', matchLevel: 'representative', pendingFallback: 'fallback_carb_group' },
  'FDC-173904': { plannedAssetId: 'ing_oats', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-C05': { plannedAssetId: 'ing_bread', matchLevel: 'exact', pendingFallback: 'fallback_carb_group' },
  'FDC-172688': { plannedAssetId: 'ing_bread', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },

  // Trái cây
  'VN-FR01': { plannedAssetId: 'ing_banana', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'VN-FR02': { plannedAssetId: 'ing_guava', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'FDC-171688': { plannedAssetId: 'ing_apple', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },

  // Sữa & Đóng gói
  'VN-DR01': { plannedAssetId: 'ing_milk_carton', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-DR02': { plannedAssetId: 'ing_milk_carton', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-DR03': { plannedAssetId: 'ing_yogurt', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-DR04': { plannedAssetId: 'ing_yogurt', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'FDC-171304': { plannedAssetId: 'ing_yogurt', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'VN-DR05': { plannedAssetId: 'ing_milk_carton', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'VN-DR06': { plannedAssetId: 'ing_milk_carton', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'FDC-175215': { plannedAssetId: 'ing_milk_carton', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'FDC-173177': { plannedAssetId: 'ing_whey_protein', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'FDC-172470': { plannedAssetId: 'ing_peanut_butter', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },

  // Rau củ
  'VN-V01': { plannedAssetId: 'ing_leafy_greens', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'VN-V01C': { plannedAssetId: 'ing_leafy_greens_boiled', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'VN-V02': { plannedAssetId: 'ing_leafy_greens', matchLevel: 'representative', pendingFallback: 'fallback_veg_basket' },
  'VN-V02C': { plannedAssetId: 'ing_leafy_greens_boiled', matchLevel: 'representative', pendingFallback: 'fallback_veg_basket' },
  'FDC-170379': { plannedAssetId: 'ing_broccoli', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'FDC-169967': { plannedAssetId: 'ing_broccoli', matchLevel: 'representative', pendingFallback: 'fallback_veg_basket' },
  'VN-V03': { plannedAssetId: 'ing_leafy_greens', matchLevel: 'representative', pendingFallback: 'fallback_veg_basket' },
  'VN-V03C': { plannedAssetId: 'ing_leafy_greens_boiled', matchLevel: 'representative', pendingFallback: 'fallback_veg_basket' },
  'VN-V04': { plannedAssetId: 'ing_tomato', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'VN-V05': { plannedAssetId: 'ing_cucumber', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },

  // Dầu & Gia vị
  'VN-O01': { plannedAssetId: 'ing_cooking_oil', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-S01': { plannedAssetId: 'ing_fish_sauce', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'FDC-174277': { plannedAssetId: 'ing_fish_sauce', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'VN-S02': { plannedAssetId: 'ing_seasoning', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-S03': { plannedAssetId: 'ing_seasoning', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'VN-S04': { plannedAssetId: 'ing_seasoning', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
  'FDC-173578': { plannedAssetId: 'ing_fish_sauce', matchLevel: 'representative', pendingFallback: 'fallback_packaged_item' },
};

/**
 * Chuẩn hóa chuỗi tiếng Việt để so khớp ranh giới từ chính xác (bỏ dấu, thường hóa, gom khoảng trắng).
 */
export function normalizeViName(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Chuẩn hóa nhẹ giữ nguyên dấu tiếng Việt để phân biệt từ đồng âm như "cánh gà" vs "canh gà". */
function normalizeKeepDiacritics(input: string | null | undefined): string {
  if (!input) return '';
  return input.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
}

function hasPhrase(normalized: string, phrase: string): boolean {
  if (!normalized || !phrase) return false;
  return ` ${normalized} `.includes(` ${phrase} `);
}

function hasAnyPhrase(normalized: string, phrases: readonly string[]): boolean {
  for (const p of phrases) {
    if (hasPhrase(normalized, p)) return true;
  }
  return false;
}

const COOKED_MODIFIER_PHRASES = [
  'luoc',
  'chin',
  'hap',
  'ap chao',
  'nuong',
  'xao',
  'chien',
  'ran',
  'kho',
  'rim',
  'ham',
] as const;

const RAW_MODIFIER_PHRASES = ['song', 'tuoi'] as const;

const RAW_RICE_PHRASES = ['gao', 'gao te', 'gao trang', 'gao st25', 'gao thom'] as const;

const FRIED_EGG_PHRASES = [
  'op la',
  'trung op la',
  'trung ga op la',
  'trung chien',
  'trung ran',
  'hot ga chien',
] as const;

const CHICKEN_WING_DISAMBIGUATORS = [
  'co xuong',
  'giua',
  'nuong',
  'chien khong dau',
  'chien',
  'rang muoi',
  'sot',
  'tam bot',
] as const;

const CHICKEN_SOUP_DISAMBIGUATORS = [
  'ham',
  'la giang',
  'nam',
  'hat sen',
  'mang',
  'bi',
  'ngai cuu',
  'thuoc bac',
  'khoai tay',
  'ca rot',
] as const;

/**
 * Phân biệt "cánh gà" (nguyên liệu thịt gà) và "canh gà" (món canh phức hợp)
 * dựa trên tên gốc có dấu, từ khóa ngữ cảnh và trạng thái.
 * Nếu chuỗi không dấu và không đủ ngữ cảnh ("canh ga") -> trả 'ambiguous' để fallback an toàn.
 */
function classifyCanhGa(
  rawName: string | null | undefined,
  normName: string,
): 'wing' | 'soup' | 'ambiguous' | 'none' {
  if (!hasPhrase(normName, 'canh ga')) return 'none';
  const rawLower = normalizeKeepDiacritics(rawName);

  // 1. Tên gốc có dấu rõ ràng "cánh gà"
  if (` ${rawLower} `.includes(' cánh gà ') || rawLower.startsWith('cánh gà')) {
    return 'wing';
  }
  // 2. Tên gốc có dấu rõ ràng "canh gà" (có dấu huyền trên "gà" nhưng không có sắc trên "canh")
  if (` ${rawLower} `.includes(' canh gà ') || rawLower.startsWith('canh gà')) {
    return 'soup';
  }
  // 3. Không dấu: chỉ nhận là cánh gà khi có từ khóa cánh gà rõ ràng và không có từ khóa canh/súp
  if (hasAnyPhrase(normName, CHICKEN_SOUP_DISAMBIGUATORS)) {
    return 'soup';
  }
  if (hasAnyPhrase(normName, CHICKEN_WING_DISAMBIGUATORS)) {
    return 'wing';
  }
  // 4. Không đủ dữ liệu để phân biệt ("canh ga" trần không dấu) -> fallback an toàn
  return 'ambiguous';
}

const PLAIN_BREAD_PHRASES = [
  'banh mi trang viet nam',
  'banh mi trang',
  'banh mi o',
  'banh mi khong',
  'banh mi khong nhan',
  'banh mi lat',
  'banh mi nguyen cam',
  'banh mi den',
  'banh mi sandwich nguyen cam',
  'banh mi lua mach',
] as const;

const FRESH_NOODLE_PHRASES = [
  'bun tuoi',
  'bun trang',
  'bun la',
  'banh pho tuoi',
  'banh pho',
  'soi pho',
] as const;

const MSG_PHRASES = ['mi chinh', 'my chinh', 'bot ngot', 'ajinomoto'] as const;

/**
 * Dấu hiệu tên món phức hợp (khớp ranh giới từ + xử lý từ đồng âm không dấu).
 * Không bao giờ loại bỏ guard máy móc:
 * - "canh" chỉ được miễn khi đã xác minh là "cánh gà" (có dấu hoặc đủ ngữ cảnh wing).
 * - "chao" chỉ được miễn khi là "áp chảo" (ap chao), vẫn chặn "cháo cá", "cháo gà"...
 * - "mi" chỉ được miễn khi là "mì chính" hoặc "bánh mì" chuẩn, vẫn chặn "mì tôm", "mì gói"...
 * - "bun"/"pho"/"banh" chỉ được miễn cho các nguyên liệu thuần đã xác định chính xác
 *   (bún tươi, bánh phở tươi, bánh mì không/nguyên cám).
 */
const SIMPLE_COMPOSITE_MARKERS = [
  'sup',
  'salad',
  'goi',
  'nom',
  'che',
  'sinh to',
  'tra sua',
  'nuoc ep',
  'kem',
  'keo',
  'xoi',
  'mien',
  'hu tieu',
  'lau',
  'com chien',
  'com rang',
  'rang',
  'cha',
  'rau cau',
] as const;

function isCompositeDishName(
  rawName: string | null | undefined,
  normName: string,
): boolean {
  if (!normName) return false;
  if (hasAnyPhrase(normName, SIMPLE_COMPOSITE_MARKERS)) return true;

  // "canh": kiểm tra đồng âm "cánh gà" vs "canh gà"
  if (hasPhrase(normName, 'canh')) {
    const canhGaKind = classifyCanhGa(rawName, normName);
    if (canhGaKind !== 'wing') return true;
  }

  // "chao": chỉ miễn khi xuất hiện trong cụm "ap chao" (áp chảo)
  if (hasPhrase(normName, 'chao')) {
    const withoutApChao = ` ${normName} `.replace(/ ap chao /g, ' ').trim();
    if (hasPhrase(withoutApChao, 'chao')) return true;
  }

  // "mi": miễn "mi chinh" / "my chinh" và bánh mì thuần đã biết; chặn "mi tom", "mi goi", "mi xao"...
  if (hasPhrase(normName, 'mi')) {
    const isMsg = hasAnyPhrase(normName, MSG_PHRASES);
    const isPlainBread =
      normName === 'banh mi' || hasAnyPhrase(normName, PLAIN_BREAD_PHRASES);
    if (!isMsg && !isPlainBread) return true;
  }

  // "banh": chỉ miễn bánh phở tươi & bánh mì thuần; chặn "banh chuoi nuong", "banh bao"...
  if (hasPhrase(normName, 'banh')) {
    const isPlainBread =
      normName === 'banh mi' || hasAnyPhrase(normName, PLAIN_BREAD_PHRASES);
    const isFreshPho = hasAnyPhrase(normName, ['banh pho tuoi', 'banh pho']);
    if (!isPlainBread && !isFreshPho) return true;
  }

  // "bun": chỉ miễn nguyên liệu bún tươi/trắng/lá (hoặc "bun" đứng riêng)
  if (hasPhrase(normName, 'bun')) {
    const isFreshBun =
      normName === 'bun' || hasAnyPhrase(normName, ['bun tuoi', 'bun trang', 'bun la']);
    if (!isFreshBun) return true;
  }

  // "pho": chỉ miễn nguyên liệu bánh phở tươi / sợi phở
  if (hasPhrase(normName, 'pho')) {
    const isFreshPho = hasAnyPhrase(normName, ['banh pho tuoi', 'banh pho', 'soi pho']);
    if (!isFreshPho) return true;
  }

  return false;
}

const RAW_ONLY_PLANNED_ASSETS: ReadonlySet<string> = new Set([
  'ing_chicken_breast',
  'ing_chicken_drumstick',
  'ing_pork_belly',
  'ing_pork_lean',
  'ing_beef',
  'ing_tofu',
  'ing_fish_white_fillet',
  'ing_salmon',
  'ing_fish_whole',
  'ing_rice_grain',
  'ing_leafy_greens',
]);

const COOKED_ONLY_PLANNED_ASSETS: ReadonlySet<string> = new Set([
  'ing_chicken_breast_cooked',
  'ing_pork_cooked',
  'ing_beef_cooked',
  'ing_egg_fried',
  'ing_shrimp',
  'ing_white_rice',
  'ing_leafy_greens_boiled',
]);

function makeResolution(
  assetId: AvailableIllustrationId,
  matchLevel: MatchLevel,
  matchedBy: FoodIllustrationResolution['matchedBy'],
  plannedAssetId: string = assetId,
): FoodIllustrationResolution {
  return {
    assetId,
    plannedAssetId,
    matchLevel,
    isReadyInCurrentBuild: AVAILABLE_ILLUSTRATION_IDS.has(assetId),
    matchedBy,
  };
}

/**
 * Kiểm tra mâu thuẫn giữa source_ref với state / name trước khi trả kết quả.
 * Nếu mâu thuẫn, trả về fallback trung tính thay vì trả ảnh sai trạng thái hoặc sai món.
 */
function resolveSourceRefConflict(
  entry: SourceRefEntry,
  rawName: string | null | undefined,
  normName: string,
  state: FoodLikeState | null | undefined,
): FoodIllustrationResolution | null {
  const isComposite = normName.length > 0 && isCompositeDishName(rawName, normName);

  if (entry.plannedAssetId === 'ing_chicken_breast') {
    const hasCookedCue = state === 'cooked' || hasAnyPhrase(normName, COOKED_MODIFIER_PHRASES);
    const nameMismatch =
      normName.length > 0 && !hasAnyPhrase(normName, ['ga', 'uc ga', 'chicken']);
    if (hasCookedCue || isComposite || nameMismatch) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (entry.plannedAssetId === 'ing_white_rice') {
    const hasRawCue = state === 'raw' || hasAnyPhrase(normName, RAW_RICE_PHRASES);
    const nameMismatch = normName.length > 0 && !hasAnyPhrase(normName, ['com', 'rice']);
    if (hasRawCue || isComposite || nameMismatch) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (entry.plannedAssetId === 'ing_eggs') {
    if (hasAnyPhrase(normName, FRIED_EGG_PHRASES)) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
    const nameMismatch =
      normName.length > 0 && !hasAnyPhrase(normName, ['trung', 'hot', 'egg']);
    if (isComposite || nameMismatch) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (entry.plannedAssetId === 'ing_banana') {
    const nameMismatch = normName.length > 0 && !hasAnyPhrase(normName, ['chuoi', 'banana']);
    if (isComposite || nameMismatch) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (entry.plannedAssetId === 'ing_shrimp') {
    const hasRawCue = state === 'raw' || hasAnyPhrase(normName, RAW_MODIFIER_PHRASES);
    const nameMismatch = normName.length > 0 && !hasAnyPhrase(normName, ['tom', 'shrimp']);
    if (hasRawCue || isComposite || nameMismatch) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (RAW_ONLY_PLANNED_ASSETS.has(entry.plannedAssetId)) {
    const hasCookedCue = state === 'cooked' || hasAnyPhrase(normName, COOKED_MODIFIER_PHRASES);
    if (hasCookedCue || isComposite) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  if (COOKED_ONLY_PLANNED_ASSETS.has(entry.plannedAssetId)) {
    const hasRawCue = state === 'raw' || hasAnyPhrase(normName, RAW_MODIFIER_PHRASES);
    if (hasRawCue || isComposite) {
      return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
    }
  }

  return null;
}

// Canonical names from the M6 receipt dataset use the existing category artwork.
const M6_PRODUCE_NAMES = new Set([
  'dau bap',
  'kho qua',
  'bau',
  'bi dao',
  'bi do',
  'hanh la',
  'ngo ri',
  'ngo gai',
  'ca rot',
  'khoai tay',
  'su su',
  'muop huong',
  'dau que',
  'gia do',
  'nam kim cham',
  'chanh tuoi',
  'hanh tay',
]);

const PRODUCE_PHRASES = [
  'rau',
  'cai thia',
  'cai ngot',
  'cai chip',
  'bong cai',
  'sup lo',
  'broccoli',
  'ca chua',
  'dua chuot',
  'dua leo',
  'oi',
  'tao',
  'trai cay',
  'hoa qua',
  'xa lach',
  'salad',
] as const;

const PACKAGED_PHRASES = [
  'whey',
  'sua tuoi',
  'sua chua',
  'yaourt',
  'yogurt',
  'sua dau nanh',
  'sua bap',
  'bo dau phong',
  'bo lac',
  'yen mach',
  'ca ngu hop',
  'dong hop',
  'nuoc mam',
  'nuoc tuong',
  'xi dau',
  'dau an',
  'dau hao',
  'hat nem',
  'mi chinh',
  'bot ngot',
] as const;

export function resolveCategoryIllustration(
  category: IllustrationCategory | null | undefined,
): AvailableIllustrationId {
  switch (category) {
    case 'packaged':
      return 'fallback_packaged_item';
    case 'produce':
      return 'fallback_veg_basket';
    case 'protein':
      return 'fallback_protein_group';
    case 'carb':
      return 'fallback_carb_group';
    case 'pot':
      return 'fallback_pot_clay';
    case 'meal':
    default:
      return 'fallback_meal_bowl';
  }
}

const THIT_KHO_TRUNG_PHRASES = [
  'thit kho trung',
  'thit kho trung vit',
  'thit kho trung cut',
  'thit kho tau',
  'thit kho hot vit',
  'thit ba chi kho trung',
  'thit ba chi kho trung vit',
  'thit ba chi kho hot vit',
  'ba chi kho trung',
  'ba chi kho trung vit',
  'ba chi kho hot vit',
] as const;

const CA_KHO_TO_PHRASES = [
  'ca kho to',
  'ca kho',
  'ca nuc kho',
  'ca basa kho',
  'ca loc kho',
  'ca thu kho',
  'ca keo kho',
] as const;

const CANH_CHUA_PHRASES = ['canh chua', 'canh chua ca', 'canh chua tom'] as const;

const CANH_RAU_PHRASES = [
  'canh rau',
  'canh rau ngot',
  'canh rau cai',
  'canh cai',
  'canh bi',
  'canh mong toi',
  'canh rau den',
] as const;

export function resolvePotIllustration(potName: string | null | undefined): FoodIllustrationResolution {
  const norm = normalizeViName(potName);
  if (hasAnyPhrase(norm, THIT_KHO_TRUNG_PHRASES)) {
    return makeResolution('pot_thit_kho_trung', 'exact', 'canonical_name');
  }
  if (hasAnyPhrase(norm, CA_KHO_TO_PHRASES)) {
    return makeResolution(
      'pot_ca_kho_to',
      norm === 'ca kho to' ? 'exact' : 'representative',
      norm === 'ca kho to' ? 'canonical_name' : 'alias',
    );
  }
  if (hasAnyPhrase(norm, CANH_CHUA_PHRASES)) {
    return makeResolution(
      'pot_canh_chua',
      norm === 'canh chua' || norm === 'canh chua ca' ? 'exact' : 'representative',
      norm === 'canh chua' || norm === 'canh chua ca' ? 'canonical_name' : 'alias',
    );
  }
  if (hasAnyPhrase(norm, CANH_RAU_PHRASES)) {
    return makeResolution(
      'pot_canh_rau',
      norm === 'canh rau' || norm === 'canh rau ngot' || norm === 'canh rau thit bam'
        ? 'exact'
        : 'representative',
      norm === 'canh rau' ? 'canonical_name' : 'alias',
    );
  }
  if (hasAnyPhrase(norm, ['mon xao', 'thit xao', 'bo xao', 'ga xao', 'rau xao', 'xao'])) {
    return makeResolution(
      'pot_mon_xao',
      norm === 'mon xao' ? 'exact' : 'representative',
      norm === 'mon xao' ? 'canonical_name' : 'alias',
    );
  }
  return makeResolution('fallback_pot_clay', 'fallback', 'fallback');
}

/**
 * Phân giải hình minh họa cho món ăn / nguyên liệu.
 * Thứ tự ưu tiên:
 *   1. source_ref tin cậy (khớp 1-1 với foods_v1.csv) + kiểm tra xung đột state/name
 *   2. Nhãn dinh dưỡng M5 (source='label')
 *   3. Món ăn & Nồi đặc trưng (ưu tiên cụm nhiều từ trước để tránh xung đột alias)
 *   4. Nguyên liệu cốt lõi với kiểm soát chặt Sống / Chín (D11) & Composite Dish Guard
 *   5. Category fallback trung tính an toàn (D12)
 */
export function resolveFoodIllustration(
  query: FoodIllustrationQuery | null | undefined,
): FoodIllustrationResolution {
  if (!query) {
    return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
  }

  const rawName = query.name;
  const norm = normalizeViName(rawName);
  const state = query.state;
  const isCooked = state === 'cooked' || hasAnyPhrase(norm, COOKED_MODIFIER_PHRASES);
  const isRaw = state === 'raw' || hasAnyPhrase(norm, RAW_MODIFIER_PHRASES);

  // 1. Ưu tiên source_ref chuẩn nếu có trong bảng đã xác minh — BẮT BUỘC kiểm tra xung đột state/name trước
  const ref = query.sourceRef?.trim();
  if (ref && Object.prototype.hasOwnProperty.call(SOURCE_REF_ASSET_MAP, ref)) {
    const entry = SOURCE_REF_ASSET_MAP[ref];
    const conflictFallback = resolveSourceRefConflict(entry, rawName, norm, state);
    if (conflictFallback) {
      return conflictFallback;
    }
    if (AVAILABLE_ILLUSTRATION_IDS.has(entry.plannedAssetId)) {
      return {
        assetId: entry.plannedAssetId,
        plannedAssetId: entry.plannedAssetId,
        matchLevel: entry.matchLevel,
        isReadyInCurrentBuild: true,
        matchedBy: 'source_ref',
      };
    }
    return {
      assetId: entry.pendingFallback,
      plannedAssetId: entry.plannedAssetId,
      matchLevel: 'fallback',
      isReadyInCurrentBuild: false,
      matchedBy: 'source_ref',
    };
  }

  // 2. Nhãn dinh dưỡng đọc trực tiếp (M5)
  if (query.source === 'label') {
    return makeResolution('fallback_packaged_item', 'fallback', 'category');
  }

  // 3. Món ăn & Nồi đặc trưng (kiểm tra cụm dài trước để tránh xung đột với "com", "ga", "banh mi")
  if (norm) {
    if (hasAnyPhrase(norm, ['pho bo', 'pho tai', 'pho chin', 'pho nam', 'pho tai nam'])) {
      return makeResolution(
        'dish_pho_bo',
        norm === 'pho bo' ? 'exact' : 'representative',
        norm === 'pho bo' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, ['bun bo hue', 'bun bo'])) {
      return makeResolution(
        'dish_bun_bo_hue',
        'exact',
        norm === 'bun bo hue' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, ['com tam', 'com suon', 'com suon bi cha', 'com tam suon'])) {
      return makeResolution(
        'dish_com_tam',
        'exact',
        norm === 'com tam' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, ['com ga', 'com ga xoi mo', 'com ga hoi an', 'com ga luoc'])) {
      return makeResolution(
        'dish_com_ga',
        'exact',
        norm === 'com ga' ? 'canonical_name' : 'alias',
      );
    }

    // Chỉ khớp bánh mì thịt khi là món bánh mì kẹp, KHÔNG khớp "bánh mì trắng" / "bánh mì nguyên cám"
    if (
      hasAnyPhrase(norm, [
        'banh mi thit',
        'banh mi pate',
        'banh mi cha',
        'banh mi heo quay',
        'banh mi thit nuong',
        'banh mi thap cam',
      ])
    ) {
      return makeResolution(
        'dish_banh_mi_thit',
        norm === 'banh mi thit' ? 'exact' : 'representative',
        norm === 'banh mi thit' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, ['tra da', 'tra xanh da'])) {
      return makeResolution(
        'dish_tra_da',
        'exact',
        norm === 'tra da' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, THIT_KHO_TRUNG_PHRASES)) {
      return makeResolution(
        'pot_thit_kho_trung',
        'exact',
        norm === 'thit kho trung' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, CA_KHO_TO_PHRASES)) {
      return makeResolution(
        'pot_ca_kho_to',
        norm === 'ca kho to' ? 'exact' : 'representative',
        norm === 'ca kho to' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, CANH_CHUA_PHRASES)) {
      return makeResolution(
        'pot_canh_chua',
        norm === 'canh chua' || norm === 'canh chua ca' ? 'exact' : 'representative',
        norm === 'canh chua' || norm === 'canh chua ca' ? 'canonical_name' : 'alias',
      );
    }

    if (hasAnyPhrase(norm, CANH_RAU_PHRASES)) {
      return makeResolution(
        'pot_canh_rau',
        norm === 'canh rau' || norm === 'canh rau ngot' ? 'exact' : 'representative',
        norm === 'canh rau' ? 'canonical_name' : 'alias',
      );
    }

    if (norm === 'mon xao' || hasAnyPhrase(norm, ['mon xao com nha', 'thit xao rau cu'])) {
      return makeResolution(
        'pot_mon_xao',
        norm === 'mon xao' ? 'exact' : 'representative',
        norm === 'mon xao' ? 'canonical_name' : 'alias',
      );
    }

    // Guard ngữ cảnh: nếu là món phức hợp (chưa khớp món hoàn chỉnh ở Bước 3),
    // KHÔNG gán hình nguyên liệu đơn lẻ để tránh hiểu nhầm thành phần phụ là toàn bộ món.
    const isCompositeDish = isCompositeDishName(rawName, norm);

    if (!isCompositeDish) {
      // 4. Nguyên liệu cốt lõi với kiểm soát chặt trạng thái Sống / Chín (D11)

      // 4a. Gia cầm: Ức gà, Đùi gà, Má đùi gà, Cánh gà (có phân biệt "cánh gà" vs "canh gà")
      if (hasAnyPhrase(norm, ['uc ga', 'uc ga phi le', 'thit uc ga', 'uc ga khong da'])) {
        if (isCooked) {
          return makeResolution(
            'ing_chicken_breast_cooked',
            'exact',
            norm === 'uc ga luoc' ? 'canonical_name' : 'alias',
          );
        }
        return makeResolution(
          'ing_chicken_breast',
          'exact',
          norm === 'uc ga phi le' ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['dui ga', 'dui toi ga', 'toi ga', 'ma dui ga', 'ma dui khong xuong'])) {
        if (isCooked) {
          return makeResolution('ing_chicken_breast_cooked', 'representative', 'alias');
        }
        return makeResolution(
          'ing_chicken_drumstick',
          norm === 'dui ga co xuong' ? 'exact' : 'representative',
          norm === 'dui ga co xuong' ? 'canonical_name' : 'alias',
        );
      }

      if (hasPhrase(norm, 'canh ga')) {
        const canhGaKind = classifyCanhGa(rawName, norm);
        if (canhGaKind === 'wing') {
          if (isCooked) {
            return makeResolution('ing_chicken_breast_cooked', 'representative', 'alias');
          }
          return makeResolution('ing_chicken_drumstick', 'representative', 'alias');
        }
        return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
      }

      // 4b. Thịt heo: Ba chỉ vs Nạc vai / Thăn / Đùi / Xay (tách chặt Sống/Chín)
      if (hasAnyPhrase(norm, ['ba chi', 'ba roi', 'thit ba chi', 'thit ba roi'])) {
        if (isCooked) {
          return makeResolution(
            'ing_pork_cooked',
            'exact',
            norm === 'thit ba chi chin' ? 'canonical_name' : 'alias',
          );
        }
        return makeResolution(
          'ing_pork_belly',
          'exact',
          norm === 'thit ba chi' ? 'canonical_name' : 'alias',
        );
      }

      if (
        hasAnyPhrase(norm, [
          'nac vai',
          'nac dam',
          'vai heo',
          'than heo',
          'than lon',
          'nac than',
          'thit heo nac',
          'thit nac',
          'dui heo',
          'thit mong heo',
          'dui lon',
          'thit dui lon',
          'thit heo xay',
          'thit lon xay',
          'thit bam',
          'thit nac xay',
          'thit heo',
          'thit lon',
        ])
      ) {
        if (isCooked) {
          return makeResolution('ing_pork_cooked', 'representative', 'alias');
        }
        return makeResolution(
          'ing_pork_lean',
          norm === 'thit than heo' ? 'exact' : 'representative',
          norm === 'thit than heo' ? 'canonical_name' : 'alias',
        );
      }

      // 4c. Thịt bò (tách chặt Sống/Chín)
      if (hasAnyPhrase(norm, ['thit bo', 'bo than', 'than bo', 'bo nac', 'bo phi le', 'bo chin'])) {
        if (isCooked) {
          return makeResolution(
            'ing_beef_cooked',
            'exact',
            norm === 'thit bo chin' ? 'canonical_name' : 'alias',
          );
        }
        return makeResolution(
          'ing_beef',
          'exact',
          norm === 'thit bo than' ? 'canonical_name' : 'alias',
        );
      }

      // 4d. Trứng: tách riêng trứng ốp la/chiên khỏi trứng nguyên quả/luộc
      if (hasAnyPhrase(norm, FRIED_EGG_PHRASES)) {
        return makeResolution(
          'ing_egg_fried',
          'exact',
          norm === 'trung ga op la' ? 'canonical_name' : 'alias',
        );
      }
      if (
        hasAnyPhrase(norm, [
          'trung ga',
          'trung ga luoc',
          'trung luoc',
          'hot ga',
          'hot ga luoc',
          'trung ga ta',
          'trung ga cong nghiep',
        ]) ||
        norm === 'trung'
      ) {
        return makeResolution(
          'ing_eggs',
          'exact',
          norm === 'trung ga' || norm === 'trung ga luoc' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['trung vit', 'hot vit', 'long trang trung', 'trong trang trung'])) {
        return makeResolution('ing_eggs', 'representative', 'alias');
      }

      // 4e. Đậu phụ (D11.3: đậu phụ chiên/rán -> fallback_protein_group)
      if (hasAnyPhrase(norm, ['dau phu', 'dau hu', 'tau hu', 'dau khuon', 'dau ran'])) {
        if (isCooked) {
          return makeResolution('fallback_protein_group', 'fallback', 'category');
        }
        return makeResolution(
          'ing_tofu',
          'exact',
          norm === 'dau phu trang' ? 'canonical_name' : 'alias',
        );
      }

      // 4f. Cá & Hải sản (D11.2 & D11.3: cá chín & tôm sống -> fallback_protein_group)
      if (hasAnyPhrase(norm, ['ca ngu dong hop', 'ca ngu hop', 'ca ngu ngam nuoc', 'tuna hop'])) {
        return makeResolution(
          'ing_canned_tuna',
          'exact',
          norm === 'ca ngu dong hop ngam nuoc' ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['ca hoi', 'salmon'])) {
        if (isCooked) {
          return makeResolution('fallback_protein_group', 'fallback', 'category');
        }
        return makeResolution(
          'ing_salmon',
          'exact',
          norm === 'ca hoi phi le' ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['ca basa', 'basa phi le', 'ca tra phi le', 'ca ngu'])) {
        if (isCooked) {
          return makeResolution('fallback_protein_group', 'fallback', 'category');
        }
        const isExactBasa = norm === 'ca basa phi le';
        return makeResolution(
          'ing_fish_white_fillet',
          hasAnyPhrase(norm, ['ca ngu']) ? 'representative' : 'exact',
          isExactBasa ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['ca nuc', 'ca dieu hong', 'ca ro phi do', 'ca chim'])) {
        if (isCooked) {
          return makeResolution('fallback_protein_group', 'fallback', 'category');
        }
        return makeResolution(
          'ing_fish_whole',
          hasAnyPhrase(norm, ['ca nuc']) ? 'exact' : 'representative',
          norm === 'ca nuc tuoi' ? 'canonical_name' : 'alias',
        );
      }

      // Tôm (D11.2): ảnh ing_shrimp là tôm chín đỏ cam -> CHỈ dùng cho tôm chín/luộc/hấp; tôm sống -> fallback_protein_group
      if (hasAnyPhrase(norm, ['tom', 'tom the', 'tom su', 'tom luoc', 'tom hap', 'tom boc vo'])) {
        if (isCooked && !isRaw) {
          return makeResolution(
            'ing_shrimp',
            'exact',
            norm === 'tom luoc' ? 'canonical_name' : 'alias',
          );
        }
        return makeResolution('fallback_protein_group', 'fallback', 'category');
      }

      // 4g. Tinh bột: Cơm trắng vs Gạo sống, Bún/Phở tươi, Khoai lang, Yến mạch, Bánh mì không/nguyên cám
      if (hasAnyPhrase(norm, RAW_RICE_PHRASES)) {
        return makeResolution(
          'ing_rice_grain',
          'exact',
          norm === 'gao te' ? 'canonical_name' : 'alias',
        );
      }
      if (
        norm === 'com' ||
        hasAnyPhrase(norm, ['com trang', 'com gao te', 'com nong', 'com nguoi', 'bat com', 'chen com'])
      ) {
        if (state === 'raw') {
          return makeResolution('ing_rice_grain', 'exact', 'alias');
        }
        return makeResolution(
          'ing_white_rice',
          'exact',
          norm === 'com trang' ? 'canonical_name' : 'alias',
        );
      }

      if (norm === 'bun' || hasAnyPhrase(norm, FRESH_NOODLE_PHRASES)) {
        const isPhoNoodle = hasAnyPhrase(norm, ['banh pho tuoi', 'banh pho', 'soi pho']);
        return makeResolution(
          'ing_fresh_noodles',
          isPhoNoodle ? 'representative' : 'exact',
          norm === 'bun tuoi' ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['khoai lang', 'khoai chin'])) {
        return makeResolution(
          'ing_sweet_potato',
          isCooked ? 'representative' : 'exact',
          norm === 'khoai lang song' ? 'canonical_name' : 'alias',
        );
      }

      if (hasAnyPhrase(norm, ['yen mach', 'oatmeal', 'oats'])) {
        return makeResolution(
          'ing_oats',
          'exact',
          norm === 'yen mach can det' ? 'canonical_name' : 'alias',
        );
      }

      if (norm === 'banh mi' || hasAnyPhrase(norm, PLAIN_BREAD_PHRASES)) {
        const isWholeWheat = hasAnyPhrase(norm, [
          'banh mi nguyen cam',
          'banh mi den',
          'banh mi sandwich nguyen cam',
          'banh mi lua mach',
        ]);
        return makeResolution(
          'ing_bread',
          isWholeWheat ? 'representative' : 'exact',
          norm === 'banh mi trang viet nam' ? 'canonical_name' : 'alias',
        );
      }

      // 4h. Trái cây: Chuối, Ổi, Táo
      if (hasAnyPhrase(norm, ['chuoi', 'chuoi tieu', 'chuoi gia', 'chuoi su', 'chuoi laba', 'chuoi chin'])) {
        return makeResolution(
          'ing_banana',
          'exact',
          norm === 'chuoi tieu' || norm === 'chuoi' ? 'canonical_name' : 'alias',
        );
      }
      if (norm === 'oi' || hasAnyPhrase(norm, ['oi le', 'oi nu hoang', 'oi ruot trang'])) {
        return makeResolution('ing_guava', 'exact', norm === 'oi' ? 'canonical_name' : 'alias');
      }
      if (norm === 'tao' || hasAnyPhrase(norm, ['tao do', 'tao xanh', 'tao my'])) {
        return makeResolution('ing_apple', 'exact', norm === 'tao' ? 'canonical_name' : 'alias');
      }

      // 4i. Sữa & Đồ tập gym: Sữa tươi/hạt, Sữa chua, Whey, Bơ đậu phộng
      if (hasAnyPhrase(norm, ['whey', 'dam whey', 'sua whey'])) {
        return makeResolution(
          'ing_whey_protein',
          'exact',
          norm === 'whey protein' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['bo dau phong', 'bo lac', 'peanut butter'])) {
        return makeResolution(
          'ing_peanut_butter',
          'exact',
          norm === 'bo dau phong' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['sua chua', 'yaourt', 'yogurt', 'greek yogurt'])) {
        const isGreek = hasAnyPhrase(norm, ['hy lap', 'greek yogurt']);
        return makeResolution(
          'ing_yogurt',
          isGreek ? 'representative' : 'exact',
          norm === 'sua chua khong duong' || norm === 'sua chua co duong' ? 'canonical_name' : 'alias',
        );
      }
      if (
        hasAnyPhrase(norm, [
          'sua tuoi',
          'sua khong duong',
          'sua co duong',
          'sua vinamilk',
          'sua th',
          'sua bap',
          'sua ngo',
          'sua dau nanh',
          'fami',
        ])
      ) {
        const isPlantMilk = hasAnyPhrase(norm, ['sua bap', 'sua ngo', 'sua dau nanh', 'fami']);
        return makeResolution(
          'ing_milk_carton',
          isPlantMilk ? 'representative' : 'exact',
          norm === 'sua tuoi khong duong' || norm === 'sua tuoi co duong' ? 'canonical_name' : 'alias',
        );
      }

      // 4j. Rau củ: Rau lá (tách chặt Sống/Luộc chín), Bông cải xanh, Cà chua, Dưa chuột
      if (hasAnyPhrase(norm, ['bong cai', 'sup lo xanh', 'broccoli'])) {
        return makeResolution(
          'ing_broccoli',
          isCooked ? 'representative' : 'exact',
          norm === 'bong cai xanh song' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['rau muong', 'cai thia', 'cai chip', 'cai be trang', 'cai ngot'])) {
        const isRauMuong = hasAnyPhrase(norm, ['rau muong']);
        if (isCooked) {
          return makeResolution(
            'ing_leafy_greens_boiled',
            isRauMuong ? 'exact' : 'representative',
            norm === 'rau muong luoc' ? 'canonical_name' : 'alias',
          );
        }
        return makeResolution(
          'ing_leafy_greens',
          isRauMuong ? 'exact' : 'representative',
          norm === 'rau muong song' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['ca chua'])) {
        return makeResolution(
          'ing_tomato',
          'exact',
          norm === 'ca chua' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['dua chuot', 'dua leo'])) {
        return makeResolution(
          'ing_cucumber',
          'exact',
          norm === 'dua chuot' ? 'canonical_name' : 'alias',
        );
      }

      // 4k. Dầu & Gia vị
      if (hasAnyPhrase(norm, ['dau an', 'dau thuc vat', 'dau dau nanh', 'dau huong duong', 'dau cooking'])) {
        return makeResolution(
          'ing_cooking_oil',
          'exact',
          norm === 'dau an thuc vat' ? 'canonical_name' : 'alias',
        );
      }
      if (hasAnyPhrase(norm, ['nuoc mam', 'mam', 'nuoc tuong', 'xi dau', 'tuong dau nanh', 'dau hao'])) {
        const isFishSauce = hasAnyPhrase(norm, ['nuoc mam', 'mam']);
        return makeResolution(
          'ing_fish_sauce',
          isFishSauce ? 'exact' : 'representative',
          norm === 'nuoc mam' ? 'canonical_name' : 'alias',
        );
      }
      if (
        norm === 'duong' ||
        hasAnyPhrase(norm, [
          'duong trang',
          'duong cat',
          'duong tinh luyen',
          'mi chinh',
          'my chinh',
          'bot ngot',
          'ajinomoto',
          'hat nem',
          'bot nem',
        ])
      ) {
        const isSugar =
          norm === 'duong' || hasAnyPhrase(norm, ['duong trang', 'duong cat', 'duong tinh luyen']);
        return makeResolution(
          'ing_seasoning',
          isSugar ? 'exact' : 'representative',
          norm === 'duong trang' ? 'canonical_name' : 'alias',
        );
      }

      // 5. Nhóm danh mục fallback theo ngữ nghĩa tên (chỉ áp dụng khi không phải món phức hợp)
      if (hasAnyPhrase(norm, PACKAGED_PHRASES)) {
        return makeResolution('fallback_packaged_item', 'fallback', 'category');
      }
      if (M6_PRODUCE_NAMES.has(norm) || hasAnyPhrase(norm, PRODUCE_PHRASES)) {
        return makeResolution('fallback_veg_basket', 'fallback', 'category');
      }
    }
  }

  // 6. Fallback theo kind / category tường minh
  if (query.kind === 'packaged' || query.category === 'packaged') {
    return makeResolution('fallback_packaged_item', 'fallback', 'category');
  }
  if (query.category) {
    const catAsset = resolveCategoryIllustration(query.category);
    return makeResolution(catAsset, 'fallback', 'category');
  }

  return makeResolution('fallback_meal_bowl', 'fallback', 'fallback');
}

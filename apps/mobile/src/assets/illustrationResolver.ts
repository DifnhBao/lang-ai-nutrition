/**
 * Pure TypeScript Illustration Resolver for LẠNG Illustration System V1 (Phase 2D.1).
 *
 * Nguyên tắc bất biến:
 * 1. KHÔNG import react-native hay require('*.png') để chạy trực tiếp trong node --test.
 * 2. CHỈ phục vụ trình bày giao diện; KHÔNG quyết định thực phẩm hay tính toán dinh dưỡng.
 * 3. KHÔNG BAO GIỜ trả về hình gây hiểu nhầm trạng thái Sống/Chín (ví dụ: không dùng ảnh
 *    ức gà sống cho ức gà luộc; không dùng ảnh cơm trắng cho gạo tẻ sống).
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
  // 4 nguyên liệu P0 (Batch 2-4B bổ sung ở Phase 2D.2)
  | 'ing_chicken_breast'
  | 'ing_eggs'
  | 'ing_white_rice'
  | 'ing_banana'
  // 1 món Nồi P0
  | 'pot_thit_kho_trung'
  // 3 fallback cốt lõi (Batch 1)
  | 'fallback_meal_bowl'
  | 'fallback_packaged_item'
  | 'fallback_veg_basket';

export const AVAILABLE_ILLUSTRATION_IDS: ReadonlySet<AvailableIllustrationId> = new Set([
  'dish_pho_bo',
  'dish_bun_bo_hue',
  'dish_com_tam',
  'dish_com_ga',
  'dish_banh_mi_thit',
  'dish_tra_da',
  'ing_chicken_breast',
  'ing_eggs',
  'ing_white_rice',
  'ing_banana',
  'pot_thit_kho_trung',
  'fallback_meal_bowl',
  'fallback_packaged_item',
  'fallback_veg_basket',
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
  plannedAssetId: string;
  matchLevel: 'exact' | 'representative';
  /** Fallback trung tính an toàn khi plannedAssetId chưa sản xuất ở Phase 2D.1 */
  pendingFallback: AvailableIllustrationId;
}

/**
 * Bảng ánh xạ cho toàn bộ 80 source_ref duy nhất trong tools/data/foods_v1.csv.
 * - Khi plannedAssetId đã có trong AVAILABLE_ILLUSTRATION_IDS -> trả về trực tiếp asset đó.
 * - Khi plannedAssetId thuộc Batch 2–4B chưa sản xuất -> tự động trả về pendingFallback
 *   trung tính (KHÔNG bao giờ dùng nhầm ảnh sống cho chín hoặc ngược lại).
 * - Khi Phase 2D.2 bổ sung ảnh mới, chỉ cần thêm ID vào AVAILABLE_ILLUSTRATION_IDS và
 *   assetRegistry.ts mà không cần viết lại resolver.
 */
export const SOURCE_REF_ASSET_MAP: Readonly<Record<string, SourceRefEntry>> = {
  // Thịt & Gia cầm
  'FDC-171077': { plannedAssetId: 'ing_chicken_breast', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-171477': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-P01': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-172388': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-172385': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-172389': { plannedAssetId: 'ing_chicken_breast_cooked', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-P02': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-172393': { plannedAssetId: 'ing_chicken_drumstick', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-M01': { plannedAssetId: 'ing_pork_belly', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-M01C': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-M02': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-168249': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-M03': { plannedAssetId: 'ing_pork_lean', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-168345': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-M04': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-168255': { plannedAssetId: 'ing_pork_cooked', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-M05': { plannedAssetId: 'ing_pork_lean', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-B01': { plannedAssetId: 'ing_beef', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-174036': { plannedAssetId: 'ing_beef_cooked', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },

  // Trứng & Đậu
  'VN-E01': { plannedAssetId: 'ing_eggs', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-173424': { plannedAssetId: 'ing_eggs', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-173423': { plannedAssetId: 'ing_egg_fried', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-172183': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-E02': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-E02C': { plannedAssetId: 'ing_eggs', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-D01': { plannedAssetId: 'ing_tofu', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-D01C': { plannedAssetId: 'ing_tofu', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },

  // Cá & Hải sản
  'VN-F01': { plannedAssetId: 'ing_fish_white_fillet', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-F01C': { plannedAssetId: 'ing_fish_white_fillet', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175167': { plannedAssetId: 'ing_salmon', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175168': { plannedAssetId: 'ing_salmon', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175159': { plannedAssetId: 'ing_fish_white_fillet', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175158': { plannedAssetId: 'ing_canned_tuna', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-F02': { plannedAssetId: 'ing_fish_whole', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-F02C': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-F03': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175177': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-F04': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-F04C': { plannedAssetId: 'ing_fish_whole', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-F05': { plannedAssetId: 'ing_shrimp', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'FDC-175180': { plannedAssetId: 'ing_shrimp', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },

  // Tinh bột
  'VN-C01C': { plannedAssetId: 'ing_white_rice', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-C01': { plannedAssetId: 'ing_rice_grain', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-C02': { plannedAssetId: 'ing_fresh_noodles', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
  'VN-C03': { plannedAssetId: 'ing_fresh_noodles', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'VN-C04': { plannedAssetId: 'ing_sweet_potato', matchLevel: 'exact', pendingFallback: 'fallback_veg_basket' },
  'VN-C04C': { plannedAssetId: 'ing_sweet_potato', matchLevel: 'representative', pendingFallback: 'fallback_meal_bowl' },
  'FDC-173904': { plannedAssetId: 'ing_oats', matchLevel: 'exact', pendingFallback: 'fallback_packaged_item' },
  'VN-C05': { plannedAssetId: 'ing_bread', matchLevel: 'exact', pendingFallback: 'fallback_meal_bowl' },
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

const RAW_MODIFIER_PHRASES = ['song', 'tuoi', 'phi le'] as const;

const RAW_RICE_PHRASES = ['gao', 'gao te', 'gao trang', 'gao st25', 'gao thom'] as const;

const FRIED_EGG_PHRASES = [
  'op la',
  'trung op la',
  'trung ga op la',
  'trung chien',
  'trung ran',
  'hot ga chien',
] as const;

/**
 * Dấu hiệu tên món phức hợp (dùng khớp ranh giới từ chính xác qua hasAnyPhrase,
 * KHÔNG dùng substring thô) để tránh nhận diện một nguyên liệu đơn lẻ bên trong
 * tên món phức hợp thành hình minh họa cho toàn bộ món ăn.
 * Các món hoàn chỉnh đã có hình riêng (Phở bò, Bún bò Huế, Cơm tấm, Cơm gà,
 * Bánh mì thịt, Trà đá, Thịt kho trứng) luôn được khớp ở Bước 3 trước guard này.
 */
const COMPOSITE_DISH_MARKERS = [
  'canh',
  'sup',
  'chao',
  'salad',
  'goi',
  'nom',
  'banh',
  'che',
  'sinh to',
  'tra sua',
  'nuoc ep',
  'kem',
  'keo',
  'xoi',
  'mi',
  'mien',
  'bun',
  'pho',
  'hu tieu',
  'lau',
  'com chien',
  'com rang',
  'rang',
  'cha',
  'rau cau',
] as const;

const RAW_ONLY_PLANNED_ASSETS: ReadonlySet<string> = new Set([
  'ing_chicken_breast',
  'ing_rice_grain',
  'ing_pork_belly',
  'ing_pork_lean',
  'ing_beef',
  'ing_leafy_greens',
]);

const COOKED_ONLY_PLANNED_ASSETS: ReadonlySet<string> = new Set([
  'ing_chicken_breast_cooked',
  'ing_white_rice',
  'ing_pork_cooked',
  'ing_beef_cooked',
  'ing_egg_fried',
  'ing_leafy_greens_boiled',
]);

/**
 * Kiểm tra mâu thuẫn giữa source_ref với state / name trước khi trả kết quả.
 * Nếu mâu thuẫn, trả về fallback trung tính thay vì trả ảnh sai trạng thái hoặc sai món.
 */
function resolveSourceRefConflict(
  entry: SourceRefEntry,
  normName: string,
  state: FoodLikeState | null | undefined,
): FoodIllustrationResolution | null {
  const isComposite = normName.length > 0 && hasAnyPhrase(normName, COMPOSITE_DISH_MARKERS);

  if (entry.plannedAssetId === 'ing_chicken_breast') {
    const hasCookedCue = state === 'cooked' || hasAnyPhrase(normName, COOKED_MODIFIER_PHRASES);
    const nameMismatch =
      normName.length > 0 && !hasAnyPhrase(normName, ['ga', 'uc ga', 'chicken']);
    if (hasCookedCue) {
      // TODO(Phase 2D.2): đổi sang asset ing_chicken_breast_cooked khi Batch 2 sẵn sàng
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'ing_chicken_breast_cooked',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: false,
        matchedBy: 'fallback',
      };
    }
    if (isComposite || nameMismatch) {
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'fallback_meal_bowl',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: true,
        matchedBy: 'fallback',
      };
    }
  }

  if (entry.plannedAssetId === 'ing_white_rice') {
    const hasRawCue = state === 'raw' || hasAnyPhrase(normName, RAW_RICE_PHRASES);
    const nameMismatch = normName.length > 0 && !hasAnyPhrase(normName, ['com', 'rice']);
    if (hasRawCue) {
      // TODO(Phase 2D.2): đổi sang asset ing_rice_grain khi Batch 3 sẵn sàng
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'ing_rice_grain',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: false,
        matchedBy: 'fallback',
      };
    }
    if (isComposite || nameMismatch) {
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'fallback_meal_bowl',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: true,
        matchedBy: 'fallback',
      };
    }
  }

  if (entry.plannedAssetId === 'ing_eggs') {
    if (hasAnyPhrase(normName, FRIED_EGG_PHRASES)) {
      // TODO(Phase 2D.2): đổi sang asset ing_egg_fried khi Batch 2 sẵn sàng
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'ing_egg_fried',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: false,
        matchedBy: 'fallback',
      };
    }
    const nameMismatch =
      normName.length > 0 && !hasAnyPhrase(normName, ['trung', 'hot', 'egg']);
    if (isComposite || nameMismatch) {
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'fallback_meal_bowl',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: true,
        matchedBy: 'fallback',
      };
    }
  }

  if (entry.plannedAssetId === 'ing_banana') {
    const nameMismatch = normName.length > 0 && !hasAnyPhrase(normName, ['chuoi', 'banana']);
    if (isComposite || nameMismatch) {
      return {
        assetId: 'fallback_meal_bowl',
        plannedAssetId: 'fallback_meal_bowl',
        matchLevel: 'fallback',
        isReadyInCurrentBuild: true,
        matchedBy: 'fallback',
      };
    }
  }

  if (
    (RAW_ONLY_PLANNED_ASSETS.has(entry.plannedAssetId) && state === 'cooked') ||
    (COOKED_ONLY_PLANNED_ASSETS.has(entry.plannedAssetId) && state === 'raw')
  ) {
    return {
      assetId: 'fallback_meal_bowl',
      plannedAssetId: 'fallback_meal_bowl',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: true,
      matchedBy: 'fallback',
    };
  }

  return null;
}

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
    case 'pot':
    case 'protein':
    case 'carb':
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

export function resolvePotIllustration(potName: string | null | undefined): FoodIllustrationResolution {
  const norm = normalizeViName(potName);
  if (hasAnyPhrase(norm, THIT_KHO_TRUNG_PHRASES)) {
    return {
      assetId: 'pot_thit_kho_trung',
      plannedAssetId: 'pot_thit_kho_trung',
      matchLevel: 'exact',
      isReadyInCurrentBuild: true,
      matchedBy: 'canonical_name',
    };
  }
  if (hasAnyPhrase(norm, ['ca kho to', 'ca kho'])) {
    return {
      assetId: 'fallback_meal_bowl',
      plannedAssetId: 'pot_ca_kho_to',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: false,
      matchedBy: 'fallback',
    };
  }
  if (hasAnyPhrase(norm, ['canh chua'])) {
    return {
      assetId: 'fallback_meal_bowl',
      plannedAssetId: 'pot_canh_chua',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: false,
      matchedBy: 'fallback',
    };
  }
  if (hasAnyPhrase(norm, ['canh rau', 'canh cai', 'canh bi'])) {
    return {
      assetId: 'fallback_meal_bowl',
      plannedAssetId: 'pot_canh_rau',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: false,
      matchedBy: 'fallback',
    };
  }
  return {
    assetId: 'fallback_meal_bowl',
    plannedAssetId: 'fallback_pot_clay',
    matchLevel: 'fallback',
    isReadyInCurrentBuild: false,
    matchedBy: 'fallback',
  };
}

/**
 * Phân giải hình minh họa cho món ăn / nguyên liệu.
 * Thứ tự ưu tiên:
 *   1. source_ref tin cậy (khớp 1-1 với foods_v1.csv)
 *   2. Nhãn dinh dưỡng M5 (source='label')
 *   3. Tên món / Nồi chuẩn (ưu tiên cụm nhiều từ trước để tránh xung đột alias)
 *   4. Nguyên liệu cốt lõi có kiểm tra nghiêm ngặt trạng thái Sống / Chín
 *   5. Category fallback trung tính an toàn
 */
export function resolveFoodIllustration(
  query: FoodIllustrationQuery | null | undefined,
): FoodIllustrationResolution {
  if (!query) {
    return {
      assetId: 'fallback_meal_bowl',
      plannedAssetId: 'fallback_meal_bowl',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: true,
      matchedBy: 'fallback',
    };
  }

  const norm = normalizeViName(query.name);

  // 1. Ưu tiên source_ref chuẩn nếu có trong bảng đã xác minh — BẮT BUỘC kiểm tra xung đột state/name trước
  const ref = query.sourceRef?.trim();
  if (ref && Object.prototype.hasOwnProperty.call(SOURCE_REF_ASSET_MAP, ref)) {
    const entry = SOURCE_REF_ASSET_MAP[ref];
    const conflictFallback = resolveSourceRefConflict(entry, norm, query.state);
    if (conflictFallback) {
      return conflictFallback;
    }
    if (AVAILABLE_ILLUSTRATION_IDS.has(entry.plannedAssetId as AvailableIllustrationId)) {
      return {
        assetId: entry.plannedAssetId as AvailableIllustrationId,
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
    return {
      assetId: 'fallback_packaged_item',
      plannedAssetId: 'fallback_packaged_item',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: true,
      matchedBy: 'category',
    };
  }

  // 3. Món ăn & Nồi đặc trưng (kiểm tra cụm dài trước để tránh xung đột với "com", "ga", "banh mi")
  if (norm) {
    if (hasAnyPhrase(norm, ['pho bo', 'pho tai', 'pho chin', 'pho nam', 'pho tai nam'])) {
      return {
        assetId: 'dish_pho_bo',
        plannedAssetId: 'dish_pho_bo',
        matchLevel: norm === 'pho bo' ? 'exact' : 'representative',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'pho bo' ? 'canonical_name' : 'alias',
      };
    }

    if (hasAnyPhrase(norm, ['bun bo hue', 'bun bo'])) {
      return {
        assetId: 'dish_bun_bo_hue',
        plannedAssetId: 'dish_bun_bo_hue',
        matchLevel: 'exact',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'bun bo hue' ? 'canonical_name' : 'alias',
      };
    }

    if (hasAnyPhrase(norm, ['com tam', 'com suon', 'com suon bi cha', 'com tam suon'])) {
      return {
        assetId: 'dish_com_tam',
        plannedAssetId: 'dish_com_tam',
        matchLevel: 'exact',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'com tam' ? 'canonical_name' : 'alias',
      };
    }

    if (hasAnyPhrase(norm, ['com ga', 'com ga xoi mo', 'com ga hoi an', 'com ga luoc'])) {
      return {
        assetId: 'dish_com_ga',
        plannedAssetId: 'dish_com_ga',
        matchLevel: 'exact',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'com ga' ? 'canonical_name' : 'alias',
      };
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
      return {
        assetId: 'dish_banh_mi_thit',
        plannedAssetId: 'dish_banh_mi_thit',
        matchLevel: norm === 'banh mi thit' ? 'exact' : 'representative',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'banh mi thit' ? 'canonical_name' : 'alias',
      };
    }

    if (hasAnyPhrase(norm, ['tra da', 'tra xanh da'])) {
      return {
        assetId: 'dish_tra_da',
        plannedAssetId: 'dish_tra_da',
        matchLevel: 'exact',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'tra da' ? 'canonical_name' : 'alias',
      };
    }

    if (hasAnyPhrase(norm, THIT_KHO_TRUNG_PHRASES)) {
      return {
        assetId: 'pot_thit_kho_trung',
        plannedAssetId: 'pot_thit_kho_trung',
        matchLevel: 'exact',
        isReadyInCurrentBuild: true,
        matchedBy: norm === 'thit kho trung' ? 'canonical_name' : 'alias',
      };
    }

    // Guard ngữ cảnh: nếu là món phức hợp (chưa khớp món hoàn chỉnh ở Bước 3),
    // KHÔNG gán hình nguyên liệu đơn lẻ để tránh hiểu nhầm thành phần phụ là toàn bộ món.
    const isCompositeDish = hasAnyPhrase(norm, COMPOSITE_DISH_MARKERS);

    if (!isCompositeDish) {
      // 4. Nguyên liệu cốt lõi với kiểm soát chặt trạng thái Sống / Chín

      // 4a. Ức gà: CHỈ dùng ảnh ức gà sống (02-uc-ga) khi KHÔNG phải trạng thái chín
      if (hasAnyPhrase(norm, ['uc ga', 'uc ga phi le', 'thit uc ga', 'uc ga khong da'])) {
        const isCooked =
          query.state === 'cooked' || hasAnyPhrase(norm, COOKED_MODIFIER_PHRASES);
        if (isCooked) {
          // TODO(Phase 2D.2): đổi sang ing_chicken_breast_cooked khi Batch 2 sẵn sàng
          return {
            assetId: 'fallback_meal_bowl',
            plannedAssetId: 'ing_chicken_breast_cooked',
            matchLevel: 'fallback',
            isReadyInCurrentBuild: false,
            matchedBy: 'fallback',
          };
        }
        return {
          assetId: 'ing_chicken_breast',
          plannedAssetId: 'ing_chicken_breast',
          matchLevel: 'exact',
          isReadyInCurrentBuild: true,
          matchedBy: norm === 'uc ga phi le' ? 'canonical_name' : 'alias',
        };
      }

      // 4b. Cơm trắng vs Gạo sống: KHÔNG dùng ảnh bát cơm trắng cho gạo sống
      if (hasAnyPhrase(norm, RAW_RICE_PHRASES)) {
        // TODO(Phase 2D.2): đổi sang ing_rice_grain khi Batch 3 sẵn sàng
        return {
          assetId: 'fallback_meal_bowl',
          plannedAssetId: 'ing_rice_grain',
          matchLevel: 'fallback',
          isReadyInCurrentBuild: false,
          matchedBy: 'fallback',
        };
      }
      if (
        norm === 'com' ||
        hasAnyPhrase(norm, ['com trang', 'com gao te', 'com nong', 'com nguoi', 'bat com', 'chen com'])
      ) {
        if (query.state === 'raw') {
          // TODO(Phase 2D.2): đổi sang ing_rice_grain khi Batch 3 sẵn sàng
          return {
            assetId: 'fallback_meal_bowl',
            plannedAssetId: 'ing_rice_grain',
            matchLevel: 'fallback',
            isReadyInCurrentBuild: false,
            matchedBy: 'fallback',
          };
        }
        return {
          assetId: 'ing_white_rice',
          plannedAssetId: 'ing_white_rice',
          matchLevel: 'exact',
          isReadyInCurrentBuild: true,
          matchedBy: norm === 'com trang' ? 'canonical_name' : 'alias',
        };
      }

      // 4c. Trứng: tách riêng trứng ốp la/chiên (chờ Batch 2) khỏi trứng nguyên quả/luộc (03-trung)
      if (hasAnyPhrase(norm, FRIED_EGG_PHRASES)) {
        // TODO(Phase 2D.2): đổi sang ing_egg_fried khi Batch 2 sẵn sàng
        return {
          assetId: 'fallback_meal_bowl',
          plannedAssetId: 'ing_egg_fried',
          matchLevel: 'fallback',
          isReadyInCurrentBuild: false,
          matchedBy: 'fallback',
        };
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
        return {
          assetId: 'ing_eggs',
          plannedAssetId: 'ing_eggs',
          matchLevel: 'exact',
          isReadyInCurrentBuild: true,
          matchedBy: norm === 'trung ga' || norm === 'trung ga luoc' ? 'canonical_name' : 'alias',
        };
      }
      if (hasAnyPhrase(norm, ['trung vit', 'hot vit', 'long trang trung', 'trong trang trung'])) {
        return {
          assetId: 'ing_eggs',
          plannedAssetId: 'ing_eggs',
          matchLevel: 'representative',
          isReadyInCurrentBuild: true,
          matchedBy: 'alias',
        };
      }

      // 4d. Chuối
      if (hasAnyPhrase(norm, ['chuoi', 'chuoi tieu', 'chuoi gia', 'chuoi su', 'chuoi laba', 'chuoi chin'])) {
        return {
          assetId: 'ing_banana',
          plannedAssetId: 'ing_banana',
          matchLevel: 'exact',
          isReadyInCurrentBuild: true,
          matchedBy: norm === 'chuoi tieu' || norm === 'chuoi' ? 'canonical_name' : 'alias',
        };
      }

      // 5. Nhóm danh mục fallback theo ngữ nghĩa tên (chỉ áp dụng khi không phải món phức hợp)
      if (hasAnyPhrase(norm, PACKAGED_PHRASES)) {
        return {
          assetId: 'fallback_packaged_item',
          plannedAssetId: 'fallback_packaged_item',
          matchLevel: 'fallback',
          isReadyInCurrentBuild: true,
          matchedBy: 'category',
        };
      }
      if (hasAnyPhrase(norm, PRODUCE_PHRASES)) {
        return {
          assetId: 'fallback_veg_basket',
          plannedAssetId: 'fallback_veg_basket',
          matchLevel: 'fallback',
          isReadyInCurrentBuild: true,
          matchedBy: 'category',
        };
      }
    }
  }

  // 6. Fallback theo kind / category tường minh
  if (query.kind === 'packaged' || query.category === 'packaged') {
    return {
      assetId: 'fallback_packaged_item',
      plannedAssetId: 'fallback_packaged_item',
      matchLevel: 'fallback',
      isReadyInCurrentBuild: true,
      matchedBy: 'category',
    };
  }
  if (query.category) {
    const catAsset = resolveCategoryIllustration(query.category);
    return {
      assetId: catAsset,
      plannedAssetId: catAsset,
      matchLevel: 'fallback',
      isReadyInCurrentBuild: true,
      matchedBy: 'category',
    };
  }

  // Tránh cảnh báo unused constant nếu giữ lại cho kiểm tra tương lai
  void RAW_MODIFIER_PHRASES;

  return {
    assetId: 'fallback_meal_bowl',
    plannedAssetId: 'fallback_meal_bowl',
    matchLevel: 'fallback',
    isReadyInCurrentBuild: true,
    matchedBy: 'fallback',
  };
}

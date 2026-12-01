/**
 * Static Asset Registry cho LẠNG Illustration System V1 (Phase 2D.1).
 *
 * Mọi lệnh require() ở đây đều tĩnh (tương thích 100% Metro bundler) và CHỈ tham chiếu
 * 42 file PNG 32-bit Lossless đã tồn tại thực tế trong apps/mobile/assets/illustrations/.
 * Tuyệt đối KHÔNG tham chiếu các file Batch 2–4B chưa được sản xuất.
 */
import type { ImageSourcePropType } from 'react-native';
import type { AvailableIllustrationId } from './illustrationResolver';

export const ILLUSTRATION_ASSETS: Readonly<
  Record<AvailableIllustrationId, ImageSourcePropType>
> = {
  // 6 món Việt
  dish_pho_bo: require('../../assets/illustrations/dishes/pho-bo.png'),
  dish_bun_bo_hue: require('../../assets/illustrations/dishes/bun-bo-hue.png'),
  dish_com_tam: require('../../assets/illustrations/dishes/com-tam.png'),
  dish_com_ga: require('../../assets/illustrations/dishes/com-ga.png'),
  dish_banh_mi_thit: require('../../assets/illustrations/dishes/banh-mi-thit.png'),
  dish_tra_da: require('../../assets/illustrations/dishes/tra-da.png'),
  // 4 nguyên liệu P0
  ing_chicken_breast: require('../../assets/illustrations/ingredients/chicken-breast.png'),
  ing_eggs: require('../../assets/illustrations/ingredients/eggs.png'),
  ing_white_rice: require('../../assets/illustrations/ingredients/white-rice.png'),
  ing_banana: require('../../assets/illustrations/ingredients/banana.png'),
  // 1 món Nồi P0
  pot_thit_kho_trung: require('../../assets/illustrations/pots/thit-kho-trung.png'),
  // 3 fallback cốt lõi
  fallback_meal_bowl: require('../../assets/illustrations/fallbacks/meal-bowl.png'),
  fallback_packaged_item: require('../../assets/illustrations/fallbacks/packaged-item.png'),
  fallback_veg_basket: require('../../assets/illustrations/fallbacks/veg-basket.png'),
};

export type EditorialAssetId =
  | 'hero_rice_terrace'
  | 'voice_village_footer'
  | 'botanical_sprig'
  | 'avatar_nature'
  | 'brand_leaf';

export const EDITORIAL_ASSETS: Readonly<Record<EditorialAssetId, ImageSourcePropType>> = {
  hero_rice_terrace: require('../../assets/illustrations/editorial/hero-rice-terrace.png'),
  voice_village_footer: require('../../assets/illustrations/editorial/voice-village-footer.png'),
  botanical_sprig: require('../../assets/illustrations/decorations/botanical-sprig.png'),
  avatar_nature: require('../../assets/illustrations/brand/avatar-nature.png'),
  brand_leaf: require('../../assets/illustrations/decorations/brand-leaf.png'),
};

export type BrandWordmarkVariant = 'leaf' | 'plain';

export const BRAND_WORDMARK_ASSETS: Readonly<
  Record<BrandWordmarkVariant, ImageSourcePropType>
> = {
  leaf: require('../../assets/illustrations/brand/lang-wordmark.png'),
  plain: require('../../assets/illustrations/brand/lang-wordmark-plain.png'),
};

export type AppIconName =
  | 'tab-home'
  | 'tab-home-fill'
  | 'tab-pot'
  | 'tab-pot-fill'
  | 'tab-user'
  | 'tab-user-fill'
  | 'mic'
  | 'camera'
  | 'keyboard'
  | 'stop'
  | 'sparkles'
  | 'sliders'
  | 'edit'
  | 'check'
  | 'close'
  | 'plus'
  | 'minus'
  | 'chevron-right'
  | 'chevron-down'
  | 'settings'
  | 'torch';

export const APP_ICON_ASSETS: Readonly<Record<AppIconName, ImageSourcePropType>> = {
  'tab-home': require('../../assets/illustrations/icons/tab-home.png'),
  'tab-home-fill': require('../../assets/illustrations/icons/tab-home-fill.png'),
  'tab-pot': require('../../assets/illustrations/icons/tab-pot.png'),
  'tab-pot-fill': require('../../assets/illustrations/icons/tab-pot-fill.png'),
  'tab-user': require('../../assets/illustrations/icons/tab-user.png'),
  'tab-user-fill': require('../../assets/illustrations/icons/tab-user-fill.png'),
  mic: require('../../assets/illustrations/icons/mic.png'),
  camera: require('../../assets/illustrations/icons/camera.png'),
  keyboard: require('../../assets/illustrations/icons/keyboard.png'),
  stop: require('../../assets/illustrations/icons/stop.png'),
  sparkles: require('../../assets/illustrations/icons/sparkles.png'),
  sliders: require('../../assets/illustrations/icons/sliders.png'),
  edit: require('../../assets/illustrations/icons/edit.png'),
  check: require('../../assets/illustrations/icons/check.png'),
  close: require('../../assets/illustrations/icons/close.png'),
  plus: require('../../assets/illustrations/icons/plus.png'),
  minus: require('../../assets/illustrations/icons/minus.png'),
  'chevron-right': require('../../assets/illustrations/icons/chevron-right.png'),
  'chevron-down': require('../../assets/illustrations/icons/chevron-down.png'),
  settings: require('../../assets/illustrations/icons/settings.png'),
  torch: require('../../assets/illustrations/icons/torch.png'),
};

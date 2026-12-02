/**
 * Static Asset Registry cho LẠNG Illustration System V1 (Phase 2D.2).
 *
 * Mọi lệnh require() ở đây đều tĩnh (tương thích 100% Metro bundler) và tham chiếu
 * chính xác 82 file PNG 32-bit Lossless (D08/D10) đang tồn tại thực tế trong
 * apps/mobile/assets/illustrations/ (58 ảnh màu nước P0/P1 + 24 vector nội bộ).
 * Tuyệt đối KHÔNG tham chiếu tài nguyên P2/M6 hoặc vnlogos Pro.
 */
import type { ImageSourcePropType } from 'react-native';
import type { AvailableIllustrationId } from './illustrationResolver';

export const ILLUSTRATION_ASSETS: Readonly<
  Record<AvailableIllustrationId, ImageSourcePropType>
> = {
  // 6 món Việt (P0 + Batch 1)
  dish_pho_bo: require('../../assets/illustrations/dishes/pho-bo.png'),
  dish_bun_bo_hue: require('../../assets/illustrations/dishes/bun-bo-hue.png'),
  dish_com_tam: require('../../assets/illustrations/dishes/com-tam.png'),
  dish_com_ga: require('../../assets/illustrations/dishes/com-ga.png'),
  dish_banh_mi_thit: require('../../assets/illustrations/dishes/banh-mi-thit.png'),
  dish_tra_da: require('../../assets/illustrations/dishes/tra-da.png'),

  // 37 nguyên liệu (4 P0 + 33 Batch 2–4B)
  ing_chicken_breast: require('../../assets/illustrations/ingredients/chicken-breast.png'),
  ing_chicken_breast_cooked: require('../../assets/illustrations/ingredients/chicken-breast-cooked.png'),
  ing_chicken_drumstick: require('../../assets/illustrations/ingredients/chicken-drumstick.png'),
  ing_pork_belly: require('../../assets/illustrations/ingredients/pork-belly.png'),
  ing_pork_cooked: require('../../assets/illustrations/ingredients/pork-cooked.png'),
  ing_pork_lean: require('../../assets/illustrations/ingredients/pork-lean.png'),
  ing_beef: require('../../assets/illustrations/ingredients/beef.png'),
  ing_beef_cooked: require('../../assets/illustrations/ingredients/beef-cooked.png'),
  ing_eggs: require('../../assets/illustrations/ingredients/eggs.png'),
  ing_egg_fried: require('../../assets/illustrations/ingredients/egg-fried.png'),
  ing_tofu: require('../../assets/illustrations/ingredients/tofu.png'),
  ing_fish_white_fillet: require('../../assets/illustrations/ingredients/fish-white-fillet.png'),
  ing_salmon: require('../../assets/illustrations/ingredients/salmon.png'),
  ing_fish_whole: require('../../assets/illustrations/ingredients/fish-whole.png'),
  ing_canned_tuna: require('../../assets/illustrations/ingredients/canned-tuna.png'),
  ing_shrimp: require('../../assets/illustrations/ingredients/shrimp.png'),
  ing_white_rice: require('../../assets/illustrations/ingredients/white-rice.png'),
  ing_rice_grain: require('../../assets/illustrations/ingredients/rice-grain.png'),
  ing_fresh_noodles: require('../../assets/illustrations/ingredients/fresh-noodles.png'),
  ing_sweet_potato: require('../../assets/illustrations/ingredients/sweet-potato.png'),
  ing_oats: require('../../assets/illustrations/ingredients/oats.png'),
  ing_bread: require('../../assets/illustrations/ingredients/bread.png'),
  ing_banana: require('../../assets/illustrations/ingredients/banana.png'),
  ing_guava: require('../../assets/illustrations/ingredients/guava.png'),
  ing_apple: require('../../assets/illustrations/ingredients/apple.png'),
  ing_milk_carton: require('../../assets/illustrations/ingredients/milk-carton.png'),
  ing_yogurt: require('../../assets/illustrations/ingredients/yogurt.png'),
  ing_whey_protein: require('../../assets/illustrations/ingredients/whey-protein.png'),
  ing_peanut_butter: require('../../assets/illustrations/ingredients/peanut-butter.png'),
  ing_leafy_greens: require('../../assets/illustrations/ingredients/leafy-greens.png'),
  ing_leafy_greens_boiled: require('../../assets/illustrations/ingredients/leafy-greens-boiled.png'),
  ing_broccoli: require('../../assets/illustrations/ingredients/broccoli.png'),
  ing_tomato: require('../../assets/illustrations/ingredients/tomato.png'),
  ing_cucumber: require('../../assets/illustrations/ingredients/cucumber.png'),
  ing_cooking_oil: require('../../assets/illustrations/ingredients/cooking-oil.png'),
  ing_fish_sauce: require('../../assets/illustrations/ingredients/fish-sauce.png'),
  ing_seasoning: require('../../assets/illustrations/ingredients/seasoning.png'),

  // 5 món Nồi (1 P0 + 4 Batch 4B)
  pot_thit_kho_trung: require('../../assets/illustrations/pots/thit-kho-trung.png'),
  pot_ca_kho_to: require('../../assets/illustrations/pots/ca-kho-to.png'),
  pot_canh_rau: require('../../assets/illustrations/pots/canh-rau.png'),
  pot_canh_chua: require('../../assets/illustrations/pots/canh-chua.png'),
  pot_mon_xao: require('../../assets/illustrations/pots/mon-xao.png'),

  // 6 fallback cốt lõi & mở rộng (3 Batch 1 + 3 Batch 2/3/4B — D12)
  fallback_meal_bowl: require('../../assets/illustrations/fallbacks/meal-bowl.png'),
  fallback_packaged_item: require('../../assets/illustrations/fallbacks/packaged-item.png'),
  fallback_veg_basket: require('../../assets/illustrations/fallbacks/veg-basket.png'),
  fallback_protein_group: require('../../assets/illustrations/fallbacks/protein-group.png'),
  fallback_carb_group: require('../../assets/illustrations/fallbacks/carb-group.png'),
  fallback_pot_clay: require('../../assets/illustrations/fallbacks/pot-clay.png'),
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

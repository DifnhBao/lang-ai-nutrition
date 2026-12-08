import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ParseResponse } from '../shared/schemas/parse';
import type { PotWithIngredients } from '../lib/api';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { PotsPreview, type PotsPreviewCase } from './PotsPreview';
import { PantryPreview } from './PantryPreview';
import { ProfilePreview, type ProfilePreviewCase } from './ProfilePreview';
import {
  BORDER_WIDTH,
  calcBmi,
  COLORS,
  formatViDecimal,
  formatVietnamFullDate,
  formatViNumber,
  RADII,
  SPACE,
  TABULAR_NUMS,
  TOUCH_TARGET,
} from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import {
  BottomSheetModal,
  CalorieRing,
  EmptyStateCard,
  MacroProgressBar,
  PrimaryButton,
  SegmentedControl,
  StatusBanner,
  SurfaceCard,
} from '../components/ui';
import {
  AppIcon,
  BrandWordmark,
  CategoryIllustration,
  EditorialIllustration,
  FoodIllustration,
} from '../components/illustrations';
import {
  resolveFoodIllustration,
  type AppIconName,
  type AvailableIllustrationId,
  type FoodIllustrationQuery,
} from '../assets';

interface DesignSystemPreviewScreenProps {
  onBack: () => void;
}

const SWATCHES: ReadonlyArray<{ name: string; hex: string; lightText?: boolean }> = [
  { name: 'Forest Green', hex: COLORS.forest, lightText: true },
  { name: 'Warm Ivory', hex: COLORS.canvas },
  { name: 'Soft Sage', hex: COLORS.sage },
  { name: 'Fresh Lime', hex: COLORS.lime },
  { name: 'Natural Sand', hex: COLORS.sand },
  { name: 'Deep Ink', hex: COLORS.ink, lightText: true },
  { name: 'Protein', hex: COLORS.protein, lightText: true },
  { name: 'Carb', hex: COLORS.carb, lightText: true },
  { name: 'Fat', hex: COLORS.fat, lightText: true },
];

const RING_CASES: ReadonlyArray<{
  label: string;
  consumed: number | null;
  target: number | null;
}> = [
  { label: '0% (Trống)', consumed: 0, target: 2480 },
  { label: '25%', consumed: 620, target: 2480 },
  { label: '50%', consumed: 1240, target: 2480 },
  { label: '75%', consumed: 1860, target: 2480 },
  { label: '100% (Đủ)', consumed: 2480, target: 2480 },
  { label: 'Vượt (+240)', consumed: 2720, target: 2480 },
  { label: 'Mục tiêu = 0', consumed: 0, target: 0 },
  { label: 'Thiếu dữ liệu', consumed: 450, target: null },
];

const PREVIEW_ILLUSTRATIONS: ReadonlyArray<{
  id: AvailableIllustrationId;
  label: string;
}> = [
  { id: 'dish_pho_bo', label: 'Phở bò' },
  { id: 'dish_bun_bo_hue', label: 'Bún bò Huế' },
  { id: 'dish_com_tam', label: 'Cơm tấm' },
  { id: 'dish_com_ga', label: 'Cơm gà' },
  { id: 'dish_banh_mi_thit', label: 'Bánh mì thịt' },
  { id: 'dish_tra_da', label: 'Trà đá' },
  { id: 'ing_chicken_breast', label: 'Ức gà sống' },
  { id: 'ing_eggs', label: 'Trứng gà' },
  { id: 'ing_white_rice', label: 'Cơm trắng' },
  { id: 'ing_banana', label: 'Chuối' },
  { id: 'pot_thit_kho_trung', label: 'Thịt kho trứng' },
  { id: 'fallback_meal_bowl', label: 'Fallback Bát' },
  { id: 'fallback_packaged_item', label: 'Fallback Hũ' },
  { id: 'fallback_veg_basket', label: 'Fallback Rau' },
];

const PREVIEW_ICONS: ReadonlyArray<AppIconName> = [
  'tab-home',
  'tab-home-fill',
  'tab-pot',
  'tab-pot-fill',
  'tab-user',
  'tab-user-fill',
  'mic',
  'camera',
  'keyboard',
  'stop',
  'sparkles',
  'sliders',
  'edit',
  'check',
  'close',
  'plus',
  'minus',
  'chevron-right',
  'chevron-down',
  'settings',
  'torch',
];

const RESOLVER_DEMO_CASES: ReadonlyArray<{
  label: string;
  stateBadge?: string;
  query: FoodIllustrationQuery;
}> = [
  { label: 'Phở bò (Món chính)', query: { name: 'Phở bò', kind: 'dish' } },
  { label: 'Ức gà phi lê', stateBadge: 'Sống', query: { name: 'Ức gà phi lê', sourceRef: 'FDC-171077', state: 'raw' } },
  { label: 'Ức gà luộc (Batch 2)', stateBadge: 'Chín', query: { name: 'Ức gà luộc', sourceRef: 'FDC-171477', state: 'cooked' } },
  { label: 'Cơm trắng', stateBadge: 'Chín', query: { name: 'Cơm trắng', sourceRef: 'VN-C01C', state: 'cooked' } },
  { label: 'Gạo tẻ (Batch 3)', stateBadge: 'Sống', query: { name: 'Gạo tẻ', sourceRef: 'VN-C01', state: 'raw' } },
  { label: 'Trứng gà luộc', stateBadge: 'Chín', query: { name: 'Trứng gà luộc', sourceRef: 'FDC-173424', state: 'cooked' } },
  { label: 'Trứng gà ốp la (Batch 2)', stateBadge: 'Chín', query: { name: 'Trứng gà ốp la', sourceRef: 'FDC-173423', state: 'cooked' } },
  { label: 'Nhãn dinh dưỡng M5', query: { name: 'Sữa hạt dinh dưỡng', source: 'label', kind: 'packaged' } },
  { label: 'Rau muống luộc (Batch 4A)', stateBadge: 'Chín', query: { name: 'Rau muống luộc', sourceRef: 'VN-V01C', state: 'cooked' } },
  { label: 'Món lạ / Thiếu dữ liệu', query: { name: '' } },
];

const PHASE_2D2_BATCHES: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ id: AvailableIllustrationId; label: string }>;
}> = [
  {
    title: 'Batch 2 — Đạm thịt, trứng & đậu (10 ảnh)',
    items: [
      { id: 'ing_chicken_breast_cooked', label: 'Ức gà chín' },
      { id: 'ing_chicken_drumstick', label: 'Đùi gà sống' },
      { id: 'ing_pork_belly', label: 'Ba chỉ sống' },
      { id: 'ing_pork_cooked', label: 'Thịt heo chín' },
      { id: 'ing_pork_lean', label: 'Thịt nạc sống' },
      { id: 'ing_beef', label: 'Thịt bò sống' },
      { id: 'ing_beef_cooked', label: 'Thịt bò chín' },
      { id: 'ing_egg_fried', label: 'Trứng ốp la' },
      { id: 'ing_tofu', label: 'Đậu phụ trắng' },
      { id: 'fallback_protein_group', label: 'Fallback Đạm' },
    ],
  },
  {
    title: 'Batch 3 — Cá hải sản & tinh bột (11 ảnh)',
    items: [
      { id: 'ing_fish_white_fillet', label: 'Phi lê cá trắng' },
      { id: 'ing_salmon', label: 'Cá hồi sống' },
      { id: 'ing_fish_whole', label: 'Cá nguyên con' },
      { id: 'ing_canned_tuna', label: 'Cá ngừ hộp' },
      { id: 'ing_shrimp', label: 'Tôm luộc' },
      { id: 'ing_rice_grain', label: 'Gạo tẻ sống' },
      { id: 'ing_fresh_noodles', label: 'Bún/Phở tươi' },
      { id: 'ing_sweet_potato', label: 'Khoai lang' },
      { id: 'ing_oats', label: 'Yến mạch' },
      { id: 'ing_bread', label: 'Bánh mì không' },
      { id: 'fallback_carb_group', label: 'Fallback Tinh bột' },
    ],
  },
  {
    title: 'Batch 4A — Sữa, gym, trái cây & rau (9 ảnh)',
    items: [
      { id: 'ing_guava', label: 'Ổi' },
      { id: 'ing_apple', label: 'Táo' },
      { id: 'ing_milk_carton', label: 'Sữa tươi' },
      { id: 'ing_yogurt', label: 'Sữa chua' },
      { id: 'ing_whey_protein', label: 'Whey protein' },
      { id: 'ing_peanut_butter', label: 'Bơ đậu phộng' },
      { id: 'ing_leafy_greens', label: 'Rau lá sống' },
      { id: 'ing_leafy_greens_boiled', label: 'Rau luộc chín' },
      { id: 'ing_broccoli', label: 'Bông cải xanh' },
    ],
  },
  {
    title: 'Batch 4B — Gia vị, rau quả & Nồi (10 ảnh)',
    items: [
      { id: 'ing_tomato', label: 'Cà chua' },
      { id: 'ing_cucumber', label: 'Dưa chuột' },
      { id: 'ing_cooking_oil', label: 'Dầu ăn' },
      { id: 'ing_fish_sauce', label: 'Nước mắm' },
      { id: 'ing_seasoning', label: 'Đường/Hạt nêm' },
      { id: 'pot_ca_kho_to', label: 'Cá kho tộ' },
      { id: 'pot_canh_rau', label: 'Canh rau' },
      { id: 'pot_canh_chua', label: 'Canh chua' },
      { id: 'pot_mon_xao', label: 'Món xào' },
      { id: 'fallback_pot_clay', label: 'Fallback Nồi' },
    ],
  },
];

const RAW_COOKED_PAIRS: ReadonlyArray<{
  title: string;
  rawId: AvailableIllustrationId;
  rawLabel: string;
  cookedId: AvailableIllustrationId;
  cookedLabel: string;
}> = [
  { title: 'Ức gà', rawId: 'ing_chicken_breast', rawLabel: 'Sống', cookedId: 'ing_chicken_breast_cooked', cookedLabel: 'Chín' },
  { title: 'Thịt ba chỉ', rawId: 'ing_pork_belly', rawLabel: 'Sống', cookedId: 'ing_pork_cooked', cookedLabel: 'Chín' },
  { title: 'Thịt bò', rawId: 'ing_beef', rawLabel: 'Sống', cookedId: 'ing_beef_cooked', cookedLabel: 'Chín' },
  { title: 'Trứng gà', rawId: 'ing_eggs', rawLabel: 'Luộc', cookedId: 'ing_egg_fried', cookedLabel: 'Ốp la' },
  { title: 'Gạo / Cơm', rawId: 'ing_rice_grain', rawLabel: 'Gạo sống', cookedId: 'ing_white_rice', cookedLabel: 'Cơm chín' },
  { title: 'Rau muống', rawId: 'ing_leafy_greens', rawLabel: 'Sống', cookedId: 'ing_leafy_greens_boiled', cookedLabel: 'Luộc chín' },
];

const D11_INTENTIONAL_FALLBACK_CASES: ReadonlyArray<{
  label: string;
  reason: string;
  query: FoodIllustrationQuery;
}> = [
  { label: 'Tôm thẻ tươi (raw)', reason: 'D11.2 · Không dùng tôm chín đỏ cam', query: { name: 'Tôm thẻ tươi', sourceRef: 'VN-F05', state: 'raw' } },
  { label: 'Cá hồi áp chảo (cooked)', reason: 'D11.3 · Không dùng cá hồi sống', query: { name: 'Cá hồi áp chảo', sourceRef: 'FDC-175168', state: 'cooked' } },
  { label: 'Cá basa chín (cooked)', reason: 'D11.3 · Không dùng phi lê sống', query: { name: 'Cá basa chín', sourceRef: 'VN-F01C', state: 'cooked' } },
  { label: 'Đậu phụ chiên (cooked)', reason: 'D11.3 · Không dùng đậu phụ trắng sống', query: { name: 'Đậu phụ chiên', sourceRef: 'VN-D01C', state: 'cooked' } },
  { label: 'Canh gà (món canh)', reason: 'Guard · Tách khỏi cánh gà', query: { name: 'Canh gà' } },
  { label: 'Mì tôm (món ghép)', reason: 'Guard · Không nhầm với tôm', query: { name: 'Mì tôm' } },
];

type Phase5PreviewCaseId =
  | 'meal_standard'
  | 'meal_long_list'
  | 'ai_estimate_candidates'
  | 'oil_suggestion'
  | 'decomposed_dish'
  | 'eat_from_pot'
  | 'cook_pot'
  | 'skeleton'
  | 'empty'
  | 'save_error_busy';

const DEV_PARSE_META: ParseResponse['meta'] = {
  model: 'dev-local-fixture',
  escalated: false,
  latency_ms: { llm: 0, embed: 0, match: 0, total: 0 },
};

const DEV_ACTIVE_POTS: ReadonlyArray<PotWithIngredients> = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    user_id: '00000000-0000-4000-8000-000000000001',
    name: 'Thịt ba chỉ kho trứng vịt',
    cooking_method: 'kho',
    total_raw_grams: 1360,
    total_cooked_grams: null,
    planned_servings: 4,
    consumed_fraction: 0.25,
    total_kcal: 3420,
    total_protein_g: 186,
    total_carb_g: 28,
    total_fat_g: 284,
    status: 'active',
    cooked_at: '2026-12-02T05:00:00+07:00',
    client_id: '00000000-0000-4000-8000-000000000201',
    pot_ingredients: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    user_id: '00000000-0000-4000-8000-000000000001',
    name: 'Cá kho tộ',
    cooking_method: 'kho',
    total_raw_grams: 1000,
    total_cooked_grams: 900,
    planned_servings: 3,
    consumed_fraction: 0,
    total_kcal: 1620,
    total_protein_g: 192,
    total_carb_g: 24,
    total_fat_g: 84,
    status: 'active',
    cooked_at: '2026-12-02T06:00:00+07:00',
    client_id: '00000000-0000-4000-8000-000000000202',
    pot_ingredients: [],
  },
];

function buildDevPhase5Fixture(caseId: Phase5PreviewCaseId): {
  loading: boolean;
  inputKind: 'text' | 'audio';
  parseResult: ParseResponse | null;
} {
  if (caseId === 'skeleton') {
    return { loading: true, inputKind: 'text', parseResult: null };
  }

  if (caseId === 'empty') {
    return {
      loading: false,
      inputKind: 'text',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000901',
        transcript: 'Hôm nay uống nước lọc thôi',
        intent: 'meal',
        items: [],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'meal_standard') {
    return {
      loading: false,
      inputKind: 'audio',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000902',
        transcript: 'Trưa nay ăn hai bát cơm trắng, hai lạng ức gà, đĩa rau muống luộc và một quả chuối.',
        intent: 'meal',
        items: [
          {
            raw_name: 'cơm trắng',
            grams: 360,
            state: 'cooked',
            confidence: 0.96,
            match: {
              food_id: '00000000-0000-4000-8000-000000001001',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001001',
                  name_vi: 'Cơm trắng',
                  state: 'cooked',
                  source: 'vn_fct',
                  score: 0.98,
                  in_pantry: false,
                  is_custom: false,
                  cooked_yield_factor: 2.5,
                  per_100g: { kcal: 130, protein_g: 2.7, carb_g: 28.2, fat_g: 0.3, edible_ratio: 1, cooked_yield_factor: 2.5 },
                },
              ],
            },
            nutrition: { kcal: 468, protein_g: 9.7, carb_g: 101.5, fat_g: 1.1 },
            flags: [],
          },
          {
            raw_name: 'ức gà',
            grams: 200,
            state: 'cooked',
            confidence: 0.95,
            match: {
              food_id: '00000000-0000-4000-8000-000000001002',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001002',
                  name_vi: 'Ức gà phi lê',
                  state: 'raw',
                  source: 'usda',
                  score: 0.94,
                  in_pantry: true,
                  is_custom: false,
                  cooked_yield_factor: 0.75,
                  per_100g: { kcal: 120, protein_g: 22.5, carb_g: 0, fat_g: 2.6, edible_ratio: 1, cooked_yield_factor: 0.75 },
                },
              ],
            },
            nutrition: { kcal: 320, protein_g: 60, carb_g: 0, fat_g: 6.9 },
            flags: [],
          },
          {
            raw_name: 'rau muống luộc',
            grams: 150,
            state: 'cooked',
            confidence: 0.93,
            match: {
              food_id: '00000000-0000-4000-8000-000000001003',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001003',
                  name_vi: 'Rau muống luộc',
                  state: 'cooked',
                  source: 'vn_fct',
                  score: 0.96,
                  in_pantry: false,
                  is_custom: false,
                  cooked_yield_factor: 0.85,
                  per_100g: { kcal: 25, protein_g: 2.8, carb_g: 3.1, fat_g: 0.2, edible_ratio: 1, cooked_yield_factor: 0.85 },
                },
              ],
            },
            nutrition: { kcal: 37.5, protein_g: 4.2, carb_g: 4.7, fat_g: 0.3 },
            flags: [],
          },
          {
            raw_name: 'chuối tiêu',
            grams: 110,
            state: 'raw',
            confidence: 0.97,
            match: {
              food_id: '00000000-0000-4000-8000-000000001004',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001004',
                  name_vi: 'Chuối tiêu',
                  state: 'raw',
                  source: 'vn_fct',
                  score: 0.97,
                  in_pantry: false,
                  is_custom: false,
                  cooked_yield_factor: null,
                  per_100g: { kcal: 97, protein_g: 1.5, carb_g: 22.2, fat_g: 0.4, edible_ratio: 0.72 },
                },
              ],
            },
            nutrition: { kcal: 76.8, protein_g: 1.2, carb_g: 17.6, fat_g: 0.3 },
            flags: [],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'meal_long_list') {
    const longFoods: Array<{
      id: string;
      name: string;
      state: 'raw' | 'cooked' | 'na';
      source: 'vn_fct' | 'usda' | 'label' | 'user';
      grams: number;
      kcal100: number;
      p100: number;
      c100: number;
      f100: number;
    }> = [
      { id: '00000000-0000-4000-8000-000000001101', name: 'Bánh mì trắng Việt Nam giòn đặc ruột', state: 'cooked', source: 'vn_fct', grams: 120, kcal100: 249, p100: 7.9, c100: 52.6, f100: 0.8 },
      { id: '00000000-0000-4000-8000-000000001102', name: 'Cá ngừ đóng hộp ngâm nước nguyên miếng', state: 'na', source: 'usda', grams: 140, kcal100: 116, p100: 25.5, c100: 0, f100: 0.8 },
      { id: '00000000-0000-4000-8000-000000001103', name: 'Thịt nạc vai heo chín thái lát', state: 'cooked', source: 'usda', grams: 150, kcal100: 215, p100: 26, c100: 0, f100: 12 },
      { id: '00000000-0000-4000-8000-000000001104', name: 'Sữa chua không đường lên men tự nhiên', state: 'na', source: 'label', grams: 100, kcal100: 62, p100: 3.6, c100: 4.8, f100: 3.2 },
      { id: '00000000-0000-4000-8000-000000001105', name: 'Khoai lang luộc mật dẻo', state: 'cooked', source: 'vn_fct', grams: 200, kcal100: 119, p100: 0.8, c100: 28.5, f100: 0.2 },
      { id: '00000000-0000-4000-8000-000000001106', name: 'Bông cải xanh luộc chín tới', state: 'cooked', source: 'usda', grams: 150, kcal100: 35, p100: 2.4, c100: 7.2, f100: 0.4 },
      { id: '00000000-0000-4000-8000-000000001107', name: 'Bơ đậu phộng nguyên chất không đường', state: 'na', source: 'user', grams: 30, kcal100: 588, p100: 25, c100: 20, f100: 50 },
    ];
    return {
      loading: false,
      inputKind: 'text',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000903',
        intent: 'meal',
        items: longFoods.map((f) => ({
          raw_name: f.name,
          grams: f.grams,
          state: f.state,
          confidence: 0.92,
          match: {
            food_id: f.id,
            candidates: [
              {
                food_id: f.id,
                name_vi: f.name,
                state: f.state,
                source: f.source,
                score: 0.93,
                in_pantry: false,
                is_custom: f.source === 'user',
                per_100g: { kcal: f.kcal100, protein_g: f.p100, carb_g: f.c100, fat_g: f.f100, edible_ratio: 1 },
              },
            ],
          },
          nutrition: {
            kcal: Math.round((f.kcal100 * f.grams) / 10) / 10,
            protein_g: Math.round((f.p100 * f.grams) / 10) / 10,
            carb_g: Math.round((f.c100 * f.grams) / 10) / 10,
            fat_g: Math.round((f.f100 * f.grams) / 10) / 10,
          },
          flags: [],
        })),
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'ai_estimate_candidates') {
    return {
      loading: false,
      inputKind: 'audio',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000904',
        transcript: 'Tối ăn một cái xúc xích, miếng cá hồi áp chảo với một phần thịt nguội',
        intent: 'meal',
        questions: ['Phần xúc xích bạn ăn là loại lớn (80g) hay cây nhỏ (50g)?'],
        items: [
          {
            raw_name: 'xúc xích',
            grams: 50,
            state: 'cooked',
            confidence: 0.52,
            match: {
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001201',
                  name_vi: 'Thịt ba chỉ chín',
                  state: 'cooked',
                  source: 'vn_fct',
                  score: 0.56,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 394, protein_g: 16.5, carb_g: 0, fat_g: 36, edible_ratio: 1 },
                },
                {
                  food_id: '00000000-0000-4000-8000-000000001202',
                  name_vi: 'Thịt nạc vai heo chín',
                  state: 'cooked',
                  source: 'usda',
                  score: 0.52,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 215, protein_g: 26, carb_g: 0, fat_g: 12, edible_ratio: 1 },
                },
                {
                  food_id: '00000000-0000-4000-8000-000000001203',
                  name_vi: 'Ức gà luộc',
                  state: 'cooked',
                  source: 'usda',
                  score: 0.48,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 165, protein_g: 31, carb_g: 0, fat_g: 3.6, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 130, protein_g: 6.5, carb_g: 2, fat_g: 10.5 },
            flags: ['ai_estimate', 'low_confidence'],
          },
          {
            raw_name: 'cá hồi áp chảo',
            grams: 150,
            state: 'cooked',
            confidence: 0.65,
            match: {
              food_id: '00000000-0000-4000-8000-000000001204',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001204',
                  name_vi: 'Cá hồi áp chảo',
                  state: 'cooked',
                  source: 'usda',
                  score: 0.72,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 206, protein_g: 22.1, carb_g: 0, fat_g: 12.4, edible_ratio: 1 },
                },
                {
                  food_id: '00000000-0000-4000-8000-000000001205',
                  name_vi: 'Cá hồi phi lê',
                  state: 'raw',
                  source: 'usda',
                  score: 0.68,
                  in_pantry: false,
                  is_custom: false,
                  cooked_yield_factor: 0.8,
                  per_100g: { kcal: 208, protein_g: 20.4, carb_g: 0, fat_g: 13.4, edible_ratio: 1, cooked_yield_factor: 0.8 },
                },
              ],
            },
            nutrition: { kcal: 309, protein_g: 33.2, carb_g: 0, fat_g: 18.6 },
            flags: ['low_confidence'],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'oil_suggestion') {
    return {
      loading: false,
      inputKind: 'text',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000905',
        intent: 'meal',
        items: [
          {
            raw_name: 'thịt bò xào',
            grams: 150,
            state: 'cooked',
            confidence: 0.91,
            match: {
              food_id: '00000000-0000-4000-8000-000000001301',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001301',
                  name_vi: 'Thịt bò chín',
                  state: 'cooked',
                  source: 'usda',
                  score: 0.91,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 250, protein_g: 26, carb_g: 0, fat_g: 15, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 375, protein_g: 39, carb_g: 0, fat_g: 22.5 },
            flags: [],
          },
          {
            raw_name: 'dầu ăn',
            grams: 10,
            state: 'na',
            confidence: 0.85,
            match: {
              food_id: '00000000-0000-4000-8000-000000001302',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001302',
                  name_vi: 'Dầu ăn thực vật',
                  state: 'na',
                  source: 'vn_fct',
                  score: 0.99,
                  in_pantry: true,
                  is_custom: false,
                  per_100g: { kcal: 900, protein_g: 0, carb_g: 0, fat_g: 100, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 90, protein_g: 0, carb_g: 0, fat_g: 10 },
            flags: ['oil_suggestion'],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'decomposed_dish') {
    return {
      loading: false,
      inputKind: 'audio',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000906',
        transcript: 'Sáng ăn một tô bún bò Huế với một ly trà đá',
        intent: 'meal',
        items: [
          {
            raw_name: 'bún tươi',
            grams: 220,
            state: 'cooked',
            confidence: 0.9,
            decomposed_from: 'Bún bò Huế',
            match: {
              food_id: '00000000-0000-4000-8000-000000001401',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001401',
                  name_vi: 'Bún tươi',
                  state: 'cooked',
                  source: 'vn_fct',
                  score: 0.96,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 110, protein_g: 1.7, carb_g: 25.7, fat_g: 0, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 242, protein_g: 3.7, carb_g: 56.5, fat_g: 0 },
            flags: ['decomposed'],
          },
          {
            raw_name: 'thịt bò chín',
            grams: 100,
            state: 'cooked',
            confidence: 0.88,
            decomposed_from: 'Bún bò Huế',
            match: {
              food_id: '00000000-0000-4000-8000-000000001402',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001402',
                  name_vi: 'Thịt bò chín',
                  state: 'cooked',
                  source: 'usda',
                  score: 0.92,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 250, protein_g: 26, carb_g: 0, fat_g: 15, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 250, protein_g: 26, carb_g: 0, fat_g: 15 },
            flags: ['decomposed'],
          },
          {
            raw_name: 'trà đá',
            grams: 250,
            state: 'na',
            confidence: 0.95,
            match: {
              food_id: '00000000-0000-4000-8000-000000001403',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001403',
                  name_vi: 'Trà đá',
                  state: 'na',
                  source: 'vn_fct',
                  score: 0.95,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 2, protein_g: 0, carb_g: 0.5, fat_g: 0, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 5, protein_g: 0, carb_g: 1.3, fat_g: 0 },
            flags: [],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'eat_from_pot') {
    return {
      loading: false,
      inputKind: 'audio',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000907',
        transcript: 'Trưa ăn một phần ba nồi thịt kho trứng, 250g nồi cá kho tộ và 1 bát cơm',
        intent: 'eat_from_pot',
        items: [
          {
            raw_name: 'nồi thịt kho trứng',
            grams: 0,
            portion_fraction: 1 / 3,
            state: 'cooked',
            confidence: 0.92,
            match: {
              pot_id: DEV_ACTIVE_POTS[0].id,
              candidates: [],
            },
            nutrition: { kcal: 1140, protein_g: 62, carb_g: 9.3, fat_g: 94.7 },
            flags: [],
          },
          {
            raw_name: 'nồi cá kho tộ',
            grams: 250,
            portion_fraction: 250 / 900,
            state: 'cooked',
            confidence: 0.9,
            match: {
              pot_id: DEV_ACTIVE_POTS[1].id,
              candidates: [],
            },
            nutrition: { kcal: 450, protein_g: 53.3, carb_g: 6.7, fat_g: 23.3 },
            flags: [],
          },
          {
            raw_name: 'cơm trắng',
            grams: 180,
            state: 'cooked',
            confidence: 0.97,
            match: {
              food_id: '00000000-0000-4000-8000-000000001501',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001501',
                  name_vi: 'Cơm trắng',
                  state: 'cooked',
                  source: 'vn_fct',
                  score: 0.98,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 130, protein_g: 2.7, carb_g: 28.2, fat_g: 0.3, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 234, protein_g: 4.9, carb_g: 50.8, fat_g: 0.5 },
            flags: [],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  if (caseId === 'cook_pot') {
    return {
      loading: false,
      inputKind: 'audio',
      parseResult: {
        request_id: '00000000-0000-4000-8000-000000000908',
        transcript: 'Kho một cân thịt ba chỉ với sáu quả trứng vịt ăn bốn bữa',
        intent: 'cook',
        cooking_method: 'kho',
        pot_name: 'Thịt ba chỉ kho trứng vịt',
        planned_servings: 4,
        items: [
          {
            raw_name: 'thịt ba chỉ',
            grams: 1000,
            state: 'raw',
            confidence: 0.96,
            match: {
              food_id: '00000000-0000-4000-8000-000000001601',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001601',
                  name_vi: 'Thịt ba chỉ',
                  state: 'raw',
                  source: 'vn_fct',
                  score: 0.98,
                  in_pantry: false,
                  is_custom: false,
                  cooked_yield_factor: 0.72,
                  per_100g: { kcal: 260, protein_g: 16.5, carb_g: 0, fat_g: 21.5, edible_ratio: 1, cooked_yield_factor: 0.72 },
                },
              ],
            },
            nutrition: { kcal: 2600, protein_g: 165, carb_g: 0, fat_g: 215 },
            flags: [],
          },
          {
            raw_name: 'trứng vịt',
            grams: 420,
            state: 'raw',
            confidence: 0.95,
            match: {
              food_id: '00000000-0000-4000-8000-000000001602',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001602',
                  name_vi: 'Trứng vịt',
                  state: 'raw',
                  source: 'vn_fct',
                  score: 0.97,
                  in_pantry: false,
                  is_custom: false,
                  per_100g: { kcal: 184, protein_g: 13, carb_g: 1, fat_g: 14.2, edible_ratio: 0.88 },
                },
              ],
            },
            nutrition: { kcal: 680.1, protein_g: 48, carb_g: 3.7, fat_g: 52.5 },
            flags: [],
          },
          {
            raw_name: 'dầu ăn',
            grams: 10,
            state: 'na',
            confidence: 0.85,
            match: {
              food_id: '00000000-0000-4000-8000-000000001603',
              candidates: [
                {
                  food_id: '00000000-0000-4000-8000-000000001603',
                  name_vi: 'Dầu ăn thực vật',
                  state: 'na',
                  source: 'vn_fct',
                  score: 0.99,
                  in_pantry: true,
                  is_custom: false,
                  per_100g: { kcal: 900, protein_g: 0, carb_g: 0, fat_g: 100, edible_ratio: 1 },
                },
              ],
            },
            nutrition: { kcal: 90, protein_g: 0, carb_g: 0, fat_g: 10 },
            flags: ['oil_suggestion'],
          },
        ],
        meta: DEV_PARSE_META,
      },
    };
  }

  // save_error_busy
  return {
    loading: false,
    inputKind: 'text',
    parseResult: {
      request_id: '00000000-0000-4000-8000-000000000909',
      transcript: 'Mô phỏng trạng thái đang lưu & lỗi mạng (0 gọi API/DB thật)',
      intent: 'meal',
      items: [
        {
          raw_name: 'phở bò',
          grams: 450,
          state: 'cooked',
          confidence: 0.95,
          match: {
            food_id: '00000000-0000-4000-8000-000000001701',
            candidates: [
              {
                food_id: '00000000-0000-4000-8000-000000001701',
                name_vi: 'Phở bò',
                state: 'cooked',
                source: 'vn_fct',
                score: 0.97,
                in_pantry: false,
                is_custom: false,
                per_100g: { kcal: 107, protein_g: 6.2, carb_g: 14.5, fat_g: 2.6, edible_ratio: 1 },
              },
            ],
          },
          nutrition: { kcal: 481.5, protein_g: 27.9, carb_g: 65.3, fat_g: 11.7 },
          flags: [],
        },
        {
          raw_name: 'trà đá',
          grams: 250,
          state: 'na',
          confidence: 0.96,
          match: {
            food_id: '00000000-0000-4000-8000-000000001702',
            candidates: [
              {
                food_id: '00000000-0000-4000-8000-000000001702',
                name_vi: 'Trà đá',
                state: 'na',
                source: 'vn_fct',
                score: 0.96,
                in_pantry: false,
                is_custom: false,
                per_100g: { kcal: 2, protein_g: 0, carb_g: 0.5, fat_g: 0, edible_ratio: 1 },
              },
            ],
          },
          nutrition: { kcal: 5, protein_g: 0, carb_g: 1.3, fat_g: 0 },
          flags: [],
        },
      ],
      meta: DEV_PARSE_META,
    },
  };
}

const PHASE5_PREVIEW_CASES: ReadonlyArray<{
  id: Phase5PreviewCaseId;
  title: string;
  subtitle: string;
}> = [
  { id: 'meal_standard', title: '1. Bữa ăn thường (4 món)', subtitle: 'Transcript · Sống/Chín · Stepper ±50g · Tổng năng lượng' },
  { id: 'meal_long_list', title: '2. Danh sách dài (7 món) & tên dài', subtitle: 'Cuộn độc lập · Sticky footer · Responsive 360dp' },
  { id: 'ai_estimate_candidates', title: '3. AI ước tính + Candidates + Câu hỏi', subtitle: 'Auto-expand · 3 ứng viên · Fallback D11 Cá hồi áp chảo' },
  { id: 'oil_suggestion', title: '4. Dầu gợi ý (oil_suggestion)', subtitle: 'Stepper ±5g · Nút Bỏ dầu 1 chạm' },
  { id: 'decomposed_dish', title: '5. Phân rã món ghép & + Món riêng', subtitle: 'Nhóm Bún bò Huế · Nút + Món riêng mô phỏng local' },
  { id: 'eat_from_pot', title: '6. Ăn từ Nồi (tỷ lệ & gram chín)', subtitle: 'Nồi chưa cân 1/3 · Nồi cân chín 250g/900g' },
  { id: 'cook_pot', title: '7. Nấu Nồi (intent = cook)', subtitle: 'Ô Tên Nồi · Số suất · Nguyên liệu sống + Dầu gợi ý' },
  { id: 'skeleton', title: '8. Skeleton loading', subtitle: 'Trạng thái đang phân tích văn bản' },
  { id: 'empty', title: '9. Empty state (0 món)', subtitle: 'EmptyStateCard · Khóa nút xác nhận' },
  { id: 'save_error_busy', title: '10. Save Error & Busy Lock', subtitle: 'Mô phỏng saving 1,5s → lỗi lưu ngay trong sheet → retry' },
];

/**
 * Màn hình Prototype kiểm chứng Phase 1 (chỉ truy cập qua Hồ sơ -> Kiểm tra kết nối -> Prototype UI V2).
 * Không thay đổi bất kỳ màn hình sản phẩm nào; dùng để nghiệm thu trực quan trên Samsung Galaxy S23 FE.
 */
export function DesignSystemPreviewScreen({ onBack }: DesignSystemPreviewScreenProps) {
  const [ringMode, setRingMode] = useState<'remaining' | 'eaten'>('remaining');
  const [potTab, setPotTab] = useState<'active' | 'finished'>('active');
  const [showKeyboardSheet, setShowKeyboardSheet] = useState(false);
  const [showBusySheet, setShowBusySheet] = useState(false);
  const [busyLock, setBusyLock] = useState(true);
  const [sampleInput, setSampleInput] = useState('');
  const [showDismissible, setShowDismissible] = useState(true);
  const [potsPreviewCase, setPotsPreviewCase] = useState<PotsPreviewCase | null>(null);
  const [showPantryPreview, setShowPantryPreview] = useState(false);
  const [profilePreviewCase, setProfilePreviewCase] = useState<ProfilePreviewCase | null>(null);

  // Mục 10 — Phase 5 AI Confirmation DEV Prototype (cục bộ, 0 API/DB)
  const [phase5CaseId, setPhase5CaseId] = useState<Phase5PreviewCaseId | null>(null);
  const [phase5Fixture, setPhase5Fixture] = useState<{
    loading: boolean;
    inputKind: 'text' | 'audio';
    parseResult: ParseResponse | null;
  }>({ loading: false, inputKind: 'text', parseResult: null });
  const [phase5Saving, setPhase5Saving] = useState(false);
  const [phase5SaveError, setPhase5SaveError] = useState<string | null>(null);
  const [phase5Feedback, setPhase5Feedback] = useState<string | null>(null);
  const phase5ErrorAttemptRef = useRef(0);
  const phase5TimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (phase5TimerRef.current) {
        clearTimeout(phase5TimerRef.current);
        phase5TimerRef.current = null;
      }
    };
  }, []);

  if (!__DEV__) {
    return null;
  }

  if (potsPreviewCase) {
    return <PotsPreview scenario={potsPreviewCase} onBack={() => setPotsPreviewCase(null)} />;
  }

  if (showPantryPreview) {
    return <PantryPreview onBack={() => setShowPantryPreview(false)} />;
  }
  if (profilePreviewCase) {
    return <ProfilePreview scenario={profilePreviewCase} onBack={() => setProfilePreviewCase(null)} />;
  }

  const openPhase5Case = (caseId: Phase5PreviewCaseId) => {
    if (phase5TimerRef.current) {
      clearTimeout(phase5TimerRef.current);
      phase5TimerRef.current = null;
    }
    phase5ErrorAttemptRef.current = 0;
    setPhase5Saving(false);
    setPhase5SaveError(
      caseId === 'save_error_busy'
        ? 'Không thể kết nối máy chủ lưu bữa ăn (mô phỏng DEV). Chạm Xác nhận để thử lại.'
        : null,
    );
    setPhase5Feedback(null);
    setPhase5Fixture(buildDevPhase5Fixture(caseId));
    setPhase5CaseId(caseId);
  };

  const closePhase5Case = () => {
    if (phase5Saving) return;
    if (phase5TimerRef.current) {
      clearTimeout(phase5TimerRef.current);
      phase5TimerRef.current = null;
    }
    setPhase5CaseId(null);
    setPhase5SaveError(null);
  };

  const simulatePhase5Save = (summaryText: string) => {
    setPhase5Saving(true);
    setPhase5SaveError(null);
    const shouldFailOnce =
      phase5CaseId === 'save_error_busy' && phase5ErrorAttemptRef.current === 0;
    phase5TimerRef.current = setTimeout(() => {
      phase5TimerRef.current = null;
      setPhase5Saving(false);
      if (shouldFailOnce) {
        phase5ErrorAttemptRef.current += 1;
        setPhase5SaveError(
          'Mất kết nối mạng trong lúc lưu (mô phỏng DEV). Dữ liệu đã chỉnh vẫn được giữ nguyên — bấm lại để thử.',
        );
        return;
      }
      setPhase5CaseId(null);
      setPhase5SaveError(null);
      setPhase5Feedback(`Mô phỏng thành công (0 ghi DB): ${summaryText}`);
    }, phase5CaseId === 'save_error_busy' ? 1400 : 450);
  };

  const bmiSample = calcBmi(70, 175);

  return (
    <View style={styles.screen}>
      {/* Header Prototype */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.brandTitle}>LẠNG · UI V2</Text>
          <Text style={TYPOGRAPHY.caption}>
            Phase 1 Prototype · {formatVietnamFullDate()}
          </Text>
        </View>
        <Pressable
          style={styles.backBtn}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Text style={styles.backBtnText}>Quay lại</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Bảng màu cơ sở & Macro */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>1. Bảng màu & Semantic Tokens</Text>
          <View style={styles.swatchGrid}>
            {SWATCHES.map((sw) => (
              <View
                key={sw.name}
                style={[styles.swatchBox, { backgroundColor: sw.hex }]}
              >
                <Text
                  style={[
                    styles.swatchName,
                    sw.lightText ? styles.lightText : styles.darkText,
                  ]}
                  numberOfLines={1}
                >
                  {sw.name}
                </Text>
                <Text
                  style={[
                    styles.swatchHex,
                    TABULAR_NUMS,
                    sw.lightText ? styles.lightTextMuted : styles.darkTextMuted,
                  ]}
                >
                  {sw.hex}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* 2. CalorieRing — Đủ 8 ca biên */}
        <View style={styles.section}>
          <View style={styles.sectionRow}>
            <Text style={TYPOGRAPHY.sectionTitle}>2. CalorieRing (Thuần RN)</Text>
            <Pressable
              style={styles.toggleChip}
              onPress={() =>
                setRingMode((m) => (m === 'remaining' ? 'eaten' : 'remaining'))
              }
            >
              <Text style={styles.toggleChipText}>
                Chế độ: {ringMode === 'remaining' ? 'Còn lại' : 'Đã nạp'}
              </Text>
            </Pressable>
          </View>

          {/* Hero mô phỏng tỷ lệ Reference 01 */}
          <SurfaceCard variant="default" padding="lg">
            <View style={styles.heroDemoRow}>
              <CalorieRing
                consumed={1798}
                target={2480}
                size={136}
                strokeWidth={12}
                displayMode={ringMode}
                onPress={() =>
                  setRingMode((m) => (m === 'remaining' ? 'eaten' : 'remaining'))
                }
              />
              <View style={styles.heroDemoRight}>
                <Text style={TYPOGRAPHY.caption}>Đã nạp (Mẫu kiểm chứng)</Text>
                <Text style={[styles.heroDemoRatio, TABULAR_NUMS]}>
                  {formatViNumber(1798)}{' '}
                  <Text style={styles.heroDemoRatioSub}>/ {formatViNumber(2480)} kcal</Text>
                </Text>
                <MacroProgressBar current={1798} target={2480} kind="kcal" height={7} />
                <View style={styles.macroThreeCol}>
                  <MacroProgressBar
                    kind="protein"
                    label="Đạm"
                    valueText="112 g"
                    current={112}
                    target={140}
                    height={5}
                    style={styles.flexCol}
                  />
                  <MacroProgressBar
                    kind="carb"
                    label="Tinh bột"
                    valueText="198 g"
                    current={198}
                    target={300}
                    height={5}
                    style={styles.flexCol}
                  />
                  <MacroProgressBar
                    kind="fat"
                    label="Chất béo"
                    valueText="52 g"
                    current={52}
                    target={70}
                    height={5}
                    style={styles.flexCol}
                  />
                </View>
              </View>
            </View>
          </SurfaceCard>

          {/* Lưới kiểm chứng toàn bộ ca biên */}
          <View style={styles.ringGrid}>
            {RING_CASES.map((item) => (
              <SurfaceCard
                key={item.label}
                variant="default"
                padding="sm"
                style={styles.ringCell}
              >
                <CalorieRing
                  consumed={item.consumed}
                  target={item.target}
                  size={112}
                  strokeWidth={10}
                  displayMode={ringMode}
                />
                <Text style={styles.ringCellLabel}>{item.label}</Text>
              </SurfaceCard>
            ))}
          </View>
        </View>

        {/* 3. MacroProgressBar dạng Tổng dinh dưỡng */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>3. MacroProgressBar & SurfaceCard</Text>
          <SurfaceCard variant="subtle" padding="lg" style={styles.totalDemoCard}>
            <View style={styles.sectionRow}>
              <Text style={TYPOGRAPHY.sectionTitle}>Tổng dinh dưỡng</Text>
              <Text style={[TYPOGRAPHY.displayNumber, styles.totalDemoKcal]}>
                629 <Text style={styles.totalDemoUnit}>kcal</Text>
              </Text>
            </View>
            <View style={styles.macroThreeCol}>
              <MacroProgressBar
                kind="protein"
                label="Đạm"
                valueText="32 g"
                current={32}
                target={60}
                showDot
                style={styles.flexCol}
              />
              <MacroProgressBar
                kind="carb"
                label="Tinh bột"
                valueText="82 g"
                current={82}
                target={120}
                showDot
                style={styles.flexCol}
              />
              <MacroProgressBar
                kind="fat"
                label="Chất béo"
                valueText="18 g"
                current={18}
                target={25}
                showDot
                style={styles.flexCol}
              />
            </View>
          </SurfaceCard>

          <View style={styles.cardVariantsRow}>
            <SurfaceCard variant="elevated" padding="sm" style={styles.flexCol}>
              <Text style={TYPOGRAPHY.cardTitle}>Elevated</Text>
              <Text style={TYPOGRAPHY.caption}>BMI mẫu: {bmiSample !== null ? formatViDecimal(bmiSample) : '—'}</Text>
            </SurfaceCard>
            <SurfaceCard variant="warm" padding="sm" style={styles.flexCol}>
              <Text style={TYPOGRAPHY.cardTitle}>Warm Sand</Text>
              <Text style={TYPOGRAPHY.caption}>Điểm nhấn ấm</Text>
            </SurfaceCard>
            <SurfaceCard variant="warning" padding="sm" style={styles.flexCol}>
              <Text style={TYPOGRAPHY.cardTitle}>Warning</Text>
              <Text style={TYPOGRAPHY.caption}>AI ước tính</Text>
            </SurfaceCard>
          </View>
        </View>

        {/* 4. SegmentedControl */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>4. SegmentedControl</Text>
          <SegmentedControl
            options={[
              { value: 'active', label: 'Đang có', count: 3 },
              { value: 'finished', label: 'Đã hết', count: 1 },
            ]}
            value={potTab}
            onChange={setPotTab}
          />
          <Text style={TYPOGRAPHY.caption}>
            Tab đang chọn: {potTab === 'active' ? 'Đang có' : 'Đã hết'}
          </Text>
        </View>

        {/* 5. PrimaryButton các biến thể */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>5. PrimaryButton</Text>
          <View style={styles.btnStack}>
            <PrimaryButton
              label="✓ Xác nhận bữa ăn"
              variant="primary"
              pill
              onPress={() => setShowKeyboardSheet(true)}
            />
            <PrimaryButton
              label="Chỉnh chi tiết"
              variant="secondary"
              size="md"
              onPress={() => setShowKeyboardSheet(true)}
            />
            <View style={styles.inlineBtns}>
              <PrimaryButton
                label="Đang lưu"
                variant="primary"
                size="sm"
                loading
                fullWidth={false}
                onPress={() => undefined}
              />
              <PrimaryButton
                label="Vô hiệu"
                variant="primary"
                size="sm"
                disabled
                fullWidth={false}
                onPress={() => undefined}
              />
              <PrimaryButton
                label="Xóa món"
                variant="danger"
                size="sm"
                fullWidth={false}
                onPress={() => undefined}
              />
              <PrimaryButton
                label="Bỏ qua"
                variant="ghost"
                size="sm"
                fullWidth={false}
                onPress={() => undefined}
              />
            </View>
          </View>
        </View>

        {/* 6. StatusBanner & EmptyStateCard */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>6. StatusBanner & EmptyState</Text>
          <View style={styles.btnStack}>
            {showDismissible ? (
              <StatusBanner
                variant="success"
                message="Đã lưu bữa ăn · +629 kcal"
                onDismiss={() => setShowDismissible(false)}
              />
            ) : null}
            <StatusBanner
              variant="warning"
              title="AI ước tính"
              message="Nguyên liệu chưa có trong cơ sở dữ liệu, vui lòng kiểm tra lại số liệu."
            />
            <StatusBanner
              variant="error"
              message="Không kết nối được máy chủ. Vui lòng thử lại."
              actionLabel="Thử lại"
              onActionPress={() => setShowDismissible(true)}
            />
            <EmptyStateCard
              title="Chưa có bữa ăn nào hôm nay"
              description="Chạm thanh Ghi bữa ăn bên dưới để nói hoặc nhập món bạn vừa ăn."
              actionLabel="Thử BottomSheet"
              onActionPress={() => setShowKeyboardSheet(true)}
            />
          </View>
        </View>

        {/* 7. BottomSheetModal kiểm chứng bàn phím & nút Back Android */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>
            7. BottomSheetModal (Safe Area, Bàn phím, Back)
          </Text>
          <View style={styles.btnStack}>
            <PrimaryButton
              label="Mở Sheet thử Bàn phím & Nút Back"
              variant="primary"
              size="md"
              onPress={() => setShowKeyboardSheet(true)}
            />
            <PrimaryButton
              label="Mở Sheet khóa khi đang lưu (busy=true)"
              variant="secondary"
              size="md"
              onPress={() => {
                setBusyLock(true);
                setShowBusySheet(true);
              }}
            />
          </View>
        </View>

        {/* 8. LẠNG Illustration System V1 (Phase 2D.1 — Core Integration) */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>
            8. Illustration System V1 (Phase 2D.1)
          </Text>

          {/* 8.1 Logo LẠNG (2 biến thể A & B ở 24/28/36dp) & Avatar tròn */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.1 Wordmark LẠNG (Biến thể A & B) & Avatar tròn
            </Text>
            <View style={styles.wordmarkRow}>
              <Text style={TYPOGRAPHY.caption}>Biến thể A (Thuần typography · 24 / 28 / 36dp)</Text>
              <View style={styles.wordmarkStrip}>
                <BrandWordmark variant="plain" height={24} />
                <BrandWordmark variant="plain" height={28} />
                <BrandWordmark variant="plain" height={36} />
              </View>
            </View>
            <View style={styles.wordmarkRow}>
              <Text style={TYPOGRAPHY.caption}>Biến thể B (Có mầm lá hữu cơ · 24 / 28 / 36dp)</Text>
              <View style={styles.wordmarkStrip}>
                <BrandWordmark variant="leaf" height={24} />
                <BrandWordmark variant="leaf" height={28} />
                <BrandWordmark variant="leaf" height={36} />
              </View>
            </View>
            <View style={styles.avatarDemoRow}>
              <View style={styles.avatarItem}>
                <EditorialIllustration id="avatar_nature" width={38} height={38} circular />
                <Text style={TYPOGRAPHY.caption}>38dp</Text>
              </View>
              <View style={styles.avatarItem}>
                <EditorialIllustration id="avatar_nature" width={56} height={56} circular />
                <Text style={TYPOGRAPHY.caption}>56dp</Text>
              </View>
              <View style={styles.avatarItem}>
                <EditorialIllustration id="brand_leaf" width={28} height={28} />
                <Text style={TYPOGRAPHY.caption}>Brand leaf</Text>
              </View>
            </View>
          </SurfaceCard>

          {/* 8.2 Toàn bộ 21 UI Icons Monoline */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.2 Bộ 21 UI Icons Monoline (tintColor theo Semantic Tokens)
            </Text>
            <View style={styles.iconGrid}>
              {PREVIEW_ICONS.map((iconName) => {
                const isFill = iconName.endsWith('-fill');
                return (
                  <View key={iconName} style={styles.iconCell}>
                    <View
                      style={[
                        styles.iconPill,
                        isFill ? styles.iconPillActive : styles.iconPillInactive,
                      ]}
                    >
                      <AppIcon
                        name={iconName}
                        size={20}
                        color={isFill ? '#FFFFFF' : COLORS.forest}
                      />
                    </View>
                    <Text style={styles.iconLabel} numberOfLines={1}>
                      {iconName}
                    </Text>
                  </View>
                );
              })}
            </View>
          </SurfaceCard>

          {/* 8.3 Kiểm chứng 2 Fallback mới sau tách nền trên 3 nền */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.3 Hai Fallback sau tách nền (Warm Ivory / Surface / Forest Green)
            </Text>
            <View style={styles.bgTestRow}>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.canvas }]}>
                <CategoryIllustration category="meal" size={56} />
                <Text style={styles.bgSwatchLabel}>Ivory</Text>
              </View>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.surface }]}>
                <CategoryIllustration category="meal" size={56} />
                <Text style={styles.bgSwatchLabel}>Surface</Text>
              </View>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.forest }]}>
                <CategoryIllustration category="meal" size={56} />
                <Text style={[styles.bgSwatchLabel, styles.lightText]}>Forest</Text>
              </View>
            </View>
            <View style={styles.bgTestRow}>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.canvas }]}>
                <CategoryIllustration category="packaged" size={56} />
                <Text style={styles.bgSwatchLabel}>Ivory</Text>
              </View>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.surface }]}>
                <CategoryIllustration category="packaged" size={56} />
                <Text style={styles.bgSwatchLabel}>Surface</Text>
              </View>
              <View style={[styles.bgSwatch, { backgroundColor: COLORS.forest }]}>
                <CategoryIllustration category="packaged" size={56} />
                <Text style={[styles.bgSwatchLabel, styles.lightText]}>Forest</Text>
              </View>
            </View>
          </SurfaceCard>

          {/* 8.4 Toàn bộ 14 hình minh họa đã tích hợp + thang 32–58dp */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.4 Toàn bộ 14 hình minh họa đã có (48dp) & Thang 32–58dp
            </Text>
            <View style={styles.illuGrid}>
              {PREVIEW_ILLUSTRATIONS.map((item) => (
                <View key={item.id} style={styles.illuCell}>
                  <FoodIllustration assetId={item.id} size={48} />
                  <Text style={styles.illuLabel} numberOfLines={2}>
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.scaleStrip}>
              {[32, 44, 48, 52, 58].map((sz) => (
                <View key={sz} style={styles.scaleItem}>
                  <FoodIllustration assetId="dish_bun_bo_hue" size={sz} />
                  <Text style={TYPOGRAPHY.caption}>{sz}dp</Text>
                </View>
              ))}
            </View>
          </SurfaceCard>

          {/* 8.5 Phong cảnh Home, Voice Footer (D09) & Cành lá trang trí */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.5 Editorial Landscapes & Cành lá trang trí
            </Text>
            <View style={styles.editorialDemoBox}>
              <Text style={TYPOGRAPHY.caption}>
                Home Hero Landscape (600×320px) + Cành lá góc trên-phải (256×256px)
              </Text>
              <View style={styles.heroBannerMock}>
                <EditorialIllustration id="hero_rice_terrace" width={180} />
                <EditorialIllustration id="botanical_sprig" width={68} height={68} />
              </View>
            </View>
            <View style={styles.voiceFooterDemoBox}>
              <Text style={TYPOGRAPHY.caption}>
                Voice Footer (D09 · 800×280px, 0% kéo giãn, chỉ trang trí)
              </Text>
              <EditorialIllustration id="voice_village_footer" />
            </View>
          </SurfaceCard>

          {/* 8.6 Kiểm chứng IllustrationResolver (Exact / Representative / Fallback & Sống/Chín) */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              8.6 Kiểm chứng Asset Mapping & Sống/Chín
            </Text>
            {RESOLVER_DEMO_CASES.map((tc) => {
              const res = resolveFoodIllustration(tc.query);
              return (
                <View key={tc.label} style={styles.resolverRow}>
                  <FoodIllustration
                    name={tc.query.name}
                    sourceRef={tc.query.sourceRef}
                    kind={tc.query.kind}
                    state={tc.query.state}
                    source={tc.query.source}
                    size={40}
                  />
                  <View style={styles.resolverMeta}>
                    <Text style={TYPOGRAPHY.bodyStrong}>{tc.label}</Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {res.assetId} · {res.matchLevel}
                      {tc.stateBadge ? ` · [${tc.stateBadge}]` : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
          </SurfaceCard>
        </View>

        {/* 9. Phase 2D.2 — Extended Illustrations (40 ảnh Batch 2–4B, chỉ trong __DEV__) */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>
            9. Phase 2D.2 — Extended Illustrations (40 ảnh mới · 82 PNG)
          </Text>

          {/* 9.1 Toàn bộ 40 ảnh mới phân nhóm theo Batch */}
          {PHASE_2D2_BATCHES.map((batch) => (
            <SurfaceCard key={batch.title} style={styles.illuBlock}>
              <Text style={TYPOGRAPHY.bodyStrong}>{batch.title}</Text>
              <View style={styles.illuGrid}>
                {batch.items.map((item) => (
                  <View key={item.id} style={styles.illuCell}>
                    <FoodIllustration assetId={item.id} size={48} />
                    <Text style={styles.illuLabel} numberOfLines={2}>
                      {item.label}
                    </Text>
                  </View>
                ))}
              </View>
            </SurfaceCard>
          ))}

          {/* 9.2 Đối chiếu Sống / Chín */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              9.2 Đối chiếu 6 cặp Sống / Chín (D11)
            </Text>
            <View style={styles.ringGrid}>
              {RAW_COOKED_PAIRS.map((pair) => (
                <View key={pair.title} style={styles.pairBox}>
                  <Text style={styles.ringCellLabel}>{pair.title}</Text>
                  <View style={styles.pairIconsRow}>
                    <View style={styles.avatarItem}>
                      <FoodIllustration assetId={pair.rawId} size={44} />
                      <Text style={TYPOGRAPHY.caption}>{pair.rawLabel}</Text>
                    </View>
                    <View style={styles.avatarItem}>
                      <FoodIllustration assetId={pair.cookedId} size={44} />
                      <Text style={TYPOGRAPHY.caption}>{pair.cookedLabel}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </SurfaceCard>

          {/* 9.3 Ba fallback mới trên 3 nền màu */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              9.3 Ba Fallback mới (D12) trên Warm Ivory / Surface / Forest Green
            </Text>
            {(['protein', 'carb', 'pot'] as const).map((cat) => (
              <View key={cat} style={styles.bgTestRow}>
                <View style={[styles.bgSwatch, { backgroundColor: COLORS.canvas }]}>
                  <CategoryIllustration category={cat} size={52} />
                  <Text style={styles.bgSwatchLabel}>{cat} · Ivory</Text>
                </View>
                <View style={[styles.bgSwatch, { backgroundColor: COLORS.surface }]}>
                  <CategoryIllustration category={cat} size={52} />
                  <Text style={styles.bgSwatchLabel}>Surface</Text>
                </View>
                <View style={[styles.bgSwatch, { backgroundColor: COLORS.forest }]}>
                  <CategoryIllustration category={cat} size={52} />
                  <Text style={[styles.bgSwatchLabel, styles.lightText]}>Forest</Text>
                </View>
              </View>
            ))}
          </SurfaceCard>

          {/* 9.4 Bộ 5 món Nồi (58dp) & Thang kích thước 32–58dp */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              9.4 Bộ 5 món Nồi + Nồi đất fallback (58dp) & Thang 32–58dp
            </Text>
            <View style={styles.illuGrid}>
              {[
                { name: 'Thịt kho trứng', label: 'Thịt kho trứng' },
                { name: 'Cá kho tộ', label: 'Cá kho tộ' },
                { name: 'Canh rau ngót', label: 'Canh rau' },
                { name: 'Canh chua cá', label: 'Canh chua' },
                { name: 'Thịt bò xào', label: 'Món xào' },
                { name: 'Thịt kho tiêu', label: 'Fallback Nồi' },
              ].map((pot) => (
                <View key={pot.label} style={styles.illuCell}>
                  <FoodIllustration name={pot.name} isPot size={58} />
                  <Text style={styles.illuLabel} numberOfLines={2}>
                    {pot.label}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.scaleStrip}>
              {[32, 44, 48, 52, 58].map((sz) => (
                <View key={sz} style={styles.scaleItem}>
                  <FoodIllustration assetId="ing_chicken_breast_cooked" size={sz} />
                  <Text style={TYPOGRAPHY.caption}>{sz}dp</Text>
                </View>
              ))}
            </View>
          </SurfaceCard>

          {/* 9.5 Các trường hợp Fallback có chủ đích (D11) & Ngữ cảnh Home mẫu */}
          <SurfaceCard style={styles.illuBlock}>
            <Text style={TYPOGRAPHY.bodyStrong}>
              9.5 Fallback có chủ đích (D11) & Ngữ cảnh Home (32dp / 48dp)
            </Text>
            {D11_INTENTIONAL_FALLBACK_CASES.map((tc) => {
              const res = resolveFoodIllustration(tc.query);
              return (
                <View key={tc.label} style={styles.resolverRow}>
                  <FoodIllustration
                    name={tc.query.name}
                    sourceRef={tc.query.sourceRef}
                    state={tc.query.state}
                    size={40}
                  />
                  <View style={styles.resolverMeta}>
                    <Text style={TYPOGRAPHY.bodyStrong}>{tc.label}</Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {res.assetId} · {res.matchLevel} · {tc.reason}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.homeContextRow}>
              <View style={styles.homeQuickCard}>
                <FoodIllustration name="Whey protein" state="na" size={32} />
                <View style={styles.resolverMeta}>
                  <Text style={TYPOGRAPHY.bodyStrong} numberOfLines={1}>Whey protein</Text>
                  <Text style={TYPOGRAPHY.caption}>30g · 120 kcal</Text>
                </View>
              </View>
              <View style={styles.homeQuickCard}>
                <FoodIllustration name="Ức gà luộc" state="cooked" size={32} />
                <View style={styles.resolverMeta}>
                  <Text style={TYPOGRAPHY.bodyStrong} numberOfLines={1}>Ức gà luộc</Text>
                  <Text style={TYPOGRAPHY.caption}>200g · 330 kcal</Text>
                </View>
              </View>
            </View>
            <View style={styles.homeMealCard}>
              <FoodIllustration name="Cá kho tộ" isPot size={48} />
              <View style={styles.resolverMeta}>
                <Text style={TYPOGRAPHY.bodyStrong}>Bữa tối · 19:00</Text>
                <Text style={TYPOGRAPHY.caption}>Cá kho tộ, Cơm trắng</Text>
              </View>
              <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>685 kcal</Text>
            </View>
          </SurfaceCard>
        </View>

        {/* 10. Phase 5 — AI Confirmation Redesign V2 (dùng component production thật, fixture cục bộ 0 API/DB) */}
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>
            10. Phase 5 — AI Confirmation V2 (10 kịch bản kiểm chứng)
          </Text>
          <StatusBanner
            variant="info"
            message="Mở trực tiếp ConfirmationCard production với dữ liệu cục bộ (__DEV__), không gọi /parse và không ghi DB thật."
          />
          {phase5Feedback ? (
            <StatusBanner
              variant="success"
              message={phase5Feedback}
              onDismiss={() => setPhase5Feedback(null)}
            />
          ) : null}

          <SurfaceCard style={styles.illuBlock}>
            {PHASE5_PREVIEW_CASES.map((tc) => (
              <Pressable
                key={tc.id}
                style={({ pressed }) => [
                  styles.phase5RowBtn,
                  pressed && styles.phase5RowBtnPressed,
                ]}
                onPress={() => openPhase5Case(tc.id)}
                accessibilityRole="button"
                accessibilityLabel={tc.title}
              >
                <View style={styles.resolverMeta}>
                  <Text style={TYPOGRAPHY.bodyStrong}>{tc.title}</Text>
                  <Text style={TYPOGRAPHY.caption}>{tc.subtitle}</Text>
                </View>
                <AppIcon name="chevron-right" size={16} color={COLORS.inkMuted} />
              </Pressable>
            ))}
          </SurfaceCard>
        </View>
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>11. Nồi của tôi V2</Text>
          <Text style={TYPOGRAPHY.caption}>
            Dữ liệu cục bộ. Lần lưu cân chín và phần ăn đầu tiên báo lỗi mô phỏng.
          </Text>
          <PrimaryButton
            label="Danh sách và thao tác với nồi"
            variant="secondary"
            onPress={() => setPotsPreviewCase('samples')}
          />
          <PrimaryButton
            label="Hai danh sách rỗng"
            variant="secondary"
            onPress={() => setPotsPreviewCase('empty')}
          />
          <PrimaryButton
            label="Tải lần đầu, lỗi và tải lại"
            variant="secondary"
            onPress={() => setPotsPreviewCase('loadError')}
          />
        </View>
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>12. Cá nhân V2</Text>
          <PrimaryButton label="Hồ sơ đầy đủ" variant="secondary" onPress={() => setProfilePreviewCase('complete')} />
          <PrimaryButton label="Hồ sơ chưa có dữ liệu" variant="secondary" onPress={() => setProfilePreviewCase('missing')} />
          <PrimaryButton label="Email dài · Nhắc bữa đang tắt" variant="secondary" onPress={() => setProfilePreviewCase('long')} />
        </View>
        <View style={styles.section}>
          <Text style={TYPOGRAPHY.sectionTitle}>13. Tủ đồ & giao diện hỗ trợ V2</Text>
          <PrimaryButton label="Mở các ca Tủ đồ, hóa đơn và nhãn" variant="secondary" onPress={() => setShowPantryPreview(true)} />
        </View>
      </ScrollView>

      {/* Sheet 1: Thử bàn phím Android edge-to-edge + chạm nền + nút Back */}
      <BottomSheetModal
        visible={showKeyboardSheet}
        onClose={() => setShowKeyboardSheet(false)}
        title="Kiểm chứng Bottom Sheet"
        subtitle="Chạm ô nhập để kiểm tra nâng bàn phím trên S23 FE; bấm Back hoặc nền tối để đóng."
        footer={
          <PrimaryButton
            label="Đóng hộp thoại"
            pill
            onPress={() => setShowKeyboardSheet(false)}
          />
        }
      >
        <Text style={TYPOGRAPHY.bodyStrong}>Ô nhập kiểm tra bàn phím</Text>
        <TextInput
          style={styles.demoInput}
          placeholder="Nhập thử: 2 bát cơm, 150g ức gà luộc..."
          placeholderTextColor={COLORS.inkSubtle}
          value={sampleInput}
          onChangeText={setSampleInput}
        />
        <StatusBanner
          variant="info"
          message="Khi bàn phím mở, nút 'Đóng hộp thoại' bên dưới phải nổi sát trên bàn phím mà không bị che."
        />
      </BottomSheetModal>

      {/* Sheet 2: Kiểm chứng khóa Back / backdrop khi busy = true */}
      <BottomSheetModal
        visible={showBusySheet}
        busy={busyLock}
        onClose={() => setShowBusySheet(false)}
        title="Đang lưu dữ liệu..."
        subtitle="Khi busy=true, nút Back Android và chạm nền tối bị chặn để tránh mất dữ liệu."
        footer={
          <PrimaryButton
            label={busyLock ? 'Mở khóa & Đóng' : 'Đóng'}
            variant={busyLock ? 'secondary' : 'primary'}
            onPress={() => {
              setBusyLock(false);
              setShowBusySheet(false);
            }}
          />
        }
      >
        <StatusBanner
          variant="warning"
          message="Hãy thử bấm nút Back phần cứng hoặc chạm vùng tối phía trên — sheet sẽ giữ nguyên cho tới khi bạn bấm 'Mở khóa & Đóng'."
        />
      </BottomSheetModal>

      {/* Sheet 3: Production ConfirmationCard (Mục 10 — Phase 5 DEV Prototype) */}
      <ConfirmationCard
        visible={phase5CaseId !== null}
        loading={phase5Fixture.loading}
        inputKind={phase5Fixture.inputKind}
        parseResult={phase5Fixture.parseResult}
        activePots={DEV_ACTIVE_POTS}
        saving={phase5Saving}
        saveError={phase5SaveError}
        onClearSaveError={() => setPhase5SaveError(null)}
        onCancel={closePhase5Case}
        onSave={(payload) =>
          simulatePhase5Save(`Lưu bữa ăn (${payload.items.length} món)`)
        }
        onSavePot={(payload) =>
          simulatePhase5Save(
            `Tạo Nồi "${payload.name}" (${payload.ingredients.length} nguyên liệu)`,
          )
        }
        onSaveCustomFood={async (food) => {
          await new Promise<void>((resolve) => setTimeout(resolve, 350));
          setPhase5Feedback(`Mô phỏng lưu món riêng (0 ghi DB): ${food.name_vi}`);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    borderBottomWidth: BORDER_WIDTH.hairline,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  headerLeft: {
    gap: 2,
    flex: 1,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.forest,
    letterSpacing: 0.4,
  },
  backBtn: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: SPACE.md,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.sageSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.forest,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: SPACE.lg,
    paddingBottom: 36,
    gap: SPACE.xl,
  },
  section: {
    gap: SPACE.md,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  swatchBox: {
    width: '31%',
    borderRadius: RADII.chip,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    padding: 10,
    gap: 2,
  },
  swatchName: {
    fontSize: 11,
    fontWeight: '800',
  },
  swatchHex: {
    fontSize: 10,
    fontWeight: '600',
  },
  lightText: {
    color: '#FFFFFF',
  },
  lightTextMuted: {
    color: 'rgba(255,255,255,0.82)',
  },
  darkText: {
    color: COLORS.ink,
  },
  darkTextMuted: {
    color: COLORS.inkSecondary,
  },
  toggleChip: {
    backgroundColor: COLORS.sageSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACE.md,
    paddingVertical: 6,
  },
  toggleChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.forest,
  },
  heroDemoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
  },
  heroDemoRight: {
    flex: 1,
    gap: SPACE.sm,
  },
  heroDemoRatio: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  heroDemoRatioSub: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  macroThreeCol: {
    flexDirection: 'row',
    gap: SPACE.sm,
    marginTop: SPACE.xs,
  },
  flexCol: {
    flex: 1,
  },
  ringGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  ringCell: {
    width: '48.5%',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: SPACE.md,
  },
  ringCellLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  totalDemoCard: {
    gap: SPACE.md,
  },
  totalDemoKcal: {
    color: COLORS.forest,
  },
  totalDemoUnit: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  cardVariantsRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  btnStack: {
    gap: SPACE.sm,
  },
  inlineBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  demoInput: {
    borderWidth: BORDER_WIDTH.focused,
    borderColor: COLORS.forest,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: SPACE.md,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.ink,
  },
  illuBlock: {
    gap: SPACE.md,
  },
  wordmarkRow: {
    gap: SPACE.xs,
  },
  wordmarkStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACE.md,
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    padding: SPACE.sm,
  },
  avatarDemoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingTop: SPACE.xs,
  },
  avatarItem: {
    alignItems: 'center',
    gap: 4,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  iconCell: {
    width: '22%',
    alignItems: 'center',
    gap: 4,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: RADII.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: COLORS.forest,
  },
  iconPillInactive: {
    backgroundColor: COLORS.sageSoft,
  },
  iconLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  bgTestRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  bgSwatch: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACE.sm,
    borderRadius: RADII.chip,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    gap: 4,
  },
  bgSwatchLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  illuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.sm,
  },
  illuCell: {
    width: '30.5%',
    alignItems: 'center',
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    paddingVertical: SPACE.sm,
    paddingHorizontal: 4,
    gap: 4,
  },
  illuLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  scaleStrip: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    padding: SPACE.sm,
  },
  scaleItem: {
    alignItems: 'center',
    gap: 4,
  },
  editorialDemoBox: {
    gap: SPACE.xs,
  },
  heroBannerMock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    padding: SPACE.sm,
    overflow: 'hidden',
  },
  voiceFooterDemoBox: {
    gap: SPACE.xs,
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    paddingTop: SPACE.sm,
    paddingHorizontal: SPACE.sm,
    overflow: 'hidden',
  },
  resolverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: 4,
    borderBottomWidth: BORDER_WIDTH.hairline,
    borderBottomColor: COLORS.border,
  },
  resolverMeta: {
    flex: 1,
    gap: 2,
  },
  pairBox: {
    width: '48.5%',
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.chip,
    padding: SPACE.sm,
    alignItems: 'center',
    gap: SPACE.xs,
  },
  pairIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
  },
  homeContextRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  homeQuickCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.card,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    padding: SPACE.sm,
  },
  homeMealCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    backgroundColor: COLORS.canvas,
    borderRadius: RADII.card,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    padding: SPACE.md,
  },
  phase5RowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.sm,
    minHeight: TOUCH_TARGET.min,
    paddingVertical: SPACE.sm,
    paddingHorizontal: SPACE.xs,
    borderBottomWidth: BORDER_WIDTH.hairline,
    borderBottomColor: COLORS.divider,
  },
  phase5RowBtnPressed: {
    opacity: 0.72,
  },
});

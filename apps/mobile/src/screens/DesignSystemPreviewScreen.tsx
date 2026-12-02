import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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

  if (!__DEV__) {
    return null;
  }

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
});

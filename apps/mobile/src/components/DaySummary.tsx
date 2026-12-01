import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Profile } from '../shared/schemas/domain';
import type { TodaySummaryData } from '../lib/api';
import {
  buildMealCardPresentation,
  computeDaySummaryViewModel,
  DEFAULT_OVER_TARGET_KCAL,
  formatMealItemPortion,
  type MealLogItemLike,
} from '../lib/homePresentation';
import {
  resolveFoodIllustration,
  resolvePotIllustration,
  type AvailableIllustrationId,
} from '../assets';
import {
  BORDER_WIDTH,
  COLORS,
  formatVietnamFullDate,
  formatViNumber,
  RADII,
  SPACE,
  TABULAR_NUMS,
} from '../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../theme/typography';
import { ExpandChevron } from './ExpandChevron';
import {
  CategoryIllustration,
  EditorialIllustration,
  FoodIllustration,
} from './illustrations';
import {
  CalorieRing,
  EmptyStateCard,
  MacroProgressBar,
  SurfaceCard,
} from './ui';

interface DaySummaryProps {
  profile: Profile | null;
  profileLoaded: boolean;
  profileError?: string | null;
  summary: TodaySummaryData;
  loading: boolean;
  initialLoadFailed?: boolean;
  middleSlot?: React.ReactNode;
}

function resolveMealItemAsset(item: MealLogItemLike): AvailableIllustrationId {
  if (item.pot_id) {
    return resolvePotIllustration(item.display_name).assetId;
  }
  return resolveFoodIllustration({
    name: item.display_name,
    state: item.state,
    source: item.source,
  }).assetId;
}

interface MealLogCardProps {
  meal: TodaySummaryData['meals'][number];
  isExpanded: boolean;
  onToggle: (mealId: string) => void;
}

const MealLogCard = React.memo(function MealLogCard({
  meal,
  isExpanded,
  onToggle,
}: MealLogCardProps) {
  const pres = useMemo(
    () => buildMealCardPresentation(meal, resolveMealItemAsset),
    [meal],
  );

  return (
    <SurfaceCard
      variant="default"
      padding="none"
      style={styles.mealCard}
    >
      <Pressable
        style={({ pressed }) => [
          styles.mealRowBtn,
          pressed && styles.mealRowPressed,
        ]}
        onPress={() => onToggle(meal.id)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        accessibilityLabel={`${pres.slotLabel}, ${pres.itemSummary}, ${pres.kcalText}`}
      >
        {/* Hình minh họa 48dp + huy hiệu số món nếu bữa có >= 2 món */}
        <View style={styles.mealThumbWrap}>
          <FoodIllustration
            assetId={pres.assetId}
            size={48}
            accessibilityLabel={pres.itemSummary}
          />
          {pres.itemCountBadge !== null ? (
            <View style={styles.itemCountBadge} pointerEvents="none">
              <Text
                style={[styles.itemCountBadgeText, TABULAR_NUMS]}
                allowFontScaling={false}
              >
                {pres.itemCountBadge}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Cột giữa: Loại bữa · Giờ ăn + Tóm tắt món thật */}
        <View style={styles.mealMidCol}>
          <View style={styles.mealTitleLine}>
            <Text
              style={styles.mealSlot}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
            >
              {pres.slotLabel}
            </Text>
            {pres.timeLabel ? (
              <Text
                style={[styles.mealTime, TABULAR_NUMS]}
                numberOfLines={1}
                maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
              >
                · {pres.timeLabel}
              </Text>
            ) : null}
            {pres.hasAiEstimate ? (
              <View style={styles.aiEstimateDot} />
            ) : null}
          </View>

          <View style={styles.mealSummaryRow}>
            <Text
              style={styles.mealItemSummary}
              numberOfLines={2}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
            >
              {pres.itemSummaryNames}
            </Text>
            {pres.extraItemsLabel ? (
              <View style={styles.extraItemsPill}>
                <Text
                  style={[styles.extraItemsText, TABULAR_NUMS]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  {pres.extraItemsLabel}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Cột phải: Tổng kcal + Chevron mở rộng */}
        <View style={styles.mealRightCol}>
          <Text
            style={[styles.mealKcal, TABULAR_NUMS]}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            {pres.kcalText}
          </Text>
          <ExpandChevron expanded={isExpanded} />
        </View>
      </Pressable>

      {isExpanded ? (
        <View style={styles.mealExpandedBody}>
          <Text
            style={[styles.mealMacroLine, TABULAR_NUMS]}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          >
            {pres.macroLine}
          </Text>

          {meal.meal_log_items.length > 0 ? (
            <View style={styles.mealItemsList}>
              {meal.meal_log_items.map((item) => {
                const isEst =
                  item.source === 'ai_estimate' ||
                  item.flags.includes('ai_estimate');
                const portionText = formatMealItemPortion(item);

                return (
                  <View key={item.id} style={styles.mealItemRow}>
                    <FoodIllustration
                      assetId={resolveMealItemAsset(item)}
                      size={28}
                    />

                    <View style={styles.mealItemInfo}>
                      <View style={styles.mealItemNameRow}>
                        <Text
                          style={styles.mealItemName}
                          numberOfLines={2}
                          maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
                        >
                          {item.display_name}
                        </Text>
                        {isEst ? (
                          <View style={styles.aiBadge}>
                            <Text
                              style={styles.aiBadgeText}
                              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                            >
                              AI ước tính
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {portionText ? (
                        <Text
                          style={[styles.mealItemPortion, TABULAR_NUMS]}
                          maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                        >
                          {portionText}
                        </Text>
                      ) : null}
                    </View>

                    <Text
                      style={[styles.mealItemKcal, TABULAR_NUMS]}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      {formatViNumber(item.kcal)} kcal
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </SurfaceCard>
  );
});

/**
 * Hero & Tổng quan ngày + Nhật ký bữa ăn chuẩn V2 (Reference 01):
 * - Hero thoáng trực tiếp trên nền Warm Ivory (#F7F5EE) kèm phong cảnh ruộng bậc thang góc phải.
 * - Bố cục 2 cột (~42% CalorieRing / ~58% Đã nạp + 3 macro Đạm, Tinh bột, Chất béo).
 * - Chạm vùng Hero chuyển nhanh giữa 2 chế độ xem dinh dưỡng hiện có.
 * - Nhật ký bữa ăn dạng Accordion gọn nhẹ, hình minh họa 48dp, bảo toàn đầy đủ thao tác mở/thu gọn.
 */
export const DaySummary = React.memo(function DaySummary({
  profile,
  profileLoaded,
  profileError = null,
  summary,
  loading,
  initialLoadFailed = false,
  middleSlot,
}: DaySummaryProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 370;
  const ringSize = isNarrow ? 120 : 136;
  const ringStroke = isNarrow ? 10 : 12;

  // Chạm vùng Hero để chuyển nhanh chế độ xem "Còn lại" <-> "Đã nạp / Mục tiêu"
  const [showEatenMode, setShowEatenMode] = useState(false);
  const [expandedMeals, setExpandedMeals] = useState<Record<string, boolean>>({});

  const { totals, meals } = summary;
  // Chỉ hiển thị số liệu khi cả bữa ăn lẫn hồ sơ lần đầu đã tải xong (tránh nháy 0 giả hoặc "chưa đặt mục tiêu" giả)
  const isInitialHeroLoading = !profileLoaded || (loading && meals.length === 0);

  const vm = useMemo(
    () =>
      computeDaySummaryViewModel({
        profile,
        totals,
        showEatenMode,
        hasProfileError: Boolean(profileError && !profile),
        overThresholdKcal: DEFAULT_OVER_TARGET_KCAL,
      }),
    [profile, totals, showEatenMode, profileError],
  );

  const toggleMeal = useCallback((mealId: string) => {
    setExpandedMeals((prev) => ({ ...prev, [mealId]: !prev[mealId] }));
  }, []);

  const toggleEatenMode = useCallback(() => {
    setShowEatenMode((prev) => !prev);
  }, []);

  return (
    <View style={styles.wrapper}>
      {/* Hero Block thoáng trực tiếp trên Warm Ivory — không bọc thẻ nặng */}
      <View style={styles.heroSection}>
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroTitleWrap}>
            <Text
              style={TYPOGRAPHY.screenTitle}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
            >
              Hôm nay
            </Text>
            <Text
              style={styles.heroDate}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
            >
              {formatVietnamFullDate()}
            </Text>
          </View>

          <View style={styles.heroBackdropWrap} pointerEvents="none">
            <EditorialIllustration
              id="hero_rice_terrace"
              width={isNarrow ? 172 : 196}
              style={styles.heroBackdropImage}
            />
          </View>
        </View>

        {isInitialHeroLoading ? (
          <View style={[styles.nutritionRow, isNarrow && styles.nutritionRowNarrow]}>
            <View
              style={[
                styles.ringSkeleton,
                {
                  width: ringSize,
                  height: ringSize,
                  borderRadius: ringSize / 2,
                },
              ]}
            />
            <View style={styles.rightCol}>
              <View style={styles.skeletonKcalBlock}>
                <View style={styles.skeletonLabel} />
                <View style={styles.skeletonNumber} />
                <View style={styles.skeletonBar} />
              </View>
              <View style={styles.macroRow}>
                {[0, 1, 2].map((idx) => (
                  <View key={idx} style={styles.macroCol}>
                    <View style={styles.skeletonMacroLabel} />
                    <View style={styles.skeletonMacroVal} />
                    <View style={styles.skeletonMacroBar} />
                  </View>
                ))}
              </View>
            </View>
          </View>
        ) : (
          <Pressable
            style={({ pressed }) => [
              styles.nutritionRow,
              isNarrow && styles.nutritionRowNarrow,
              pressed && styles.heroPressed,
            ]}
            onPress={toggleEatenMode}
            accessibilityRole="button"
            accessibilityLabel="Chạm để đổi chế độ xem dinh dưỡng hôm nay"
          >
            {/* Cột trái (~42%): CalorieRing */}
            <View style={[styles.ringCol, { width: ringSize }]}>
              <CalorieRing
                consumed={vm.consumedKcal}
                target={vm.hasTarget ? vm.targetKcal : 0}
                size={ringSize}
                strokeWidth={ringStroke}
                displayMode={vm.ringDisplayMode}
                overThresholdKcal={DEFAULT_OVER_TARGET_KCAL}
              />
            </View>

            {/* Cột phải (~58%): Đã nạp + thanh tiến độ kcal + 3 macro Đạm, Tinh bột, Chất béo */}
            <View style={styles.rightCol}>
              <View style={styles.kcalBlock}>
                <Text
                  style={styles.kcalHeading}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  {vm.rightHeading}
                </Text>

                <View style={styles.kcalValueRow}>
                  <Text
                    style={[
                      styles.kcalPrimary,
                      TABULAR_NUMS,
                      showEatenMode && vm.isOverTarget && styles.kcalPrimaryOver,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    {vm.rightPrimaryValue}
                  </Text>
                  {vm.rightTargetSuffix ? (
                    <Text
                      style={[styles.kcalSuffix, TABULAR_NUMS]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                    >
                      {vm.rightTargetSuffix}
                    </Text>
                  ) : null}
                </View>

                <MacroProgressBar
                  kind="kcal"
                  current={vm.consumedKcal}
                  target={vm.targetKcal}
                  height={6}
                  fillColorOverride={vm.isOverTarget ? COLORS.overTarget : undefined}
                />
              </View>

              <View style={[styles.macroRow, isNarrow && styles.macroRowNarrow]}>
                {vm.macros.map((macro) => (
                  <View key={macro.kind} style={styles.macroCol}>
                    <MacroProgressBar
                      kind={macro.kind}
                      label={macro.label}
                      valueText={macro.valueText}
                      current={macro.current}
                      target={macro.target}
                      height={5}
                    />
                  </View>
                ))}
              </View>
            </View>
          </Pressable>
        )}
      </View>

      {/* Khu vực Ăn lại nhanh */}
      {middleSlot}

      {/* Nhật ký bữa ăn */}
      <View style={styles.mealsSection}>
        <View style={styles.sectionHeader}>
          <Text
            style={TYPOGRAPHY.sectionTitle}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
          >
            Nhật ký bữa ăn
          </Text>
          {!loading || meals.length > 0 ? (
            <Text
              style={[styles.sectionCount, TABULAR_NUMS]}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {meals.length} bữa
            </Text>
          ) : null}
        </View>

        {loading && meals.length === 0 ? (
          <View style={styles.mealsList}>
            {[0, 1].map((idx) => (
              <SurfaceCard key={idx} variant="default" padding="md" style={styles.mealSkeletonCard}>
                <View style={styles.mealSkeletonThumb} />
                <View style={styles.mealSkeletonLines}>
                  <View style={styles.mealSkeletonTitle} />
                  <View style={styles.mealSkeletonSub} />
                </View>
                <View style={styles.mealSkeletonKcal} />
              </SurfaceCard>
            ))}
          </View>
        ) : initialLoadFailed && meals.length === 0 ? (
          <SurfaceCard variant="default" padding="lg" style={styles.failedMealsCard}>
            <Text
              style={styles.failedMealsText}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
            >
              Chưa tải được nhật ký bữa ăn. Kéo xuống hoặc chạm "Thử lại" phía trên.
            </Text>
          </SurfaceCard>
        ) : meals.length === 0 ? (
          <EmptyStateCard
            illustration={<CategoryIllustration category="meal" size={52} />}
            title="Chưa có bữa ăn hôm nay"
            description="Chạm thanh bên dưới để nói, nhập món ăn hoặc chụp nhãn dinh dưỡng."
          />
        ) : (
          <View style={styles.mealsList}>
            {meals.map((meal) => (
              <MealLogCard
                key={meal.id}
                meal={meal}
                isExpanded={Boolean(expandedMeals[meal.id])}
                onToggle={toggleMeal}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACE.xl,
  },
  heroSection: {
    gap: SPACE.md + 2,
  },
  heroHeaderRow: {
    position: 'relative',
    minHeight: 62,
    justifyContent: 'center',
    paddingTop: 2,
    paddingBottom: 4,
  },
  heroTitleWrap: {
    zIndex: 2,
    maxWidth: '62%',
    gap: 2,
  },
  heroDate: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: COLORS.inkMuted,
  },
  heroBackdropWrap: {
    position: 'absolute',
    right: -16,
    top: -16,
    zIndex: 0,
  },
  heroBackdropImage: {
    opacity: 0.94,
  },
  nutritionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingVertical: 2,
  },
  nutritionRowNarrow: {
    gap: SPACE.md,
  },
  heroPressed: {
    opacity: 0.92,
  },
  ringCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightCol: {
    flex: 1,
    gap: 14,
    justifyContent: 'center',
  },
  kcalBlock: {
    gap: 5,
  },
  kcalHeading: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  kcalValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 4,
  },
  kcalPrimary: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 25,
    letterSpacing: -0.3,
    color: COLORS.ink,
  },
  kcalPrimaryOver: {
    color: COLORS.overTarget,
  },
  kcalSuffix: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
    color: COLORS.inkMuted,
    flexShrink: 1,
  },
  macroRow: {
    flexDirection: 'row',
    gap: 10,
  },
  macroRowNarrow: {
    gap: 6,
  },
  macroCol: {
    flex: 1,
    minWidth: 0,
  },
  // Hero Skeleton
  ringSkeleton: {
    borderWidth: 12,
    borderColor: COLORS.surfaceSubtle,
    backgroundColor: 'transparent',
  },
  skeletonKcalBlock: {
    gap: 8,
  },
  skeletonLabel: {
    width: 56,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonNumber: {
    width: 132,
    height: 18,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonBar: {
    width: '100%',
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonMacroLabel: {
    width: '70%',
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.surfaceSubtle,
    marginBottom: 4,
  },
  skeletonMacroVal: {
    width: '55%',
    height: 13,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
    marginBottom: 5,
  },
  skeletonMacroBar: {
    width: '100%',
    height: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  // Nhật ký bữa ăn
  mealsSection: {
    gap: SPACE.sm + 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sectionCount: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  mealsList: {
    gap: 10,
  },
  mealCard: {
    overflow: 'hidden',
  },
  mealRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 72,
    gap: 12,
  },
  mealRowPressed: {
    backgroundColor: COLORS.illustrationBg,
  },
  mealThumbWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  itemCountBadge: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.forest,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.inkOnForest,
    lineHeight: 12,
  },
  mealMidCol: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  mealTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  mealSlot: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    color: COLORS.ink,
  },
  mealTime: {
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  aiEstimateDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.warning,
  },
  mealSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mealItemSummary: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  extraItemsPill: {
    flexShrink: 0,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  extraItemsText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    color: COLORS.inkSecondary,
  },
  mealRightCol: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mealKcal: {
    flexShrink: 0,
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 20,
    color: COLORS.ink,
  },
  mealExpandedBody: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: BORDER_WIDTH.hairline,
    borderTopColor: COLORS.divider,
    gap: 10,
  },
  mealMacroLine: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  mealItemsList: {
    gap: 8,
  },
  mealItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mealItemInfo: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  mealItemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  mealItemName: {
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 19,
    color: COLORS.ink,
    flexShrink: 1,
  },
  mealItemPortion: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  aiBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.warningSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.warningBorder,
  },
  aiBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 13,
    color: COLORS.warningText,
  },
  mealItemKcal: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  // Meal Skeleton
  mealSkeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mealSkeletonThumb: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  mealSkeletonLines: {
    flex: 1,
    gap: 7,
  },
  mealSkeletonTitle: {
    width: '48%',
    height: 13,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
  },
  mealSkeletonSub: {
    width: '72%',
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
  },
  mealSkeletonKcal: {
    width: 56,
    height: 14,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
  },
  failedMealsCard: {
    alignItems: 'center',
  },
  failedMealsText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
});

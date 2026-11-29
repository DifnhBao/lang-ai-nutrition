import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MealSlot, Profile } from '../shared/schemas/domain';
import { formatVietnamTime, type TodaySummaryData } from '../lib/api';
import {
  CARD_SHADOW,
  COLORS,
  formatViNumber,
  RADII,
  TABULAR_NUMS,
} from '../theme/tokens';
import { ExpandChevron } from './ExpandChevron';

interface DaySummaryProps {
  profile: Profile | null;
  summary: TodaySummaryData;
  loading: boolean;
  middleSlot?: React.ReactNode;
}

const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Sáng',
  lunch: 'Trưa',
  dinner: 'Tối',
  snack: 'Phụ',
};

function clampPct(value: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(100, (value / target) * 100));
}

function MacroColumn({
  label,
  current,
  target,
  showEaten,
  color,
  trackColor,
}: {
  label: string;
  current: number;
  target: number;
  showEaten: boolean;
  color: string;
  trackColor: string;
}) {
  const pct = clampPct(current, target);
  const remain = Math.max(0, Math.round(target - current));
  const valueText = showEaten
    ? `${Math.round(current)}/${target}g`
    : remain > 0
      ? `${remain}g`
      : 'Đủ';

  return (
    <View style={styles.macroCol}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={[styles.macroValue, TABULAR_NUMS]}>{valueText}</Text>
      <View style={[styles.macroTrack, { backgroundColor: trackColor }]}>
        <View style={[styles.macroFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function DaySummary({
  profile,
  summary,
  loading,
  middleSlot,
}: DaySummaryProps) {
  // Chạm vào Hero Card để chuyển nhanh giữa xem "Còn thiếu" và "Đã ăn / Mục tiêu"
  const [showEatenMode, setShowEatenMode] = useState(false);
  const [expandedMeals, setExpandedMeals] = useState<Record<string, boolean>>({});

  const targetKcal = profile?.target_kcal ?? 2500;
  const targetProtein = profile?.target_protein_g ?? 140;
  const targetCarb = profile?.target_carb_g ?? 320;
  const targetFat = profile?.target_fat_g ?? 70;

  const { totals, meals } = summary;
  const remainKcal = Math.round(targetKcal - totals.kcal);
  const kcalPct = clampPct(totals.kcal, targetKcal);

  const heroNumber = showEatenMode
    ? formatViNumber(totals.kcal)
    : remainKcal > 0
      ? formatViNumber(remainKcal)
      : remainKcal < -80
        ? `+${formatViNumber(Math.abs(remainKcal))}`
        : 'Đủ';

  const heroCaption = showEatenMode
    ? `/ ${formatViNumber(targetKcal)} kcal đã ăn`
    : remainKcal > 0
      ? 'kcal còn thiếu'
      : remainKcal < -80
        ? 'kcal vượt mục tiêu'
        : 'mục tiêu hôm nay';

  const toggleMeal = (mealId: string) => {
    setExpandedMeals((prev) => ({ ...prev, [mealId]: !prev[mealId] }));
  };

  return (
    <View style={styles.wrapper}>
      {/* Hero Summary Card — 1 cái nhìn thấy ngay phần còn thiếu */}
      <Pressable
        style={styles.heroCard}
        onPress={() => setShowEatenMode((prev) => !prev)}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroLeft}>
            <Text style={[styles.heroNumber, TABULAR_NUMS]}>{heroNumber}</Text>
            <Text style={styles.heroCaption}>{heroCaption}</Text>
          </View>

          <View style={styles.heroRight}>
            <View
              style={[
                styles.pctPill,
                kcalPct >= 100 ? styles.pctPillDone : styles.pctPillActive,
              ]}
            >
              <Text
                style={[
                  styles.pctPillText,
                  TABULAR_NUMS,
                  kcalPct >= 100 && styles.pctPillTextDone,
                ]}
              >
                {Math.round(kcalPct)}%
              </Text>
            </View>
            <Text style={[styles.heroSubRatio, TABULAR_NUMS]}>
              {formatViNumber(totals.kcal)} / {formatViNumber(targetKcal)}
            </Text>
          </View>
        </View>

        <View style={styles.mainTrack}>
          <View
            style={[
              styles.mainFill,
              {
                width: `${kcalPct}%`,
                backgroundColor: kcalPct > 108 ? COLORS.orange : COLORS.brand,
              },
            ]}
          />
        </View>

        <View style={styles.macroRow}>
          <MacroColumn
            label="Đạm"
            current={totals.protein_g}
            target={targetProtein}
            showEaten={showEatenMode}
            color={COLORS.protein}
            trackColor={COLORS.proteinSoft}
          />
          <MacroColumn
            label="Tinh bột"
            current={totals.carb_g}
            target={targetCarb}
            showEaten={showEatenMode}
            color={COLORS.carb}
            trackColor={COLORS.carbSoft}
          />
          <MacroColumn
            label="Béo"
            current={totals.fat_g}
            target={targetFat}
            showEaten={showEatenMode}
            color={COLORS.fat}
            trackColor={COLORS.fatSoft}
          />
        </View>
      </Pressable>

      {middleSlot}

      {/* Nhật ký hôm nay dạng Accordion thu gọn */}
      <View style={styles.mealsSection}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Hôm nay</Text>
          <Text style={[styles.sectionCount, TABULAR_NUMS]}>
            {meals.length} bữa
          </Text>
        </View>

        {loading && meals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Đang tải...</Text>
          </View>
        ) : meals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Chưa có bữa ăn nào hôm nay</Text>
          </View>
        ) : (
          <View style={styles.mealsList}>
            {meals.map((meal) => {
              const isExpanded = Boolean(expandedMeals[meal.id]);
              const hasAiEstimate = meal.meal_log_items.some(
                (it) => it.source === 'ai_estimate' || it.flags.includes('ai_estimate'),
              );
              const slotLabel = meal.meal_slot
                ? `Bữa ${MEAL_SLOT_LABELS[meal.meal_slot].toLowerCase()}`
                : 'Bữa ăn';
              const timeLabel = formatVietnamTime(meal.eaten_at);

              return (
                <Pressable
                  key={meal.id}
                  style={styles.mealCard}
                  onPress={() => toggleMeal(meal.id)}
                >
                  <View style={styles.mealHeader}>
                    <View style={styles.mealTitleRow}>
                      <Text style={styles.mealSlot}>{slotLabel}</Text>
                      {timeLabel ? (
                        <Text style={[styles.mealTime, TABULAR_NUMS]}>
                          {timeLabel}
                        </Text>
                      ) : null}
                      {hasAiEstimate ? (
                        <View style={styles.aiDot} />
                      ) : null}
                    </View>

                    <View style={styles.mealRight}>
                      <Text style={[styles.mealKcal, TABULAR_NUMS]}>
                        {formatViNumber(meal.total_kcal)}
                      </Text>
                      <ExpandChevron expanded={isExpanded} />
                    </View>
                  </View>

                  <Text style={[styles.mealMacros, TABULAR_NUMS]}>
                    Đạm {Math.round(meal.total_protein_g)}g · TB{' '}
                    {Math.round(meal.total_carb_g)}g · Béo{' '}
                    {Math.round(meal.total_fat_g)}g
                  </Text>

                  {isExpanded ? (
                    <View style={styles.mealItemsList}>
                      {meal.meal_log_items.map((item) => {
                        const isEst =
                          item.source === 'ai_estimate' ||
                          item.flags.includes('ai_estimate');
                        const portionSuffix = item.grams
                          ? ` · ${Math.round(item.grams)}g`
                          : item.portion_fraction
                            ? ` · ${Math.round(item.portion_fraction * 100)}% nồi`
                            : '';
                        return (
                          <View key={item.id} style={styles.mealItemRow}>
                            <Text style={styles.mealItemName} numberOfLines={1}>
                              {item.display_name}
                              {portionSuffix}
                              {isEst ? ' ✦' : ''}
                            </Text>
                            <Text style={[styles.mealItemKcal, TABULAR_NUMS]}>
                              {Math.round(item.kcal)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 18,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.hero,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLeft: {
    gap: 2,
  },
  heroNumber: {
    fontSize: 40,
    fontWeight: '800',
    color: COLORS.ink,
    lineHeight: 46,
    letterSpacing: -0.8,
  },
  heroCaption: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  heroRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  pctPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pctPillActive: {
    backgroundColor: COLORS.brandSoft,
  },
  pctPillDone: {
    backgroundColor: COLORS.brand,
  },
  pctPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  pctPillTextDone: {
    color: '#FFFFFF',
  },
  heroSubRatio: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSubtle,
  },
  mainTrack: {
    height: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    overflow: 'hidden',
    marginTop: 16,
  },
  mainFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  macroRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  macroCol: {
    flex: 1,
    gap: 4,
  },
  macroLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  macroValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  macroTrack: {
    height: 6,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    marginTop: 2,
  },
  macroFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  mealsSection: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.inkSubtle,
  },
  mealsList: {
    gap: 8,
  },
  mealCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mealTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mealSlot: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  mealTime: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSubtle,
  },
  aiDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.amber,
  },
  mealRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mealKcal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  mealMacros: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.inkMuted,
  },
  mealItemsList: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    gap: 6,
  },
  mealItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  mealItemName: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    flex: 1,
  },
  mealItemKcal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PotWithIngredients } from '../lib/api';
import { getPotSummary } from '../lib/potPresentation';
import type { CookingMethod } from '../shared/schemas/domain';
import { COLORS, formatViDecimal, formatViNumber, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { ExpandChevron } from './ExpandChevron';
import { FoodIllustration } from './illustrations/FoodIllustration';
import { PotMacroValues } from './PotMacroValues';
import { PrimaryButton } from './ui/PrimaryButton';
import { SurfaceCard } from './ui/SurfaceCard';

const COOKING_METHOD_LABELS: Record<CookingMethod, string> = {
  kho: 'Kho',
  xao: 'Xào',
  chien: 'Chiên',
  luoc: 'Luộc',
  canh: 'Canh',
  nuong: 'Nướng',
  other: 'Nấu mẻ',
};

interface PotCardProps {
  pot: PotWithIngredients;
  expanded: boolean;
  busy: boolean;
  onToggleIngredients: () => void;
  onEatFromPot: () => void;
  onEditCookedGrams: () => void;
  onChangeStatus: () => void;
}

export function PotCard({
  pot,
  expanded,
  busy,
  onToggleIngredients,
  onEatFromPot,
  onEditCookedGrams,
  onChangeStatus,
}: PotCardProps) {
  const summary = getPotSummary(pot);
  const { isFinished, remainingPct, cookedGrams, rawGrams, plannedServings, servingsRemaining } = summary;
  const method = pot.cooking_method ? COOKING_METHOD_LABELS[pot.cooking_method] : null;
  const hasIngredients = pot.pot_ingredients.length > 0;
  const remainingLabel = isFinished ? 'Đã hết' : `Còn ${remainingPct}%`;
  const identity = (
    <>
      <FoodIllustration isPot name={pot.name} size={58} />
      <View style={styles.identity}>
        <Text style={TYPOGRAPHY.cardTitle}>{pot.name}</Text>
        {method ? <Text style={styles.method}>{method}</Text> : null}
      </View>
      {hasIngredients ? <ExpandChevron expanded={expanded} /> : null}
    </>
  );

  return (
    <SurfaceCard style={styles.card} variant={isFinished ? 'warm' : 'default'}>
      {hasIngredients ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${pot.name}${method ? `, ${method}` : ''}, ${expanded ? 'thu gọn' : 'xem'} nguyên liệu`}
          accessibilityState={{ expanded }}
          onPress={onToggleIngredients}
          style={({ pressed }) => [styles.header, pressed && styles.pressed]}
        >
          {identity}
        </Pressable>
      ) : (
        <View style={styles.header}>{identity}</View>
      )}

      <View style={styles.details}>
        <View style={styles.progressRow} accessible accessibilityLabel={remainingLabel}>
          <View style={styles.progressTrack}>
            <View style={[
              styles.progressFill,
              { width: `${summary.remainingFraction * 100}%` },
              remainingPct <= 25 && styles.progressLow,
            ]} />
          </View>
          <Text style={[styles.remainingPill, remainingPct <= 25 && styles.remainingPillLow, TABULAR_NUMS]}>
            {remainingLabel}
          </Text>
        </View>
        {!isFinished && servingsRemaining !== null ? (
          <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>
            {servingsRemaining > 0 && servingsRemaining < 0.05
              ? 'Còn dưới 0,1 phần'
              : `Còn khoảng ${formatViDecimal(servingsRemaining).replace(/,0$/, '')} phần`}
          </Text>
        ) : null}
        <View style={styles.metrics}>
          <Text style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS]}>
            Tổng {summary.totalKcal === null ? '—' : formatViNumber(summary.totalKcal)} kcal
          </Text>
          {summary.kcalPerServing !== null ? (
            <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
              ≈ {formatViNumber(summary.kcalPerServing)} kcal/phần
            </Text>
          ) : null}
          {plannedServings !== null ? (
            <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
              {formatViDecimal(plannedServings).replace(/,0$/, '')} suất dự kiến
            </Text>
          ) : null}
        </View>
        {rawGrams !== null || cookedGrams !== null ? (
          <View style={styles.metrics}>
            {rawGrams !== null ? (
              <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>Tổng sống {formatViNumber(rawGrams)} g</Text>
            ) : null}
            {cookedGrams !== null ? (
              <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
                Tổng chín {formatViDecimal(cookedGrams).replace(/,0$/, '')} g
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.nutrition}>
        <Text style={TYPOGRAPHY.caption}>Macro toàn nồi</Text>
        <PotMacroValues nutrition={{
          kcal: pot.total_kcal,
          protein_g: pot.total_protein_g,
          carb_g: pot.total_carb_g,
          fat_g: pot.total_fat_g,
        }} />
      </View>

      {expanded && hasIngredients ? (
        <View style={styles.ingredients}>
          <Text style={TYPOGRAPHY.captionStrong}>Nguyên liệu</Text>
          {pot.pot_ingredients.map((ingredient) => (
            <View key={ingredient.id} style={styles.ingredient}>
              <Text style={[TYPOGRAPHY.body, styles.ingredientName]}>
                {ingredient.display_name}{ingredient.is_oil_suggestion ? ' · Dầu gợi ý' : ''}
              </Text>
              <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>
                {formatViNumber(ingredient.raw_grams)} g · {formatViNumber(ingredient.kcal)} kcal
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        {isFinished ? (
          <PrimaryButton
            label="Mở lại nồi"
            onPress={onChangeStatus}
            loading={busy}
            style={styles.action}
            fullWidth={false}
            size="sm"
          />
        ) : (
          <>
            <PrimaryButton
              label="Ăn từ nồi này"
              onPress={onEatFromPot}
              disabled={busy}
              style={styles.action}
              fullWidth={false}
              size="sm"
            />
            <PrimaryButton
              label={cookedGrams === null ? 'Cân chín' : `${formatViDecimal(cookedGrams).replace(/,0$/, '')} g chín`}
              accessibilityLabel={cookedGrams === null ? 'Cân chín' : 'Sửa tổng gram chín'}
              onPress={onEditCookedGrams}
              disabled={busy}
              style={styles.action}
              size="sm"
              variant="secondary"
              fullWidth={false}
            />
            <PrimaryButton
              label="Đã hết"
              accessibilityLabel="Đánh dấu nồi đã hết"
              onPress={onChangeStatus}
              loading={busy}
              style={styles.action}
              size="sm"
              variant="ghost"
              fullWidth={false}
            />
          </>
        )}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACE.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH_TARGET.min },
  pressed: { opacity: 0.8 },
  identity: { flex: 1, gap: SPACE.xs, alignItems: 'flex-start' },
  method: {
    ...TYPOGRAPHY.micro,
    backgroundColor: COLORS.sandSoft,
    color: COLORS.ink,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    paddingHorizontal: SPACE.sm,
    paddingVertical: 2,
  },
  details: { gap: SPACE.xs },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  progressTrack: { flex: 1, height: 8, borderRadius: RADII.pill, backgroundColor: COLORS.sage, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: RADII.pill, backgroundColor: COLORS.limeDeep },
  progressLow: { backgroundColor: COLORS.warning },
  remainingPill: {
    ...TYPOGRAPHY.captionStrong,
    color: COLORS.forest,
    backgroundColor: COLORS.sageSoft,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    paddingHorizontal: SPACE.sm,
    paddingVertical: 2,
  },
  remainingPillLow: { color: COLORS.warningText, backgroundColor: COLORS.warningSoft },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACE.md, rowGap: SPACE.xs },
  nutrition: { gap: SPACE.xs },
  ingredients: { borderTopWidth: 1, borderColor: COLORS.divider, paddingTop: SPACE.sm, gap: SPACE.xs },
  ingredient: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: SPACE.sm },
  ingredientName: { flexGrow: 1, flexBasis: '48%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.xs },
  action: { minHeight: TOUCH_TARGET.min, minWidth: TOUCH_TARGET.min, paddingHorizontal: SPACE.sm },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, formatViNumber, RADII, SPACE, TABULAR_NUMS } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import type { NutritionMacros } from '../shared/schemas/parse';

export function PotMacroValues({ nutrition }: { nutrition: NutritionMacros | null }) {
  const values = [
    { label: 'Đạm', grams: nutrition?.protein_g, color: COLORS.protein, background: COLORS.proteinSoft },
    { label: 'Tinh bột', grams: nutrition?.carb_g, color: COLORS.carbText, background: COLORS.carbSoft },
    { label: 'Chất béo', grams: nutrition?.fat_g, color: COLORS.fat, background: COLORS.fatSoft },
  ];
  return (
    <View style={styles.row}>
      {values.map(({ label, grams, color, background }) => (
        <Text key={label} style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS, styles.pill, {
          color,
          backgroundColor: background,
        }]}>
          {label} {grams !== undefined && Number.isFinite(grams) && grams >= 0
            ? `${formatViNumber(grams)} g`
            : '—'}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
  pill: {
    paddingHorizontal: SPACE.sm,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
});

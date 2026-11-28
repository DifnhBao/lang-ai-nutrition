import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { QuickRepeatItem } from '../lib/api';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';

interface QuickRepeatListProps {
  items: QuickRepeatItem[];
  busyKey: string | null;
  onQuickLog: (item: QuickRepeatItem) => void;
}

export function QuickRepeatList({
  items,
  busyKey,
  onQuickLog,
}: QuickRepeatListProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.title}>Ăn lại nhanh</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {items.map((item) => {
          const isBusy = busyKey === item.key;
          return (
            <Pressable
              key={item.key}
              style={({ pressed }) => [
                styles.chip,
                pressed && styles.chipPressed,
                busyKey !== null && !isBusy && styles.chipDimmed,
              ]}
              disabled={busyKey !== null}
              onPress={() => onQuickLog(item)}
            >
              <View style={styles.topRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.display_name}
                </Text>
                {isBusy ? (
                  <ActivityIndicator size="small" color={COLORS.brand} />
                ) : (
                  <View style={styles.plusCircle}>
                    <Text style={styles.plusText}>+</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.meta, TABULAR_NUMS]} numberOfLines={1}>
                {Math.round(item.grams)}g · {Math.round(item.kcal)} kcal
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    paddingHorizontal: 2,
  },
  scrollContent: {
    gap: 8,
    paddingRight: 4,
  },
  chip: {
    width: 154,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 5,
  },
  chipPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }],
  },
  chipDimmed: {
    opacity: 0.5,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    flex: 1,
  },
  plusCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.brandDark,
    lineHeight: 18,
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
});

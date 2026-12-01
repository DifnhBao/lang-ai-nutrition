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
import {
  BORDER_WIDTH,
  COLORS,
  formatViNumber,
  RADII,
  SHADOWS,
  SPACE,
  TABULAR_NUMS,
} from '../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../theme/typography';
import { AppIcon, CategoryIllustration, FoodIllustration } from './illustrations';
import { SurfaceCard } from './ui';

interface QuickRepeatListProps {
  items: QuickRepeatItem[];
  busyKey: string | null;
  loading?: boolean;
  onQuickLog: (item: QuickRepeatItem) => void;
}

/**
 * Danh sách "Ăn lại nhanh" 1 chạm chuẩn V2 (PRD F8):
 * - Thẻ cuộn ngang nền Surface, viền mảnh, minh họa màu nước 32dp, tên món, gram/kcal thật và nút `+`.
 * - Bảo toàn thao tác 1 chạm, vô hiệu hóa toàn bộ khi đang lưu để tránh ghi trùng khi bấm liên tục.
 */
export const QuickRepeatList = React.memo(function QuickRepeatList({
  items,
  busyKey,
  loading = false,
  onQuickLog,
}: QuickRepeatListProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text
          style={TYPOGRAPHY.sectionTitle}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
        >
          Ăn lại nhanh
        </Text>
      </View>

      {loading && items.length === 0 ? (
        <View style={styles.skeletonRow}>
          {[0, 1].map((idx) => (
            <View key={idx} style={styles.skeletonCard}>
              <View style={styles.skeletonThumb} />
              <View style={styles.skeletonTextCol}>
                <View style={styles.skeletonLinePrimary} />
                <View style={styles.skeletonLineSecondary} />
              </View>
            </View>
          ))}
        </View>
      ) : items.length === 0 ? (
        <SurfaceCard variant="default" padding="sm" style={styles.emptyCard}>
          <CategoryIllustration category="meal" size={28} />
          <Text
            style={styles.emptyText}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          >
            Chưa có món ăn lại nhanh — các món bạn ghi sẽ xuất hiện tại đây.
          </Text>
        </SurfaceCard>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {items.map((item) => {
            const isBusy = busyKey === item.key;
            const isLocked = busyKey !== null;
            return (
              <Pressable
                key={item.key}
                style={({ pressed }) => [
                  styles.card,
                  pressed && !isLocked && styles.cardPressed,
                  isLocked && !isBusy && styles.cardDimmed,
                ]}
                disabled={isLocked}
                onPress={() => onQuickLog(item)}
                accessibilityRole="button"
                accessibilityLabel={`Ghi nhanh ${item.display_name}, ${Math.round(item.grams)} gram, ${Math.round(item.kcal)} kcal`}
                accessibilityState={{ disabled: isLocked, busy: isBusy }}
              >
                <FoodIllustration
                  name={item.display_name}
                  state={item.state}
                  source={item.source}
                  size={32}
                />

                <View style={styles.infoCol}>
                  <Text
                    style={styles.name}
                    numberOfLines={2}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                  >
                    {item.display_name}
                  </Text>
                  <Text
                    style={[styles.meta, TABULAR_NUMS]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    {Math.round(item.grams)}g · {formatViNumber(item.kcal)} kcal
                  </Text>
                </View>

                <View style={[styles.plusCircle, isBusy && styles.plusCircleBusy]}>
                  {isBusy ? (
                    <ActivityIndicator size="small" color={COLORS.forest} />
                  ) : (
                    <AppIcon name="plus" size={13} color={COLORS.forest} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACE.sm + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  scrollContent: {
    gap: 10,
    paddingRight: 4,
  },
  card: {
    minWidth: 212,
    maxWidth: 268,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    gap: 10,
    ...SHADOWS.card,
  },
  cardPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.985 }],
  },
  cardDimmed: {
    opacity: 0.5,
  },
  infoCol: {
    flex: 1,
    gap: 3,
    minWidth: 112,
  },
  name: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    color: COLORS.ink,
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  plusCircle: {
    width: 26,
    height: 26,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.sageSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.sageBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusCircleBusy: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
    color: COLORS.inkMuted,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  skeletonCard: {
    flex: 1,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    gap: 10,
  },
  skeletonThumb: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonTextCol: {
    flex: 1,
    gap: 6,
  },
  skeletonLinePrimary: {
    height: 11,
    width: '72%',
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonLineSecondary: {
    height: 9,
    width: '54%',
    borderRadius: 5,
    backgroundColor: COLORS.surfaceSubtle,
  },
});

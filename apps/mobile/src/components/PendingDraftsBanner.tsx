import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';

interface PendingDraftsBannerProps {
  needsReviewCount: number;
  queuedCount: number;
  processingCount: number;
  failedCount: number;
  onReviewNext: () => void;
  onRetrySync: () => void;
  onRetryFailed: () => void;
  onClearFailed: () => void;
}

/**
 * Banner 1 dòng gọn trên đầu HomeScreen theo chuẩn Warm Clean Organic:
 * - Ưu tiên 1: Có mục `needs_review` -> "Có N mục chờ xác nhận ›" (chạm mở thẳng Thẻ xác nhận)
 * - Ưu tiên 2: Đang chờ mạng / đang đồng bộ -> "Đang chờ mạng: N mục" hoặc "Đang đồng bộ N mục..."
 * - Ưu tiên 3: Có mục lỗi đồng bộ -> cho bấm Thử lại hoặc Xóa gọn
 */
export function PendingDraftsBanner({
  needsReviewCount,
  queuedCount,
  processingCount,
  failedCount,
  onReviewNext,
  onRetrySync,
  onRetryFailed,
  onClearFailed,
}: PendingDraftsBannerProps) {
  const pendingSyncCount = queuedCount + processingCount;

  if (needsReviewCount > 0) {
    return (
      <Pressable
        style={({ pressed }) => [
          styles.banner,
          styles.reviewBanner,
          pressed && styles.pressed,
        ]}
        onPress={onReviewNext}
        accessibilityRole="button"
        accessibilityLabel={`Mở mục chờ xác nhận (${needsReviewCount} mục)`}
      >
        <View style={styles.leftGroup}>
          <View style={styles.reviewDot} />
          <Text style={[styles.reviewText, TABULAR_NUMS]} numberOfLines={1}>
            Có {needsReviewCount} mục chờ xác nhận
            {pendingSyncCount > 0 ? ` · ${pendingSyncCount} chờ mạng` : ''}
          </Text>
        </View>
        <Text style={styles.reviewChevron}>›</Text>
      </Pressable>
    );
  }

  if (pendingSyncCount > 0) {
    const isSyncing = processingCount > 0;
    return (
      <Pressable
        style={({ pressed }) => [
          styles.banner,
          styles.syncBanner,
          pressed && !isSyncing && styles.pressed,
        ]}
        disabled={isSyncing}
        onPress={onRetrySync}
        accessibilityRole="button"
        accessibilityLabel="Trạng thái hàng đợi offline"
      >
        <View style={styles.leftGroup}>
          {isSyncing ? (
            <ActivityIndicator size="small" color={COLORS.amberDark} />
          ) : (
            <View style={styles.syncDot} />
          )}
          <Text style={[styles.syncText, TABULAR_NUMS]} numberOfLines={1}>
            {isSyncing
              ? `Đang đồng bộ ${pendingSyncCount} mục...`
              : `Đang chờ mạng: ${pendingSyncCount} mục`}
          </Text>
        </View>
        {!isSyncing ? <Text style={styles.syncAction}>Đồng bộ</Text> : null}
      </Pressable>
    );
  }

  if (failedCount > 0) {
    return (
      <View style={[styles.banner, styles.failedBanner]}>
        <View style={styles.leftGroup}>
          <View style={styles.failedDot} />
          <Text style={[styles.failedText, TABULAR_NUMS]} numberOfLines={1}>
            Lỗi đồng bộ: {failedCount} mục
          </Text>
        </View>
        <View style={styles.failedActions}>
          <Pressable
            style={({ pressed }) => [styles.miniBtn, pressed && styles.pressed]}
            onPress={onRetryFailed}
            hitSlop={6}
          >
            <Text style={styles.miniRetryText}>Thử lại</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.miniBtn, pressed && styles.pressed]}
            onPress={onClearFailed}
            hitSlop={6}
          >
            <Text style={styles.miniDismissText}>Xóa</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  reviewBanner: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brandBorder,
  },
  syncBanner: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amberBorder,
  },
  failedBanner: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.brand,
  },
  reviewText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  reviewChevron: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.brand,
    lineHeight: 20,
  },
  syncDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.amber,
  },
  syncText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  syncAction: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  failedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
  },
  failedText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.danger,
  },
  failedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
  },
  miniRetryText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.danger,
  },
  miniDismissText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  pressed: {
    opacity: 0.78,
  },
});

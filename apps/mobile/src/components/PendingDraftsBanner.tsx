import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from './illustrations';
import { PrimaryButton, SurfaceCard } from './ui';
import { COLORS, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';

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

export function PendingDraftsBanner({
  needsReviewCount, queuedCount, processingCount, failedCount,
  onReviewNext, onRetrySync, onRetryFailed, onClearFailed,
}: PendingDraftsBannerProps) {
  const hasReview = needsReviewCount > 0;
  const syncing = processingCount > 0;
  const hasSync = queuedCount > 0 || syncing;

  if (!hasReview && !hasSync && failedCount === 0) return null;

  return (
    <SurfaceCard variant={hasReview ? 'subtle' : 'default'} padding="sm" style={styles.banner}>
      {hasReview ? (
        <Pressable
          accessibilityRole="button"
          onPress={onReviewNext}
          style={({ pressed }) => [styles.row, styles.touch, pressed && styles.pressed]}
        >
          <AppIcon name="check" color={COLORS.forest} size={18} />
          <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.label]}>
            {needsReviewCount} bản nháp chờ xác nhận
          </Text>
          <AppIcon name="chevron-right" color={COLORS.forest} size={16} />
        </Pressable>
      ) : null}

      {hasSync ? (
        <View style={styles.row}>
          {syncing ? <ActivityIndicator size="small" color={COLORS.forest} /> : null}
          <View style={styles.label} accessibilityLiveRegion="polite">
            {syncing ? (
              <Text style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS]}>Đang đồng bộ {processingCount} mục</Text>
            ) : null}
            {queuedCount > 0 ? (
              <Text style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS]}>Đang chờ kết nối · {queuedCount} mục</Text>
            ) : null}
          </View>
          {!syncing ? (
            <PrimaryButton
              label="Đồng bộ"
              accessibilityLabel="Thử đồng bộ các mục đang chờ"
              variant="ghost"
              size="md"
              fullWidth={false}
              onPress={onRetrySync}
            />
          ) : null}
        </View>
      ) : null}

      {failedCount > 0 ? (
        <View style={styles.failed}>
          <Text accessibilityLiveRegion="polite" style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS, styles.error]}>
            Đồng bộ thất bại · {failedCount} mục
          </Text>
          {!hasReview && !hasSync ? (
            <View style={styles.actions}>
              <PrimaryButton label="Thử lại" accessibilityLabel="Thử lại các mục đồng bộ thất bại" variant="secondary" size="md" fullWidth={false} onPress={onRetryFailed} />
              <PrimaryButton label="Xóa" accessibilityLabel="Xóa các mục đồng bộ thất bại" variant="danger" size="md" fullWidth={false} onPress={onClearFailed} />
            </View>
          ) : null}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  banner: { gap: SPACE.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm },
  touch: { minHeight: TOUCH_TARGET.min },
  label: { flex: 1, minWidth: 115 },
  failed: { gap: SPACE.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  error: { color: COLORS.danger },
  pressed: { opacity: 0.78 },
});

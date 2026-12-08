import React, { useState } from 'react';
import {
  ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View,
} from 'react-native';
import type { PantryItemWithFood } from '../lib/api';
import { pantryIngredientAsset, pantryRowDetails, pantryListState } from '../lib/pantryPresentation';
import { AppIcon, FoodIllustration } from './illustrations';
import { PrimaryButton, StatusBanner, SurfaceCard } from './ui';
import { COLORS, RADII, SPACE, TABULAR_NUMS, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';

interface PantryContentProps {
  activeItems: PantryItemWithFood[];
  archivedItems: PantryItemWithFood[];
  selectedIds: Record<string, boolean>;
  busyItemId: string | null;
  preparingDraft: boolean;
  loading: boolean;
  dataReady: boolean;
  refreshing: boolean;
  loadError: string | null;
  actionError: string | null;
  statusToast: string | null;
  onRefresh: () => void;
  onRetry: () => void;
  onScan: () => void;
  onToggle: (id: string) => void;
  onArchive: (item: PantryItemWithFood) => void;
  onRestore: (item: PantryItemWithFood) => void;
  onClearSelection: () => void;
  onPrepare: (mode: 'cook' | 'meal') => void;
}

const TABS = [
  { id: 'active', label: 'Đang có' },
  { id: 'archived', label: 'Đã lưu trữ' },
] as const;

export function PantryContent({
  activeItems, archivedItems, selectedIds, busyItemId, preparingDraft,
  loading, dataReady, refreshing, loadError, actionError, statusToast,
  onRefresh, onRetry, onScan, onToggle, onArchive, onRestore, onClearSelection, onPrepare,
}: PantryContentProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('active');
  const active = tab === 'active';
  const items = active ? activeItems : archivedItems;
  const selectedCount = activeItems.filter((item) => selectedIds[item.id]).length;
  const listState = pantryListState({ loading, dataReady, loadError, count: items.length });
  const locked = busyItemId !== null || preparingDraft;

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        onRefresh={onRefresh}
        refreshing={refreshing}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <SurfaceCard variant="warm" radius="hero" padding="lg" style={styles.hero}>
              <View style={styles.heroCopy}>
                <Text accessibilityRole="header" style={TYPOGRAPHY.screenTitle}>Tủ đồ</Text>
                <Text style={TYPOGRAPHY.body}>Lưu nguyên liệu đã mua để chọn nhanh khi nấu hoặc ghi bữa.</Text>
                {dataReady ? (
                  <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.count]}>
                    {activeItems.length} nguyên liệu đang có
                  </Text>
                ) : null}
                <PrimaryButton
                  label="Quét hóa đơn"
                  onPress={onScan}
                  disabled={locked}
                  fullWidth={false}
                  size="md"
                  pill
                  leftAdornment={<AppIcon name="camera" size={18} color={COLORS.inkOnForest} />}
                  style={styles.scan}
                />
              </View>
              <FoodIllustration assetId="fallback_veg_basket" size={72} />
            </SurfaceCard>

            <View style={styles.tabs} accessibilityRole="tablist">
              {TABS.map(({ id, label }) => {
                const count = id === 'active' ? activeItems.length : archivedItems.length;
                const selected = tab === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setTab(id)}
                    style={({ pressed }) => [
                      styles.tab, selected && styles.tabSelected, pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[TYPOGRAPHY.buttonSm, TABULAR_NUMS, selected && styles.tabLabelSelected]}>
                      {label}{dataReady ? ` (${count})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {statusToast ? <StatusBanner message={statusToast} variant="success" /> : null}
            {loadError ? <StatusBanner message={loadError} variant="error" actionLabel="Tải lại" onActionPress={onRetry} /> : null}
            {actionError ? <StatusBanner message={actionError} variant="error" /> : null}
          </View>
        }
        ListEmptyComponent={
          listState === 'loading' ? (
            <SurfaceCard padding="lg" style={styles.empty}>
              <ActivityIndicator color={COLORS.forest} />
              <Text accessibilityLiveRegion="polite" style={TYPOGRAPHY.body}>Đang tải Tủ đồ…</Text>
            </SurfaceCard>
          ) : listState === 'empty' ? (
            <SurfaceCard padding="lg" style={styles.empty}>
              <Text accessibilityRole="header" style={TYPOGRAPHY.sectionTitle}>
                {active ? 'Tủ đồ chưa có nguyên liệu' : 'Chưa có nguyên liệu lưu trữ'}
              </Text>
              <Text style={[TYPOGRAPHY.body, styles.center]}>
                {active ? 'Quét tem cân hoặc hóa đơn để thêm nguyên liệu.' : 'Nguyên liệu bạn lưu trữ sẽ xuất hiện ở đây.'}
              </Text>
            </SurfaceCard>
          ) : undefined
        }
        renderItem={({ item }) => {
          const { name, purchaseWeight, purchaseSource } = pantryRowDetails(item);
          const selected = active && Boolean(selectedIds[item.id]);
          const busy = item.id === busyItemId;
          const actionLabel = active ? 'Lưu trữ' : 'Khôi phục';
          const details = (
            <>
              <FoodIllustration
                name={item.food?.name_vi}
                assetId={pantryIngredientAsset({
                  name: item.food?.name_vi, state: item.food?.state, source: item.food?.source,
                })}
                size={48}
              />
              <View style={styles.details}>
                <Text style={TYPOGRAPHY.cardTitle}>{name}</Text>
                {purchaseWeight ? <Text style={[TYPOGRAPHY.captionStrong, TABULAR_NUMS]}>{purchaseWeight}</Text> : null}
                {purchaseSource ? <Text style={[TYPOGRAPHY.caption, TABULAR_NUMS]}>{purchaseSource}</Text> : null}
              </View>
            </>
          );

          return (
            <SurfaceCard padding="sm" variant={selected ? 'subtle' : 'default'} style={selected && styles.selectedCard}>
              {active ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={[name, purchaseWeight, purchaseSource].filter(Boolean).join(', ')}
                  accessibilityState={{ checked: selected, disabled: locked }}
                  onPress={() => onToggle(item.id)}
                  disabled={locked}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  {details}
                  <View style={[styles.check, selected && styles.checkSelected]}>
                    {selected ? <AppIcon name="check" size={16} color={COLORS.inkOnForest} /> : null}
                  </View>
                </Pressable>
              ) : <View style={styles.row}>{details}</View>}
              <PrimaryButton
                label={actionLabel}
                accessibilityLabel={`${actionLabel} ${name}`}
                variant="ghost"
                size="md"
                fullWidth={false}
                loading={busy}
                disabled={locked}
                onPress={() => active ? onArchive(item) : onRestore(item)}
                style={styles.rowAction}
              />
            </SurfaceCard>
          );
        }}
      />

      {active && selectedCount > 0 ? (
        <View style={styles.selection}>
          <View style={styles.selectionHeader}>
            <Text accessibilityLiveRegion="polite" style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS, styles.details]}>
              Đã chọn {selectedCount} nguyên liệu
            </Text>
            <PrimaryButton
              label="Bỏ chọn"
              variant="ghost"
              size="md"
              fullWidth={false}
              onPress={onClearSelection}
              disabled={locked}
            />
          </View>
          <View style={styles.actions}>
            <PrimaryButton
              label="Ghi bữa ăn"
              variant="secondary"
              fullWidth={false}
              onPress={() => onPrepare('meal')}
              disabled={locked}
              style={styles.action}
            />
            <PrimaryButton
              label="Nấu Nồi"
              fullWidth={false}
              onPress={() => onPrepare('cook')}
              loading={preparingDraft}
              disabled={locked}
              style={styles.action}
            />
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xxl, gap: SPACE.sm },
  header: { gap: SPACE.md },
  hero: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  heroCopy: { flex: 1, gap: SPACE.xs },
  count: { color: COLORS.forest, marginTop: SPACE.xs },
  scan: { alignSelf: 'flex-start', marginTop: SPACE.sm },
  tabs: { flexDirection: 'row', borderRadius: RADII.pill, backgroundColor: COLORS.surfaceSubtle, padding: SPACE.xs, gap: SPACE.xs },
  tab: { flex: 1, minHeight: TOUCH_TARGET.min, justifyContent: 'center', alignItems: 'center', borderRadius: RADII.pill, padding: SPACE.xs },
  tabSelected: { backgroundColor: COLORS.forest },
  tabLabelSelected: { color: COLORS.inkOnForest, textAlign: 'center' },
  empty: { alignItems: 'center', gap: SPACE.sm },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH_TARGET.min },
  details: { flex: 1, gap: 2 },
  check: { width: 24, height: 24, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkSelected: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
  selectedCard: { backgroundColor: COLORS.sageSoft, borderColor: COLORS.sageBorder },
  rowAction: { alignSelf: 'flex-end' },
  selection: { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.sm, borderTopWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  selectionHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  actions: { flexDirection: 'row', gap: SPACE.sm },
  action: { flex: 1 },
  pressed: { opacity: 0.78 },
});

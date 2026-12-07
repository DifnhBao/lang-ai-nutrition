import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { PotCard } from '../components/PotCard';
import { PotCookedWeightEditor } from '../components/PotCookedWeightEditor';
import { PotPortionPicker } from '../components/PotPortionPicker';
import { FoodIllustration } from '../components/illustrations/FoodIllustration';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { EmptyStateCard, StatusBanner } from '../components/ui/StatusBanner';
import {
  commitMealRpc,
  fetchUserPots,
  markPotFinished,
  updatePotCookedGrams,
  type PotWithIngredients,
} from '../lib/api';
import {
  applyPotUpdate,
  buildPotMealInput,
  getPotListView,
  requestPotSheet,
  type PotLists,
  type PotPortionSelection,
  type PotSheet,
  type PotSheetKind,
  type PotTab,
} from '../lib/potPresentation';
import { COLORS, formatViDecimal, formatViNumber, SPACE, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';

// Prototype dùng cùng màn hình với một bộ thao tác hoàn chỉnh chạy trên fixture cục bộ.
export interface PotsDataSource {
  fetchUserPots: typeof fetchUserPots;
  markPotFinished: typeof markPotFinished;
  updatePotCookedGrams: typeof updatePotCookedGrams;
  commitMealRpc: (input: Parameters<typeof commitMealRpc>[0]) => Promise<{ total_kcal: number }>;
}

const LIVE_POTS: PotsDataSource = {
  fetchUserPots,
  markPotFinished,
  updatePotCookedGrams,
  commitMealRpc,
};

type LoadMode = 'pull' | 'retry' | 'silent';

interface PotsScreenProps {
  onModalChange: (open: boolean) => void;
  userId: string;
  refreshTick: number;
  initialToast?: string | null;
  onClearInitialToast?: () => void;
  onMealLoggedFromPot: () => void;
  onGoToHome: () => void;
  dataSource?: PotsDataSource;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function PotsScreen({
  onModalChange,
  userId,
  refreshTick,
  initialToast = null,
  onClearInitialToast,
  onMealLoggedFromPot,
  onGoToHome,
  dataSource = LIVE_POTS,
}: PotsScreenProps) {
  const [lists, setLists] = useState<PotLists | null>(null);
  const [tab, setTab] = useState<PotTab>('active');
  const [loadMode, setLoadMode] = useState<LoadMode | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const [sheet, setSheet] = useState<PotSheet | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const modalOpen = sheet !== null;
  const listRef = useRef<FlatList<PotWithIngredients>>(null);
  const latestLoad = useRef(0);
  const dataRevision = useRef(0);

  useEffect(() => onModalChange(modalOpen), [modalOpen, onModalChange]);
  useEffect(() => () => onModalChange(false), [onModalChange]);

  useEffect(() => {
    if (initialToast) {
      setStatusToast(initialToast);
      onClearInitialToast?.();
    }
  }, [initialToast, onClearInitialToast]);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => setStatusToast(null), 3500);
    return () => clearTimeout(timer);
  }, [statusToast]);

  const loadPots = useCallback(async (mode: LoadMode) => {
    const loadId = ++latestLoad.current;
    const revision = dataRevision.current;
    setLoadMode(mode);
    setLoadError(null);
    if (mode === 'pull') setActionError(null);
    try {
      const result = await dataSource.fetchUserPots(userId);
      // Bỏ kết quả tải cũ nếu một lần lưu đã cập nhật danh sách trong lúc tải.
      if (loadId === latestLoad.current && revision === dataRevision.current) {
        setLists(result);
      }
    } catch (err) {
      if (loadId === latestLoad.current && revision === dataRevision.current) {
        setLoadError(errorMessage(err, 'Lỗi tải danh sách Nồi.'));
      }
    } finally {
      if (loadId === latestLoad.current) setLoadMode(null);
    }
  }, [dataSource, userId]);

  useEffect(() => {
    void loadPots('silent');
    return () => {
      latestLoad.current += 1;
    };
  }, [loadPots, refreshTick]);

  function updateList(pot: PotWithIngredients) {
    dataRevision.current += 1;
    setLists((current) => current && applyPotUpdate(current, pot));
  }

  function openSheet(kind: PotSheetKind, pot: PotWithIngredients) {
    if (sheet || busyIds.has(pot.id)) return;
    setActionError(null);
    setSaveError(null);
    setSheet((current) => requestPotSheet(current, { kind, pot }));
  }

  function requestClose() {
    setSheet((current) => requestPotSheet(current, null));
  }

  function cancelSheet() {
    if (!savingRef.current) requestClose();
  }

  function dismissSheet() {
    // Giữ snapshot tới khi BottomSheetModal gỡ native Modal và backdrop.
    setSheet(null);
  }

  async function handleChangeStatus(pot: PotWithIngredients) {
    if (busyIds.has(pot.id)) return;
    const reopen = pot.status === 'finished';
    setActionError(null);
    setBusyIds((current) => new Set(current).add(pot.id));
    try {
      const updated = await dataSource.markPotFinished(pot.id, reopen ? 'active' : 'finished');
      updateList(updated);
      setStatusToast(`${reopen ? 'Đã mở lại' : 'Đã đánh dấu hết'} · ${pot.name}`);
    } catch (err) {
      setActionError(errorMessage(err, reopen ? 'Không mở lại được Nồi.' : 'Không cập nhật được Nồi.'));
    } finally {
      setBusyIds((current) => {
        const next = new Set(current);
        next.delete(pot.id);
        return next;
      });
    }
  }

  async function saveFromSheet(action: () => Promise<void>, fallback: string) {
    if (!sheet?.visible || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await action();
    } catch (err) {
      setSaveError(errorMessage(err, fallback));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function handleSaveWeight(pot: PotWithIngredients, grams: number | null) {
    void saveFromSheet(async () => {
      const updated = await dataSource.updatePotCookedGrams(pot.id, grams);
      updateList(updated);
      requestClose();
      setStatusToast(updated.total_cooked_grams
        ? `Đã lưu chín ${formatViDecimal(updated.total_cooked_grams).replace(/,0$/, '')} g`
        : 'Đã xóa gram chín');
    }, 'Lỗi cập nhật tổng gram chín.');
  }

  function handleConfirmPortion(selection: PotPortionSelection) {
    void saveFromSheet(async () => {
      const result = await dataSource.commitMealRpc(buildPotMealInput(selection));
      requestClose();
      setStatusToast(`+${formatViNumber(result.total_kcal)} kcal · ${selection.pot.name}`);
      onMealLoggedFromPot();
      void loadPots('silent');
    }, 'Lỗi ghi bữa từ Nồi.');
  }

  const refreshing = loadMode === 'pull';
  const listView = getPotListView(lists, tab, loadError, refreshing || loadMode === 'retry');
  const sheetProps = {
    saving,
    saveError,
    onClearError: () => setSaveError(null),
    onCancel: cancelSheet,
    onDismissed: dismissSheet,
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={TYPOGRAPHY.screenTitle} accessibilityRole="header">Nồi của tôi</Text>
          <Text style={TYPOGRAPHY.caption}>Chia phần từ những mẻ đã nấu.</Text>
        </View>
        <PrimaryButton
          label="+ Thêm nồi"
          accessibilityLabel="Thêm nồi"
          onPress={onGoToHome}
          fullWidth={false}
          size="sm"
          pill
          style={styles.addButton}
        />
      </View>

      <SegmentedControl
        options={[
          { value: 'active', label: 'Đang có', count: listView.activeCount },
          { value: 'finished', label: 'Đã hết' },
        ]}
        value={tab}
        onChange={(next) => {
          setTab(next);
          listRef.current?.scrollToOffset({ offset: 0, animated: false });
        }}
        style={styles.segment}
      />
      {statusToast ? (
        <StatusBanner variant="success" message={statusToast} style={styles.toast} />
      ) : null}
      {actionError ? <StatusBanner variant="error" message={actionError} style={styles.toast} /> : null}

      <FlatList
        ref={listRef}
        style={styles.list}
        data={listView.items}
        keyExtractor={(pot) => pot.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadPots('pull')}
            colors={[COLORS.forest]}
            tintColor={COLORS.forest}
          />
        )}
        ListHeaderComponent={loadError ? (
          <View style={styles.feedback}>
            <StatusBanner variant="error" title="Không tải được danh sách nồi" message={loadError} />
            <PrimaryButton
              label="Tải lại"
              onPress={() => void loadPots('retry')}
              size="sm"
              variant="secondary"
              fullWidth={false}
              style={styles.retry}
            />
          </View>
        ) : undefined}
        ListEmptyComponent={listView.state === 'loading' && !refreshing ? (
          <View style={styles.loading} accessibilityLiveRegion="polite">
            <ActivityIndicator color={COLORS.forest} />
            <Text style={TYPOGRAPHY.caption}>Đang tải danh sách nồi…</Text>
          </View>
        ) : listView.state === 'empty' ? (
          <EmptyStateCard
            illustration={<FoodIllustration isPot size={76} />}
            title={tab === 'active' ? 'Chưa có nồi đang ăn' : 'Chưa có nồi đã hết'}
            description={tab === 'active'
              ? 'Ở Hôm nay, nói hoặc nhập “kho ba chỉ với trứng” để tạo nồi.'
              : 'Nồi bạn đánh dấu đã hết sẽ xuất hiện ở đây.'}
          />
        ) : undefined}
        renderItem={({ item }) => (
          <PotCard
            pot={item}
            expanded={expandedIds.has(item.id)}
            busy={busyIds.has(item.id)}
            onToggleIngredients={() => setExpandedIds((current) => {
              const next = new Set(current);
              if (next.has(item.id)) next.delete(item.id);
              else next.add(item.id);
              return next;
            })}
            onEatFromPot={() => openSheet('portion', item)}
            onEditCookedGrams={() => openSheet('weight', item)}
            onChangeStatus={() => void handleChangeStatus(item)}
          />
        )}
      />

      <PotPortionPicker
        {...sheetProps}
        pot={sheet?.kind === 'portion' ? sheet.pot : null}
        visible={sheet?.kind === 'portion' && sheet.visible}
        onConfirm={handleConfirmPortion}
      />
      <PotCookedWeightEditor
        {...sheetProps}
        pot={sheet?.kind === 'weight' ? sheet.pot : null}
        visible={sheet?.kind === 'weight' && sheet.visible}
        onSave={(grams) => {
          if (sheet?.kind === 'weight') handleSaveWeight(sheet.pot, grams);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  heading: { flexGrow: 1, flexBasis: 176, gap: SPACE.xs },
  addButton: { minWidth: TOUCH_TARGET.min, minHeight: TOUCH_TARGET.min },
  segment: { marginHorizontal: SPACE.lg, marginBottom: SPACE.sm, minHeight: TOUCH_TARGET.min + 2 * SPACE.xs },
  toast: { marginHorizontal: SPACE.lg, marginBottom: SPACE.sm },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.xs, paddingBottom: SPACE.xxl, gap: SPACE.sm },
  feedback: { gap: SPACE.sm },
  retry: { minWidth: TOUCH_TARGET.min, minHeight: TOUCH_TARGET.min, alignSelf: 'flex-start' },
  loading: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.xxxl },
});

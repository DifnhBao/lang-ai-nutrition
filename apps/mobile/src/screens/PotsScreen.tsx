import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  commitMealRpc,
  fetchUserPots,
  markPotFinished,
  updatePotCookedGrams,
  type PotWithIngredients,
} from '../lib/api';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, RADII } from '../theme/tokens';
import { PotCard } from '../components/PotCard';
import { ExpandChevron } from '../components/ExpandChevron';
import {
  PotPortionPicker,
  type PotPortionSelection,
} from '../components/PotPortionPicker';

interface PotsScreenProps {
  onModalChange: (open: boolean) => void;
  userId: string;
  refreshTick: number;
  initialToast?: string | null;
  onClearInitialToast?: () => void;
  onMealLoggedFromPot: () => void;
  onGoToHome: () => void;
}

export function PotsScreen({
  onModalChange,
  userId,
  refreshTick,
  initialToast = null,
  onClearInitialToast,
  onMealLoggedFromPot,
  onGoToHome,
}: PotsScreenProps) {
  const [activePots, setActivePots] = useState<PotWithIngredients[]>([]);
  const [finishedPots, setFinishedPots] = useState<PotWithIngredients[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showFinished, setShowFinished] = useState(false);

  const [selectedPot, setSelectedPot] = useState<PotWithIngredients | null>(null);
  const [savingMeal, setSavingMeal] = useState(false);
  const [busyPotId, setBusyPotId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const modalOpen = selectedPot !== null;
  useEffect(() => {
    onModalChange(modalOpen);
    return () => onModalChange(false);
  }, [modalOpen, onModalChange]);


  useEffect(() => {
    if (initialToast) {
      setStatusToast(initialToast);
      onClearInitialToast?.();
    }
  }, [initialToast, onClearInitialToast]);

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 3500);
    return () => clearTimeout(t);
  }, [statusToast]);

  const hasLoadedOnceRef = React.useRef(false);

  const loadPots = useCallback(
    async (mode: 'initial' | 'pull' | 'silent' = 'initial') => {
      if (mode === 'pull') {
        setRefreshing(true);
      } else if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const res = await fetchUserPots(userId);
        setActivePots(res.active);
        setFinishedPots(res.finished);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải danh sách Nồi.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void loadPots(hasLoadedOnceRef.current ? 'silent' : 'initial');
  }, [loadPots, refreshTick]);

  const handleUpdateCookedGrams = async (
    pot: PotWithIngredients,
    grams: number | null,
  ) => {
    setErrorMsg(null);
    const updated = await updatePotCookedGrams(pot.id, grams);
    setActivePots((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setStatusToast(
      updated.total_cooked_grams
        ? `Đã lưu chín ${Math.round(updated.total_cooked_grams)}g`
        : 'Đã xóa gram chín',
    );
  };

  const handleMarkFinished = async (pot: PotWithIngredients) => {
    setErrorMsg(null);
    setBusyPotId(pot.id);
    try {
      const updated = await markPotFinished(pot.id, 'finished');
      setActivePots((prev) => prev.filter((p) => p.id !== updated.id));
      setFinishedPots((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
      setStatusToast(`Đã đánh dấu hết · ${pot.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không cập nhật được Nồi.');
    } finally {
      setBusyPotId(null);
    }
  };

  const handleReopenPot = async (pot: PotWithIngredients) => {
    setErrorMsg(null);
    setBusyPotId(pot.id);
    try {
      const updated = await markPotFinished(pot.id, 'active');
      setFinishedPots((prev) => prev.filter((p) => p.id !== updated.id));
      setActivePots((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
      setStatusToast(`Đã mở lại · ${pot.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không mở lại được Nồi.');
    } finally {
      setBusyPotId(null);
    }
  };

  const handleConfirmEatFromPot = async (selection: PotPortionSelection) => {
    setSavingMeal(true);
    setErrorMsg(null);
    try {
      const res = await commitMealRpc({
        inputKind: 'pot',
        transcript: `${selection.pot.name} (${selection.label})`,
        wasEdited: false,
        items: [
          {
            food_id: null,
            pot_id: selection.pot.id,
            display_name: selection.pot.name,
            raw_name: selection.pot.name,
            state: 'cooked',
            grams: selection.cookedGrams,
            portion_fraction: selection.portionFraction,
            kcal: selection.nutrition.kcal,
            protein_g: selection.nutrition.protein_g,
            carb_g: selection.nutrition.carb_g,
            fat_g: selection.nutrition.fat_g,
            source: 'user',
            confidence: 1,
            flags: [],
          },
        ],
      });
      setSelectedPot(null);
      setStatusToast(`+${Math.round(res.total_kcal)} kcal · ${selection.pot.name}`);
      onMealLoggedFromPot();
      await loadPots('silent');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi ghi bữa từ Nồi.');
    } finally {
      setSavingMeal(false);
    }
  };

  return (
    <View style={[styles.screen, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Nồi đang ăn</Text>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{activePots.length}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadPots('pull')}
            colors={[COLORS.brand]}
          />
        }
      >
        {statusToast ? (
          <View style={styles.toastBox}>
            <Text style={styles.toastText}>{statusToast}</Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {loading && activePots.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={COLORS.brand} />
          </View>
        ) : activePots.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Chưa có Nồi nào</Text>
            <Text style={styles.emptyHint}>
              Nói “kho 1 cân ba chỉ với 6 quả trứng” ở tab Hôm nay để tạo Nồi.
            </Text>
            <Pressable style={styles.emptyBtn} onPress={onGoToHome}>
              <Text style={styles.emptyBtnText}>Về Hôm nay</Text>
            </Pressable>
          </View>
        ) : (
          activePots.map((pot) => (
            <PotCard
              key={pot.id}
              pot={pot}
              busy={busyPotId === pot.id}
              onEatFromPot={(p) => setSelectedPot(p)}
              onUpdateCookedGrams={handleUpdateCookedGrams}
              onMarkFinished={(p) => void handleMarkFinished(p)}
            />
          ))
        )}

        {/* Mục thu gọn Nồi đã ăn hết */}
        {finishedPots.length > 0 ? (
          <View style={styles.finishedSection}>
            <Pressable
              style={styles.finishedToggle}
              onPress={() => setShowFinished((prev) => !prev)}
            >
              <Text style={styles.finishedToggleText}>
                Đã ăn hết ({finishedPots.length})
              </Text>
              <ExpandChevron expanded={showFinished} />
            </Pressable>

            {showFinished
              ? finishedPots.map((pot) => (
                  <PotCard
                    key={pot.id}
                    pot={pot}
                    busy={busyPotId === pot.id}
                    onReopenPot={(p) => void handleReopenPot(p)}
                  />
                ))
              : null}
          </View>
        ) : null}
      </ScrollView>

      <PotPortionPicker
        visible={selectedPot !== null}
        pot={selectedPot}
        saving={savingMeal}
        onCancel={() => {
          if (!savingMeal) setSelectedPot(null);
        }}
        onConfirm={(sel) => void handleConfirmEatFromPot(sel)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.ink,
  },
  countPill: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  countPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
    gap: 12,
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  toastBox: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.brandDark,
    textAlign: 'center',
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  emptyHint: {
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 4,
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  finishedSection: {
    marginTop: 6,
    gap: 10,
  },
  finishedToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  finishedToggleText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Profile } from '../shared/schemas/domain';
import type { ParseResponse } from '../shared/schemas/parse';
import type {
  CommitCustomFoodInput,
  CommitMealItemInput,
} from '../shared/schemas/rpc';
import {
  archivePantryItem,
  commitCustomFoodRpc,
  commitMealRpc,
  commitPantryRpc,
  commitPotRpc,
  DEFAULT_TZ,
  fetchDefaultOilFood,
  fetchPantryItems,
  parseImageLabel,
  parseImageReceipt,
  type PantryItemWithFood,
} from '../lib/api';
import { deleteTempImageFile } from '../lib/media';
import {
  buildCookDraftFromReceiptItems,
  buildDraftFromPantryItems,
  formatPantryDate,
  getPantryStoreShortLabel,
  type EditableReceiptItem,
} from '../lib/pantryDraft';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';
import {
  ConfirmationCard,
  type SavePotSubmitPayload,
} from '../components/ConfirmationCard';
import { ExpandChevron } from '../components/ExpandChevron';
import { LabelConfirmCard } from '../components/LabelConfirmCard';
import {
  ReceiptConfirmCard,
  type SaveReceiptToPantryPayload,
} from '../components/ReceiptConfirmCard';
import {
  CameraCaptureModal,
  type CameraCaptureResult,
} from './CameraCaptureModal';

interface PantryScreenProps {
  onModalChange: (open: boolean) => void;
  userId: string;
  profile: Profile | null;
  refreshTick: number;
  initialToast?: string | null;
  onClearInitialToast?: () => void;
  onPotCreated: (info: { potName: string; defaultOilUpdated: boolean }) => void;
  onMealLoggedFromPantry: () => void;
  onCustomFoodSaved?: () => void;
}

export function PantryScreen({
  onModalChange,
  userId,
  profile,
  refreshTick,
  initialToast = null,
  onClearInitialToast,
  onPotCreated,
  onMealLoggedFromPantry,
  onCustomFoodSaved,
}: PantryScreenProps) {
  const [activeItems, setActiveItems] = useState<PantryItemWithFood[]>([]);
  const [archivedItems, setArchivedItems] = useState<PantryItemWithFood[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [preparingDraft, setPreparingDraft] = useState(false);

  // Luồng chụp ảnh nhanh từ màn hình Tủ đồ (mặc định Tem / Hóa đơn)
  const [cameraVisible, setCameraVisible] = useState(false);
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [pendingReceiptParse, setPendingReceiptParse] = useState<ParseResponse | null>(
    null,
  );
  const [savingReceipt, setSavingReceipt] = useState(false);

  // Hỗ trợ nếu người dùng chuyển sang tab Nhãn dinh dưỡng ngay trong modal chụp
  const [parsingLabel, setParsingLabel] = useState(false);
  const [pendingLabelParse, setPendingLabelParse] = useState<ParseResponse | null>(null);
  const [imageSaveError, setImageSaveError] = useState<string | null>(null);
  const [savingLabel, setSavingLabel] = useState(false);

  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const pendingImageUriRef = useRef<string | null>(null);
  const activeScanRunIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  // Thẻ xác nhận khi Nấu Nồi hoặc Ghi bữa ăn từ Tủ đồ / Hóa đơn
  const [pendingConfirmParse, setPendingConfirmParse] = useState<ParseResponse | null>(
    null,
  );
  const [confirmSaveError, setConfirmSaveError] = useState<string | null>(null);
  const [confirmMounted, setConfirmMounted] = useState(false);
  const [savingConfirm, setSavingConfirm] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const modalOpen = cameraVisible || preparingDraft || parsingLabel || parsingReceipt || pendingLabelParse !== null ||
    pendingReceiptParse !== null || pendingConfirmParse !== null || confirmMounted;
  useEffect(() => {
    onModalChange(modalOpen);
    return () => onModalChange(false);
  }, [modalOpen, onModalChange]);


  const cleanupPendingImage = useCallback(() => {
    if (pendingImageUriRef.current) {
      deleteTempImageFile(pendingImageUriRef.current);
      pendingImageUriRef.current = null;
    }
    setPendingImageUri(null);
  }, []);

  useEffect(() => {
    return () => {
      activeScanRunIdRef.current++;
      cleanupPendingImage();
    };
  }, [cleanupPendingImage]);

  const onClearInitialToastRef = useRef(onClearInitialToast);
  onClearInitialToastRef.current = onClearInitialToast;

  useEffect(() => {
    if (initialToast) {
      setStatusToast(initialToast);
      onClearInitialToastRef.current?.();
    }
  }, [initialToast]);

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 3500);
    return () => clearTimeout(t);
  }, [statusToast]);

  const loadPantry = useCallback(
    async (mode: 'initial' | 'pull' | 'silent' = 'initial') => {
      if (mode === 'pull') {
        setRefreshing(true);
      } else if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const res = await fetchPantryItems(userId);
        setActiveItems(res.active);
        setArchivedItems(res.archived);
        // Giữ lại các lựa chọn còn tồn tại trong danh sách active (không tạo object mới nếu không đổi)
        setSelectedIds((prev) => {
          const prevKeys = Object.keys(prev);
          if (prevKeys.length === 0) return prev;
          const validIds = new Set(res.active.map((it) => it.id));
          let changed = false;
          const next: Record<string, boolean> = {};
          for (const id of prevKeys) {
            if (prev[id] && validIds.has(id)) {
              next[id] = true;
            } else {
              changed = true;
            }
          }
          return changed ? next : prev;
        });
        hasLoadedOnceRef.current = true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải Tủ đồ.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void loadPantry(hasLoadedOnceRef.current ? 'silent' : 'initial');
  }, [loadPantry, refreshTick]);

  const selectedItems = useMemo(
    () => activeItems.filter((it) => selectedIds[it.id]),
    [activeItems, selectedIds],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev[id]) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: true };
    });
  };

  const clearSelection = () => {
    setSelectedIds({});
  };

  const handleArchiveItem = async (item: PantryItemWithFood) => {
    setErrorMsg(null);
    setBusyItemId(item.id);
    try {
      const updated = await archivePantryItem(item.id, true);
      setActiveItems((prev) => prev.filter((it) => it.id !== updated.id));
      setArchivedItems((prev) => [
        updated,
        ...prev.filter((it) => it.id !== updated.id),
      ]);
      setSelectedIds((prev) => {
        if (!prev[item.id]) return prev;
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      setStatusToast(`Đã lưu trữ · ${item.food?.name_vi ?? item.raw_label ?? 'Nguyên liệu'}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không cập nhật được mục này.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRestoreItem = async (item: PantryItemWithFood) => {
    setErrorMsg(null);
    setBusyItemId(item.id);
    try {
      const updated = await archivePantryItem(item.id, false);
      setArchivedItems((prev) => prev.filter((it) => it.id !== updated.id));
      setActiveItems((prev) => [
        updated,
        ...prev.filter((it) => it.id !== updated.id),
      ]);
      setStatusToast(`Đã khôi phục · ${item.food?.name_vi ?? item.raw_label ?? 'Nguyên liệu'}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không khôi phục được mục này.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleOpenDraftFromSelection = async (mode: 'cook' | 'meal') => {
    const validItems = selectedItems.filter((it) => it.food !== null);
    if (validItems.length === 0) {
      setErrorMsg('Chưa có nguyên liệu hợp lệ để tạo bản nháp.');
      return;
    }

    setErrorMsg(null);
    setPreparingDraft(true);
    try {
      const oilFood = mode === 'cook' ? await fetchDefaultOilFood().catch(() => null) : null;
      const draft = buildDraftFromPantryItems({
        mode,
        pantryItems: validItems,
        defaultOilG: profile?.default_oil_g ?? 10,
        oilFood,
      });
      setConfirmSaveError(null);
      setConfirmMounted(true);
      setPendingConfirmParse(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tạo được bản nháp.');
    } finally {
      setPreparingDraft(false);
    }
  };

  const handleImageCaptured = async (capture: CameraCaptureResult) => {
    setCameraVisible(false);
    setImageSaveError(null);
    cleanupPendingImage();
    pendingImageUriRef.current = capture.uri;
    setPendingImageUri(capture.uri);

    const runId = ++activeScanRunIdRef.current;
    setErrorMsg(null);

    if (capture.hint === 'label') {
      setPendingLabelParse(null);
      setParsingLabel(true);
      try {
        const result = await parseImageLabel(
          capture.base64,
          capture.mime,
          profile?.tz ?? DEFAULT_TZ,
        );
        if (activeScanRunIdRef.current !== runId) {
          return;
        }
        if (!result.label) {
          cleanupPendingImage();
          setErrorMsg('Không đọc được bảng dinh dưỡng trong ảnh. Hãy chụp gần và rõ hơn.');
          return;
        }
        setPendingLabelParse(result);
      } catch (err) {
        if (activeScanRunIdRef.current === runId) {
          cleanupPendingImage();
          setErrorMsg(
            err instanceof Error ? err.message : 'Không đọc được nhãn dinh dưỡng.',
          );
        }
      } finally {
        if (activeScanRunIdRef.current === runId) {
          setParsingLabel(false);
        }
      }
      return;
    }

    // Chế độ mặc định: Tem / Hóa đơn (hint = 'receipt')
    setPendingReceiptParse(null);
    setParsingReceipt(true);
    try {
      const result = await parseImageReceipt(
        capture.base64,
        capture.mime,
        profile?.tz ?? DEFAULT_TZ,
      );
      if (activeScanRunIdRef.current !== runId) {
        return;
      }
      setPendingReceiptParse(result);
    } catch (err) {
      if (activeScanRunIdRef.current === runId) {
        cleanupPendingImage();
        setErrorMsg(
          err instanceof Error ? err.message : 'Không đọc được hóa đơn. Vui lòng thử lại.',
        );
      }
    } finally {
      if (activeScanRunIdRef.current === runId) {
        setParsingReceipt(false);
      }
    }
  };

  const handleCancelReceipt = () => {
    if (savingReceipt) return;
    activeScanRunIdRef.current += 1;
    setParsingReceipt(false);
    setPendingReceiptParse(null);
    cleanupPendingImage();
  };

  const handleSaveReceiptToPantry = async (payload: SaveReceiptToPantryPayload) => {
    setImageSaveError(null);
    setSavingReceipt(true);
    setErrorMsg(null);
    try {
      const res = await commitPantryRpc({
        store: payload.store,
        items: payload.items,
      });
      setPendingReceiptParse(null);
      cleanupPendingImage();
      const aliasNote =
        res.aliases_learned > 0 ? ` · Đã nhớ ${res.aliases_learned} viết tắt` : '';
      setStatusToast(`Đã thêm ${res.inserted_count} món vào Tủ đồ${aliasNote}`);
      await loadPantry('silent');
    } catch (err) {
      setImageSaveError(err instanceof Error ? err.message : 'Lỗi lưu vào Tủ đồ.');
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleCookNowFromReceipt = async (rows: EditableReceiptItem[]) => {
    setImageSaveError(null);
    setSavingReceipt(true);
    setErrorMsg(null);
    try {
      const oilFood = await fetchDefaultOilFood().catch(() => null);
      const draft = buildCookDraftFromReceiptItems({
        rows,
        defaultOilG: profile?.default_oil_g ?? 10,
        oilFood,
      });
      setPendingReceiptParse(null);
      cleanupPendingImage();
      setConfirmSaveError(null);
      setConfirmMounted(true);
      setPendingConfirmParse(draft);
    } catch (err) {
      setImageSaveError(err instanceof Error ? err.message : 'Không mở được thẻ tạo Nồi.');
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleCancelLabel = () => {
    if (savingLabel) return;
    activeScanRunIdRef.current += 1;
    setParsingLabel(false);
    setPendingLabelParse(null);
    cleanupPendingImage();
  };

  const handleSaveLabel = async (food: CommitCustomFoodInput) => {
    setImageSaveError(null);
    setSavingLabel(true);
    setErrorMsg(null);
    try {
      await commitCustomFoodRpc({ food, clientId: pendingLabelParse?.request_id });
      setPendingLabelParse(null);
      cleanupPendingImage();
      setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
      onCustomFoodSaved?.();
    } catch (err) {
      setImageSaveError(err instanceof Error ? err.message : 'Lỗi lưu món riêng.');
    } finally {
      setSavingLabel(false);
    }
  };

  const handleSaveConfirmedPot = async (payload: SavePotSubmitPayload) => {
    if (!pendingConfirmParse) return;
    setConfirmSaveError(null);
    setSavingConfirm(true);
    setErrorMsg(null);
    try {
      const res = await commitPotRpc({
        clientId: pendingConfirmParse.request_id,
        name: payload.name,
        cookingMethod: payload.cookingMethod,
        plannedServings: payload.plannedServings,
        ingredients: payload.ingredients,
      });
      setPendingConfirmParse(null);
      clearSelection();
      onPotCreated({
        potName: payload.name,
        defaultOilUpdated: Boolean(res.default_oil_updated),
      });
    } catch (err) {
      setConfirmSaveError(err instanceof Error ? err.message : 'Lỗi lưu Nồi mới.');
    } finally {
      setSavingConfirm(false);
    }
  };

  const handleSaveConfirmedMeal = async (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => {
    if (!pendingConfirmParse) return;
    setConfirmSaveError(null);
    setSavingConfirm(true);
    setErrorMsg(null);
    try {
      const res = await commitMealRpc({
        clientId: pendingConfirmParse.request_id,
        inputKind: 'quick_repeat',
        transcript:
          payload.transcript ??
          payload.items.map((it) => it.display_name).join(', '),
        wasEdited: payload.wasEdited,
        items: payload.items,
      });
      setPendingConfirmParse(null);
      clearSelection();
      setStatusToast(`Đã ghi bữa · +${Math.round(res.total_kcal)} kcal`);
      onMealLoggedFromPantry();
    } catch (err) {
      setConfirmSaveError(err instanceof Error ? err.message : 'Lỗi ghi bữa ăn.');
    } finally {
      setSavingConfirm(false);
    }
  };

  const selectedCount = selectedItems.length;

  return (
    <View
      style={[styles.screen, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}
    >
      {/* Header gọn + nút chụp nhanh hóa đơn / tem cân */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Tủ đồ</Text>
          <View style={styles.countPill}>
            <Text style={[styles.countPillText, TABULAR_NUMS]}>
              {activeItems.length}
            </Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.scanBtn,
            pressed && styles.pressed,
          ]}
          onPress={() => setCameraVisible(true)}
          accessibilityLabel="Chụp hóa đơn hoặc tem cân"
        >
          <View style={styles.miniCamBody}>
            <View style={styles.miniCamLens} />
          </View>
          <Text style={styles.scanBtnText}>Hóa đơn</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          selectedCount > 0 && styles.contentWithSelectionBar,
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadPantry('pull')}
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

        {loading && activeItems.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={COLORS.brand} />
          </View>
        ) : activeItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Tủ đồ đang trống</Text>
            <Text style={styles.emptyHint}>
              Chụp tem cân hoặc hóa đơn Bách Hóa Xanh, Maxidi để lưu nguyên liệu lẻ.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressed]}
              onPress={() => setCameraVisible(true)}
            >
              <Text style={styles.emptyBtnText}>Chụp hóa đơn ngay</Text>
            </Pressable>
          </View>
        ) : (
          activeItems.map((item) => {
            const selected = Boolean(selectedIds[item.id]);
            const isBusy = busyItemId === item.id;
            const foodName = item.food?.name_vi ?? item.raw_label ?? 'Nguyên liệu';
            const gramsText =
              item.purchased_grams && item.purchased_grams > 0
                ? `${Math.round(item.purchased_grams)}g`
                : null;
            const storeLabel = item.store ? getPantryStoreShortLabel(item.store) : null;
            const dateLabel = formatPantryDate(item.purchased_at);

            return (
              <Pressable
                key={item.id}
                style={[styles.itemCard, selected && styles.itemCardSelected]}
                onPress={() => toggleSelect(item.id)}
              >
                <View style={[styles.checkCircle, selected && styles.checkCircleActive]}>
                  {selected ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>

                <View style={styles.itemBody}>
                  <Text style={[styles.itemLine1, TABULAR_NUMS]} numberOfLines={1}>
                    {foodName}
                    {gramsText ? ` · ${gramsText}` : ''}
                  </Text>
                  <View style={styles.itemLine2}>
                    {storeLabel ? (
                      <View style={styles.storePill}>
                        <Text style={styles.storePillText}>{storeLabel}</Text>
                      </View>
                    ) : null}
                    <Text style={[styles.dateMeta, TABULAR_NUMS]} numberOfLines={1}>
                      {dateLabel}
                    </Text>
                  </View>
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.archiveBtn,
                    pressed && styles.pressed,
                  ]}
                  disabled={isBusy}
                  hitSlop={6}
                  onPress={(e) => {
                    e.stopPropagation();
                    void handleArchiveItem(item);
                  }}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={COLORS.inkMuted} />
                  ) : (
                    <Text style={styles.archiveBtnText}>Đã hết</Text>
                  )}
                </Pressable>
              </Pressable>
            );
          })
        )}

        {/* Mục thu gọn danh sách đã lưu trữ (cho khôi phục nếu bấm nhầm) */}
        {archivedItems.length > 0 ? (
          <View style={styles.archivedSection}>
            <Pressable
              style={styles.archivedToggle}
              onPress={() => setShowArchived((prev) => !prev)}
            >
              <Text style={styles.archivedToggleText}>
                Đã lưu trữ ({archivedItems.length})
              </Text>
              <ExpandChevron expanded={showArchived} />
            </Pressable>

            {showArchived
              ? archivedItems.map((item) => {
                  const isBusy = busyItemId === item.id;
                  const foodName =
                    item.food?.name_vi ?? item.raw_label ?? 'Nguyên liệu';
                  const gramsText =
                    item.purchased_grams && item.purchased_grams > 0
                      ? `${Math.round(item.purchased_grams)}g`
                      : null;
                  const storeLabel = item.store
                    ? getPantryStoreShortLabel(item.store)
                    : null;
                  const dateLabel = formatPantryDate(item.purchased_at);

                  return (
                    <View key={item.id} style={styles.archivedCard}>
                      <View style={styles.itemBody}>
                        <Text
                          style={[styles.archivedLine1, TABULAR_NUMS]}
                          numberOfLines={1}
                        >
                          {foodName}
                          {gramsText ? ` · ${gramsText}` : ''}
                        </Text>
                        <Text style={[styles.dateMeta, TABULAR_NUMS]} numberOfLines={1}>
                          {[storeLabel, dateLabel].filter(Boolean).join(' · ')}
                        </Text>
                      </View>

                      <Pressable
                        style={({ pressed }) => [
                          styles.restoreBtn,
                          pressed && styles.pressed,
                        ]}
                        disabled={isBusy}
                        onPress={() => void handleRestoreItem(item)}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color={COLORS.brandDark} />
                        ) : (
                          <Text style={styles.restoreBtnText}>Khôi phục</Text>
                        )}
                      </Pressable>
                    </View>
                  );
                })
              : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Thanh hành động nổi ở vùng ngón cái khi chọn nhiều nguyên liệu */}
      {selectedCount > 0 ? (
        <View style={styles.floatingBar}>
          <View style={styles.floatingTopRow}>
            <Text style={[styles.floatingCount, TABULAR_NUMS]}>
              Đã chọn {selectedCount} món
            </Text>
            <Pressable hitSlop={8} onPress={clearSelection}>
              <Text style={styles.clearSelectText}>Bỏ chọn</Text>
            </Pressable>
          </View>

          <View style={styles.floatingActions}>
            <Pressable
              style={({ pressed }) => [
                styles.mealActionBtn,
                preparingDraft && styles.btnDisabled,
                pressed && !preparingDraft && styles.pressed,
              ]}
              disabled={preparingDraft}
              onPress={() => void handleOpenDraftFromSelection('meal')}
            >
              <Text style={[styles.mealActionText, TABULAR_NUMS]}>
                Ghi bữa ăn ({selectedCount})
              </Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.cookActionBtn,
                preparingDraft && styles.btnDisabled,
                pressed && !preparingDraft && styles.pressed,
              ]}
              disabled={preparingDraft}
              onPress={() => void handleOpenDraftFromSelection('cook')}
            >
              {preparingDraft ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={[styles.cookActionText, TABULAR_NUMS]}>
                  Nấu Nồi ({selectedCount})
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Modal chụp ảnh (mặc định mở chế độ Tem / Hóa đơn) */}
      <CameraCaptureModal
        visible={cameraVisible}
        initialMode="receipt"
        onClose={() => setCameraVisible(false)}
        onCaptured={(cap) => void handleImageCaptured(cap)}
      />

      {/* Thẻ xác nhận hóa đơn -> Tủ đồ hoặc Nấu Nồi luôn */}
      <ReceiptConfirmCard
        visible={parsingReceipt || pendingReceiptParse !== null}
        loading={parsingReceipt}
        parseResult={pendingReceiptParse}
        imageUri={pendingImageUri}
        saving={savingReceipt}
        saveError={imageSaveError}
        onCancel={handleCancelReceipt}
        onSaveToPantry={(payload) => void handleSaveReceiptToPantry(payload)}
        onCookNow={(rows) => void handleCookNowFromReceipt(rows)}
      />

      {/* Thẻ xác nhận nhãn (nếu người dùng chuyển tab sang Nhãn trong camera) */}
      <LabelConfirmCard
        visible={parsingLabel || pendingLabelParse !== null}
        loading={parsingLabel}
        parseResult={pendingLabelParse}
        imageUri={pendingImageUri}
        saving={savingLabel}
        saveError={imageSaveError}
        onCancel={handleCancelLabel}
        onSave={(food) => void handleSaveLabel(food)}
      />

      {/* Thẻ xác nhận tạo Nồi hoặc ghi bữa ăn từ các món đã chọn */}
      <ConfirmationCard
        visible={pendingConfirmParse !== null}
        onDismissed={() => setConfirmMounted(false)}
        loading={false}
        inputKind="text"
        parseResult={pendingConfirmParse}
        saving={savingConfirm}
        saveError={confirmSaveError}
        onClearSaveError={() => setConfirmSaveError(null)}
        onCancel={() => {
          if (!savingConfirm) setPendingConfirmParse(null);
        }}
        onSave={(payload) => void handleSaveConfirmedMeal(payload)}
        onSavePot={(payload) => void handleSaveConfirmedPot(payload)}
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
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 13,
    minHeight: 40,
  },
  miniCamBody: {
    width: 17,
    height: 13,
    borderRadius: 3.5,
    borderWidth: 1.7,
    borderColor: COLORS.brandDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCamLens: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: COLORS.brandDark,
  },
  scanBtnText: {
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
    gap: 10,
  },
  contentWithSelectionBar: {
    paddingBottom: 118,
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
    backgroundColor: COLORS.brand,
    borderRadius: RADII.control,
    paddingHorizontal: 16,
    paddingVertical: 11,
    minHeight: 44,
    justifyContent: 'center',
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 62,
  },
  itemCardSelected: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brandSoft,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brand,
  },
  checkMark: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  itemBody: {
    flex: 1,
    gap: 4,
  },
  itemLine1: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemLine2: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  storePill: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  storePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  dateMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  archiveBtn: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archiveBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  archivedSection: {
    marginTop: 6,
    gap: 8,
  },
  archivedToggle: {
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
  archivedToggleText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  archivedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  archivedLine1: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  restoreBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  floatingBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  floatingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  floatingCount: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink,
  },
  clearSelectText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  floatingActions: {
    flexDirection: 'row',
    gap: 8,
  },
  mealActionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  mealActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  cookActionBtn: {
    flex: 1.15,
    minHeight: 46,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  cookActionText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.82,
  },
});

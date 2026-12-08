import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
  type EditableReceiptItem,
} from '../lib/pantryDraft';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS } from '../theme/tokens';
import {
  ConfirmationCard,
  type SavePotSubmitPayload,
} from '../components/ConfirmationCard';
import { PantryContent } from '../components/PantryContent';
import { LabelConfirmCard } from '../components/LabelConfirmCard';
import {
  ReceiptConfirmCard,
  type ReceiptAction,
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadRunId = useRef(0);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [preparingDraft, setPreparingDraft] = useState(false);

  // Luồng chụp ảnh nhanh từ màn hình Tủ đồ (mặc định Tem / Hóa đơn)
  const [cameraVisible, setCameraVisible] = useState(false);
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [pendingReceiptParse, setPendingReceiptParse] = useState<ParseResponse | null>(
    null,
  );
  const [savingReceipt, setSavingReceipt] = useState<ReceiptAction | null>(null);
  const imageSubmitRef = useRef(false);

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
  const confirmSubmitRef = useRef(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const modalOpen = cameraVisible || preparingDraft || parsingLabel || parsingReceipt || pendingLabelParse !== null ||
    pendingReceiptParse !== null || pendingConfirmParse !== null || confirmMounted;
  useEffect(() => {
    onModalChange(modalOpen);
  }, [modalOpen, onModalChange]);
  useEffect(() => () => onModalChange(false), [onModalChange]);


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
      loadRunId.current++;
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
      const runId = ++loadRunId.current;
      if (mode === 'pull') {
        setRefreshing(true);
      } else if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const res = await fetchPantryItems(userId);
        if (loadRunId.current !== runId) return;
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
        if (loadRunId.current === runId) {
          setLoadError(err instanceof Error ? err.message : 'Lỗi tải Tủ đồ.');
        }
      } finally {
        if (loadRunId.current === runId) {
          setLoading(false);
          setRefreshing(false);
        }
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
    if (imageSubmitRef.current) return;
    activeScanRunIdRef.current += 1;
    setParsingReceipt(false);
    setPendingReceiptParse(null);
    cleanupPendingImage();
  };

  const handleSaveReceiptToPantry = async (payload: SaveReceiptToPantryPayload) => {
    if (imageSubmitRef.current || !pendingReceiptParse) return;
    imageSubmitRef.current = true;
    setImageSaveError(null);
    setSavingReceipt('pantry');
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
      imageSubmitRef.current = false;
      setSavingReceipt(null);
    }
  };

  const handleCookNowFromReceipt = async (rows: EditableReceiptItem[]) => {
    if (imageSubmitRef.current || !pendingReceiptParse) return;
    imageSubmitRef.current = true;
    setImageSaveError(null);
    setSavingReceipt('cook');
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
      imageSubmitRef.current = false;
      setSavingReceipt(null);
    }
  };

  const handleCancelLabel = () => {
    if (imageSubmitRef.current) return;
    activeScanRunIdRef.current += 1;
    setParsingLabel(false);
    setPendingLabelParse(null);
    cleanupPendingImage();
  };

  const handleSaveLabel = async (food: CommitCustomFoodInput) => {
    if (imageSubmitRef.current || !pendingLabelParse) return;
    imageSubmitRef.current = true;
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
      imageSubmitRef.current = false;
      setSavingLabel(false);
    }
  };

  const handleSaveConfirmedPot = async (payload: SavePotSubmitPayload) => {
    if (!pendingConfirmParse || confirmSubmitRef.current) return;
    confirmSubmitRef.current = true;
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
      confirmSubmitRef.current = false;
      setSavingConfirm(false);
    }
  };

  const handleSaveConfirmedMeal = async (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => {
    if (!pendingConfirmParse || confirmSubmitRef.current) return;
    confirmSubmitRef.current = true;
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
      confirmSubmitRef.current = false;
      setSavingConfirm(false);
    }
  };

  return (
    <View style={[styles.screen, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      <PantryContent
        activeItems={activeItems}
        archivedItems={archivedItems}
        selectedIds={selectedIds}
        busyItemId={busyItemId}
        preparingDraft={preparingDraft}
        loading={loading}
        dataReady={hasLoadedOnceRef.current}
        refreshing={refreshing}
        loadError={loadError}
        actionError={errorMsg}
        statusToast={statusToast}
        onRefresh={() => void loadPantry('pull')}
        onRetry={() => void loadPantry('initial')}
        onScan={() => setCameraVisible(true)}
        onToggle={toggleSelect}
        onArchive={(item) => void handleArchiveItem(item)}
        onRestore={(item) => void handleRestoreItem(item)}
        onClearSelection={clearSelection}
        onPrepare={(mode) => void handleOpenDraftFromSelection(mode)}
      />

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
          if (!confirmSubmitRef.current) setPendingConfirmParse(null);
        }}
        onSave={(payload) => void handleSaveConfirmedMeal(payload)}
        onSavePot={(payload) => void handleSaveConfirmedPot(payload)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
});

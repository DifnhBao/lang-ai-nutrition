import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  buildCommitMealPayload,
  commitCustomFoodRpc,
  commitMealRpc,
  commitPantryRpc,
  commitPotRpc,
  createClientUuid,
  DEFAULT_TZ,
  fetchActivePots,
  fetchDefaultOilFood,
  fetchTodayMeals,
  getVietnamDateKey,
  isNetworkFailureError,
  parseAudioMeal,
  parseImageLabel,
  parseImageReceipt,
  parseTextMeal,
  readCachedQuickRepeat,
  refreshQuickRepeatItems,
  submitCommitMealPayload,
  type PotWithIngredients,
  type QuickRepeatItem,
  type TodaySummaryData,
} from '../lib/api';
import { deleteTempAudioFile, readAudioAsBase64 } from '../lib/audio';
import { submitEvalSample } from '../lib/evalUpload';
import { deleteTempImageFile } from '../lib/media';
import {
  clearFailedOutboxJobs,
  enqueueCommitMealJob,
  enqueueParseAudioJob,
  enqueueParseImageJob,
  enqueueParseTextJob,
  getOutboxSummary,
  isDeviceOnline,
  removeOutboxJobAndMedia,
  retryFailedOutboxJobs,
  subscribeOutboxEvents,
  syncOutbox,
  type OutboxReviewDraft,
  type OutboxSummary,
} from '../lib/outbox';
import {
  buildCookDraftFromReceiptItems,
  type EditableReceiptItem,
} from '../lib/pantryDraft';
import { COLORS, formatVietnamShortDate, RADII } from '../theme/tokens';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { CaptureBar } from '../components/CaptureBar';
import {
  ConfirmationCard,
  type SavePotSubmitPayload,
} from '../components/ConfirmationCard';
import { DaySummary } from '../components/DaySummary';
import { LabelConfirmCard } from '../components/LabelConfirmCard';
import { PendingDraftsBanner } from '../components/PendingDraftsBanner';
import { QuickRepeatList } from '../components/QuickRepeatList';
import {
  ReceiptConfirmCard,
  type SaveReceiptToPantryPayload,
} from '../components/ReceiptConfirmCard';
import {
  CameraCaptureModal,
  type CameraCaptureResult,
} from './CameraCaptureModal';

interface HomeScreenProps {
  userId: string;
  profile: Profile | null;
  profileLoaded: boolean;
  refreshTick: number;
  captureFocusSignal?: number;
  onGoToProfile: () => void;
  onPotCreated: (info: { potName: string; defaultOilUpdated: boolean }) => void;
  onPotConsumed: () => void;
  onPantrySaved: (info: { insertedCount: number; aliasesLearned: number }) => void;
}

const EMPTY_SUMMARY: TodaySummaryData = {
  dateKey: getVietnamDateKey(),
  meals: [],
  totals: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
};

const EMPTY_OUTBOX: OutboxSummary = {
  needsReview: [],
  queuedCount: 0,
  processingCount: 0,
  failedJobs: [],
};

export function HomeScreen({
  userId,
  profile,
  profileLoaded,
  refreshTick,
  captureFocusSignal = 0,
  onGoToProfile,
  onPotCreated,
  onPotConsumed,
  onPantrySaved,
}: HomeScreenProps) {
  const [summary, setSummary] = useState<TodaySummaryData>(EMPTY_SUMMARY);
  const [activePots, setActivePots] = useState<PotWithIngredients[]>([]);
  const [loadingToday, setLoadingToday] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [quickItems, setQuickItems] = useState<QuickRepeatItem[]>([]);
  const [quickBusyKey, setQuickBusyKey] = useState<string | null>(null);

  const [outboxSummary, setOutboxSummary] = useState<OutboxSummary>(EMPTY_OUTBOX);

  const [parsing, setParsing] = useState(false);
  const [pendingParse, setPendingParse] = useState<ParseResponse | null>(null);
  const [pendingInputKind, setPendingInputKind] = useState<'text' | 'audio'>('text');
  const [pendingIsSyntheticDraft, setPendingIsSyntheticDraft] = useState(false);
  const [savingMeal, setSavingMeal] = useState(false);

  // Luồng chụp ảnh: Nhãn dinh dưỡng (M5) & Tem / Hóa đơn (M6)
  const [cameraVisible, setCameraVisible] = useState(false);
  const [parsingLabel, setParsingLabel] = useState(false);
  const [pendingLabelParse, setPendingLabelParse] = useState<ParseResponse | null>(null);
  const [savingLabel, setSavingLabel] = useState(false);

  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [pendingReceiptParse, setPendingReceiptParse] = useState<ParseResponse | null>(
    null,
  );
  const [savingReceipt, setSavingReceipt] = useState(false);

  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);

  const pendingAudioUriRef = useRef<string | null>(null);
  const pendingImageUriRef = useRef<string | null>(null);
  const pendingTextInputRef = useRef<string | null>(null);
  const activeOutboxDraftRef = useRef<OutboxReviewDraft | null>(null);

  const activeParseRunIdRef = useRef(0);
  const activeLabelRunIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

  const refreshOutbox = useCallback(async () => {
    try {
      const next = await getOutboxSummary(userId);
      setOutboxSummary(next);
    } catch {
      // Bỏ qua lỗi đọc SQLite tạm thời
    }
  }, [userId]);

  const cleanupPendingAudio = useCallback(() => {
    // Chỉ tự xóa tệp cache tạm; tệp bền vững của Outbox sẽ được xóa qua removeOutboxJobAndMedia
    if (pendingAudioUriRef.current && !activeOutboxDraftRef.current) {
      deleteTempAudioFile(pendingAudioUriRef.current);
    }
    pendingAudioUriRef.current = null;
    pendingTextInputRef.current = null;
  }, []);

  const cleanupPendingImage = useCallback(() => {
    if (pendingImageUriRef.current && !activeOutboxDraftRef.current) {
      deleteTempImageFile(pendingImageUriRef.current);
    }
    pendingImageUriRef.current = null;
    setPendingImageUri(null);
  }, []);

  const finishActiveOutboxDraft = useCallback(async () => {
    const draft = activeOutboxDraftRef.current;
    activeOutboxDraftRef.current = null;
    pendingAudioUriRef.current = null;
    pendingImageUriRef.current = null;
    pendingTextInputRef.current = null;
    setPendingImageUri(null);
    if (draft) {
      await removeOutboxJobAndMedia(draft.job.id).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    return () => {
      // Khi unmount chỉ dọn tệp tạm không thuộc hàng đợi bền vững Outbox
      if (!activeOutboxDraftRef.current) {
        if (pendingAudioUriRef.current) {
          deleteTempAudioFile(pendingAudioUriRef.current);
          pendingAudioUriRef.current = null;
        }
        if (pendingImageUriRef.current) {
          deleteTempImageFile(pendingImageUriRef.current);
          pendingImageUriRef.current = null;
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => setStatusToast(null), 3500);
    return () => clearTimeout(timer);
  }, [statusToast]);

  const loadData = useCallback(
    async (mode: 'initial' | 'pull' | 'silent' = 'initial') => {
      if (mode === 'pull') {
        setRefreshing(true);
      } else if (mode === 'initial' && !hasLoadedOnceRef.current) {
        setLoadingToday(true);
      }
      setErrorMsg(null);

      try {
        const [todayData, freshQuick, pots] = await Promise.all([
          fetchTodayMeals(userId),
          refreshQuickRepeatItems(userId),
          fetchActivePots(userId),
        ]);
        setSummary(todayData);
        setQuickItems(freshQuick);
        setActivePots(pots);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        // Nếu đang offline mà đã có cache nhanh, không làm ồn giao diện
        const online = await isDeviceOnline();
        if (online || !hasLoadedOnceRef.current) {
          setErrorMsg(
            online
              ? err instanceof Error
                ? err.message
                : 'Lỗi tải dữ liệu.'
              : 'Đang offline · dữ liệu mới sẽ lưu vào hàng đợi.',
          );
        }
      } finally {
        setLoadingToday(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    let active = true;
    if (!hasLoadedOnceRef.current) {
      void readCachedQuickRepeat(userId).then((cached) => {
        if (active && cached.length > 0) {
          setQuickItems(cached);
        }
      });
    }
    void loadData(hasLoadedOnceRef.current ? 'silent' : 'initial');
    void refreshOutbox();
    return () => {
      active = false;
    };
  }, [userId, loadData, refreshTick, refreshOutbox]);

  // Lắng nghe sự kiện từ SQLite Outbox worker (cập nhật banner + tự làm mới HomeScreen khi Ăn lại offline đồng bộ xong)
  useEffect(() => {
    return subscribeOutboxEvents((ev) => {
      if (ev.type === 'changed' || ev.type === 'draft_ready') {
        void refreshOutbox();
      }
      if (ev.type === 'meal_synced') {
        setStatusToast(
          ev.deduplicated
            ? 'Đã đồng bộ bữa ăn offline'
            : `Đã đồng bộ offline · +${Math.round(ev.totalKcal)} kcal`,
        );
        void loadData('silent');
        void refreshOutbox();
      }
    });
  }, [loadData, refreshOutbox]);

  const handleSubmitText = async (text: string): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed) return false;

    activeOutboxDraftRef.current = null;
    cleanupPendingAudio();
    setErrorMsg(null);

    const tz = profile?.tz ?? DEFAULT_TZ;
    const idempotencyKey = createClientUuid();
    const online = await isDeviceOnline();

    if (!online) {
      try {
        await enqueueParseTextJob({ userId, text: trimmed, tz, idempotencyKey });
        setStatusToast('Đã lưu vào hàng đợi offline');
        return true;
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Không lưu được vào hàng đợi offline.',
        );
        return false;
      }
    }

    const runId = ++activeParseRunIdRef.current;
    pendingTextInputRef.current = trimmed;
    setPendingInputKind('text');
    setPendingIsSyntheticDraft(false);
    setPendingParse(null);
    setParsing(true);
    try {
      const [result, pots] = await Promise.all([
        parseTextMeal(trimmed, tz, { idempotencyKey }),
        fetchActivePots(userId).catch(() => activePots),
      ]);
      if (activeParseRunIdRef.current !== runId) return false;
      setActivePots(pots);
      setPendingParse(result);
      return true;
    } catch (err) {
      if (activeParseRunIdRef.current !== runId) return false;
      if (isNetworkFailureError(err)) {
        try {
          await enqueueParseTextJob({ userId, text: trimmed, tz, idempotencyKey });
          pendingTextInputRef.current = null;
          setErrorMsg(null);
          setStatusToast('Đã lưu vào hàng đợi offline');
          return true;
        } catch {
          // Rơi xuống hiển thị lỗi gốc bên dưới
        }
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Không phân tích được bữa ăn.',
      );
      return false;
    } finally {
      if (activeParseRunIdRef.current === runId) {
        setParsing(false);
      }
    }
  };

  const handleVoiceCaptured = async (capture: { uri: string; durationMs: number }) => {
    activeOutboxDraftRef.current = null;
    cleanupPendingAudio();
    setErrorMsg(null);

    const tz = profile?.tz ?? DEFAULT_TZ;
    const idempotencyKey = createClientUuid();
    const online = await isDeviceOnline();

    if (!online) {
      try {
        await enqueueParseAudioJob({
          userId,
          sourceUri: capture.uri,
          mime: 'audio/mp4',
          tz,
          idempotencyKey,
        });
        setStatusToast('Đã lưu vào hàng đợi offline');
      } catch (err) {
        deleteTempAudioFile(capture.uri);
        setErrorMsg(
          err instanceof Error ? err.message : 'Không lưu được ghi âm offline.',
        );
      }
      return;
    }

    pendingAudioUriRef.current = capture.uri;

    const runId = ++activeParseRunIdRef.current;
    setPendingInputKind('audio');
    setPendingIsSyntheticDraft(false);
    setPendingParse(null);
    // Mở khung skeleton Thẻ xác nhận ngay khi thả nút để phản hồi tức thì
    setParsing(true);

    try {
      const encoded = await readAudioAsBase64(capture.uri);
      const [result, pots] = await Promise.all([
        parseAudioMeal(encoded.base64, encoded.mime, tz, { idempotencyKey }),
        fetchActivePots(userId).catch(() => activePots),
      ]);
      if (activeParseRunIdRef.current !== runId) {
        cleanupPendingAudio();
        return;
      }
      setActivePots(pots);
      setPendingParse(result);
    } catch (err) {
      if (activeParseRunIdRef.current !== runId) {
        cleanupPendingAudio();
        return;
      }
      if (isNetworkFailureError(err)) {
        try {
          await enqueueParseAudioJob({
            userId,
            sourceUri: capture.uri,
            mime: 'audio/mp4',
            tz,
            idempotencyKey,
          });
          pendingAudioUriRef.current = null;
          setErrorMsg(null);
          setStatusToast('Đã lưu vào hàng đợi offline');
          return;
        } catch {
          // Rơi xuống dọn tệp & báo lỗi
        }
      }
      cleanupPendingAudio();
      setErrorMsg(
        err instanceof Error ? err.message : 'Không xử lý được đoạn ghi âm.',
      );
    } finally {
      if (activeParseRunIdRef.current === runId) {
        setParsing(false);
      }
    }
  };

  const handleCancelConfirmation = () => {
    if (savingMeal) return;
    activeParseRunIdRef.current += 1;
    setParsing(false);
    setPendingParse(null);
    setPendingIsSyntheticDraft(false);
    if (activeOutboxDraftRef.current) {
      void finishActiveOutboxDraft();
    } else {
      cleanupPendingAudio();
    }
  };

  const handleSaveConfirmedMeal = async (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => {
    setSavingMeal(true);
    setErrorMsg(null);
    try {
      const consumedPot = payload.items.some((it) => Boolean(it.pot_id));
      const res = await commitMealRpc({
        inputKind: pendingInputKind,
        transcript: payload.transcript,
        wasEdited: payload.wasEdited,
        items: payload.items,
      });
      setPendingParse(null);
      setPendingIsSyntheticDraft(false);
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingAudio();
      }
      setStatusToast(`Đã lưu · +${Math.round(res.total_kcal)} kcal`);
      if (consumedPot) {
        onPotConsumed();
      }
      await loadData('silent');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu bữa ăn.');
    } finally {
      setSavingMeal(false);
    }
  };

  const handleSaveConfirmedPot = async (payload: SavePotSubmitPayload) => {
    setSavingMeal(true);
    setErrorMsg(null);
    try {
      const res = await commitPotRpc({
        name: payload.name,
        cookingMethod: payload.cookingMethod,
        plannedServings: payload.plannedServings,
        ingredients: payload.ingredients,
      });
      setPendingParse(null);
      setPendingIsSyntheticDraft(false);
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingAudio();
      }
      const pots = await fetchActivePots(userId).catch(() => activePots);
      setActivePots(pots);
      onPotCreated({
        potName: payload.name,
        defaultOilUpdated: Boolean(res.default_oil_updated),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu Nồi mới.');
    } finally {
      setSavingMeal(false);
    }
  };

  const handleSaveCustomFood = async (food: CommitCustomFoodInput) => {
    await commitCustomFoodRpc({ food });
    const freshQuick = await refreshQuickRepeatItems(userId);
    setQuickItems(freshQuick);
    setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
  };

  const handleImageCaptured = async (capture: CameraCaptureResult) => {
    setCameraVisible(false);
    activeOutboxDraftRef.current = null;
    cleanupPendingImage();
    setErrorMsg(null);

    const tz = profile?.tz ?? DEFAULT_TZ;
    const idempotencyKey = createClientUuid();
    const jobType = capture.hint === 'receipt' ? 'parse_receipt' : 'parse_label';
    const online = await isDeviceOnline();

    if (!online) {
      try {
        await enqueueParseImageJob({
          userId,
          jobType,
          sourceUri: capture.uri,
          mime: capture.mime,
          tz,
          idempotencyKey,
        });
        setStatusToast('Đã lưu vào hàng đợi offline');
      } catch (err) {
        deleteTempImageFile(capture.uri);
        setErrorMsg(
          err instanceof Error ? err.message : 'Không lưu được ảnh vào hàng đợi offline.',
        );
      }
      return;
    }

    pendingImageUriRef.current = capture.uri;
    setPendingImageUri(capture.uri);

    const runId = ++activeLabelRunIdRef.current;

    if (capture.hint === 'receipt') {
      setPendingReceiptParse(null);
      setParsingReceipt(true);
      try {
        const result = await parseImageReceipt(capture.base64, capture.mime, tz, {
          idempotencyKey,
        });
        if (activeLabelRunIdRef.current !== runId) {
          cleanupPendingImage();
          return;
        }
        setPendingReceiptParse(result);
      } catch (err) {
        if (activeLabelRunIdRef.current !== runId) {
          cleanupPendingImage();
          return;
        }
        if (isNetworkFailureError(err)) {
          try {
            await enqueueParseImageJob({
              userId,
              jobType: 'parse_receipt',
              sourceUri: capture.uri,
              mime: capture.mime,
              tz,
              idempotencyKey,
            });
            pendingImageUriRef.current = null;
            setPendingImageUri(null);
            setErrorMsg(null);
            setStatusToast('Đã lưu vào hàng đợi offline');
            return;
          } catch {
            // Rơi xuống dọn ảnh & báo lỗi
          }
        }
        cleanupPendingImage();
        setErrorMsg(
          err instanceof Error ? err.message : 'Không đọc được hóa đơn. Vui lòng thử lại.',
        );
      } finally {
        if (activeLabelRunIdRef.current === runId) {
          setParsingReceipt(false);
        }
      }
      return;
    }

    setPendingLabelParse(null);
    setParsingLabel(true);

    try {
      const result = await parseImageLabel(capture.base64, capture.mime, tz, {
        idempotencyKey,
      });
      if (activeLabelRunIdRef.current !== runId) {
        cleanupPendingImage();
        return;
      }
      if (!result.label) {
        cleanupPendingImage();
        setErrorMsg('Không đọc được bảng dinh dưỡng trong ảnh. Hãy chụp gần và rõ hơn.');
        return;
      }
      setPendingLabelParse(result);
    } catch (err) {
      if (activeLabelRunIdRef.current !== runId) {
        cleanupPendingImage();
        return;
      }
      if (isNetworkFailureError(err)) {
        try {
          await enqueueParseImageJob({
            userId,
            jobType: 'parse_label',
            sourceUri: capture.uri,
            mime: capture.mime,
            tz,
            idempotencyKey,
          });
          pendingImageUriRef.current = null;
          setPendingImageUri(null);
          setErrorMsg(null);
          setStatusToast('Đã lưu vào hàng đợi offline');
          return;
        } catch {
          // Rơi xuống dọn ảnh & báo lỗi
        }
      }
      cleanupPendingImage();
      setErrorMsg(
        err instanceof Error ? err.message : 'Không đọc được nhãn dinh dưỡng.',
      );
    } finally {
      if (activeLabelRunIdRef.current === runId) {
        setParsingLabel(false);
      }
    }
  };

  const handleCancelReceiptConfirm = () => {
    if (savingReceipt) return;
    activeLabelRunIdRef.current += 1;
    setParsingReceipt(false);
    setPendingReceiptParse(null);
    if (activeOutboxDraftRef.current) {
      void finishActiveOutboxDraft();
    } else {
      cleanupPendingImage();
    }
  };

  const handleSaveReceiptToPantry = async (payload: SaveReceiptToPantryPayload) => {
    setSavingReceipt(true);
    setErrorMsg(null);
    try {
      const res = await commitPantryRpc({
        store: payload.store,
        items: payload.items,
      });
      setPendingReceiptParse(null);
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingImage();
      }
      onPantrySaved({
        insertedCount: res.inserted_count,
        aliasesLearned: res.aliases_learned,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu vào Tủ đồ.');
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleCookNowFromReceipt = async (rows: EditableReceiptItem[]) => {
    setPendingReceiptParse(null);
    if (activeOutboxDraftRef.current) {
      await finishActiveOutboxDraft();
    } else {
      cleanupPendingImage();
    }
    setErrorMsg(null);
    try {
      const oilFood = await fetchDefaultOilFood().catch(() => null);
      const draft = buildCookDraftFromReceiptItems({
        rows,
        defaultOilG: profile?.default_oil_g ?? 10,
        oilFood,
      });
      setPendingInputKind('text');
      setPendingIsSyntheticDraft(true);
      setPendingParse(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không mở được thẻ tạo Nồi.');
    }
  };

  const handleCancelLabelConfirm = () => {
    if (savingLabel) return;
    activeLabelRunIdRef.current += 1;
    setParsingLabel(false);
    setPendingLabelParse(null);
    if (activeOutboxDraftRef.current) {
      void finishActiveOutboxDraft();
    } else {
      cleanupPendingImage();
    }
  };

  const handleSaveConfirmedLabel = async (food: CommitCustomFoodInput) => {
    setSavingLabel(true);
    setErrorMsg(null);
    try {
      await commitCustomFoodRpc({ food });
      setPendingLabelParse(null);
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingImage();
      }
      const freshQuick = await refreshQuickRepeatItems(userId);
      setQuickItems(freshQuick);
      setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu món riêng.');
    } finally {
      setSavingLabel(false);
    }
  };

  // Mở mục `needs_review` đầu tiên từ PendingDraftsBanner sang đúng Thẻ xác nhận
  const handleReviewNextDraft = () => {
    const draft = outboxSummary.needsReview[0];
    if (!draft) return;

    setErrorMsg(null);
    activeOutboxDraftRef.current = draft;

    if (draft.jobType === 'parse_label') {
      pendingImageUriRef.current = draft.mediaUri;
      setPendingImageUri(draft.mediaUri);
      setPendingLabelParse(draft.parseResult);
      return;
    }

    if (draft.jobType === 'parse_receipt') {
      pendingImageUriRef.current = draft.mediaUri;
      setPendingImageUri(draft.mediaUri);
      setPendingReceiptParse(draft.parseResult);
      return;
    }

    setPendingInputKind(draft.jobType === 'parse_audio' ? 'audio' : 'text');
    pendingAudioUriRef.current =
      draft.jobType === 'parse_audio' ? draft.mediaUri : null;
    pendingTextInputRef.current = draft.inputText;
    setPendingIsSyntheticDraft(false);
    setPendingParse(draft.parseResult);
  };

  // Loại B: Ăn lại 1 chạm hỗ trợ offline với p_client_id cố định chống ghi trùng
  const handleQuickLog = async (item: QuickRepeatItem) => {
    setErrorMsg(null);
    setQuickBusyKey(item.key);

    const payload = buildCommitMealPayload({
      inputKind: 'quick_repeat',
      transcript: `${item.display_name} (${Math.round(item.grams)}g)`,
      wasEdited: false,
      items: [
        {
          food_id: item.food_id,
          pot_id: null,
          display_name: item.display_name,
          raw_name: item.display_name,
          state: item.state,
          grams: item.grams,
          portion_fraction: null,
          kcal: item.kcal,
          protein_g: item.protein_g,
          carb_g: item.carb_g,
          fat_g: item.fat_g,
          source: item.source,
          confidence: 1,
          flags: [],
        },
      ],
    });

    try {
      const online = await isDeviceOnline();
      if (!online) {
        await enqueueCommitMealJob({ userId, payload });
        setStatusToast('Đã lưu offline · sẽ đồng bộ khi có mạng');
        return;
      }

      const res = await submitCommitMealPayload(payload);
      setStatusToast(`+${Math.round(res.total_kcal)} kcal · ${item.display_name}`);
      const todayData = await fetchTodayMeals(userId);
      setSummary(todayData);
    } catch (err) {
      if (isNetworkFailureError(err)) {
        try {
          await enqueueCommitMealJob({ userId, payload });
          setStatusToast('Đã lưu offline · sẽ đồng bộ khi có mạng');
          return;
        } catch {
          // Rơi xuống báo lỗi bên dưới
        }
      }
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi ghi nhanh.');
    } finally {
      setQuickBusyKey(null);
    }
  };

  // Thu mẫu Eval chủ động (chỉ chạy khi user bấm nút "Đưa vào bộ eval")
  const handleSubmitConfirmEval = async (
    expected: Record<string, unknown>,
    meta: { wasEdited: boolean },
  ) => {
    if (!pendingParse) return;
    const isAudio = pendingInputKind === 'audio';
    const notesParts: string[] = [];
    if (activeOutboxDraftRef.current) notesParts.push('offline_outbox');
    notesParts.push(meta.wasEdited ? 'user_edited' : 'confirmed_as_is');

    await submitEvalSample({
      userId,
      sampleKind: isAudio ? 'audio' : 'text',
      mediaUri: isAudio ? pendingAudioUriRef.current : null,
      inputText: isAudio
        ? pendingParse.transcript ?? null
        : pendingTextInputRef.current ?? pendingParse.transcript ?? null,
      rawAiOutput: pendingParse,
      expected,
      notes: notesParts.join(','),
    });
  };

  const handleSubmitLabelEval = async (expected: Record<string, unknown>) => {
    if (!pendingLabelParse) return;
    await submitEvalSample({
      userId,
      sampleKind: 'image_label',
      mediaUri: pendingImageUriRef.current,
      inputText: null,
      rawAiOutput: pendingLabelParse,
      expected,
      notes: activeOutboxDraftRef.current ? 'offline_outbox' : null,
    });
  };

  const handleSubmitReceiptEval = async (expected: Record<string, unknown>) => {
    if (!pendingReceiptParse) return;
    await submitEvalSample({
      userId,
      sampleKind: 'image_receipt',
      mediaUri: pendingImageUriRef.current,
      inputText: null,
      rawAiOutput: pendingReceiptParse,
      expected,
      notes: activeOutboxDraftRef.current ? 'offline_outbox' : null,
    });
  };

  return (
    <View style={[styles.screen, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      {/* Header 1 dòng siêu sạch */}
      <View style={styles.header}>
        <Text style={styles.brand}>LẠNG</Text>
        <Text style={styles.dateText}>{formatVietnamShortDate()}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadData('pull');
              void syncOutbox(userId);
            }}
            colors={[COLORS.brand]}
          />
        }
      >
        {/* Banner 1 dòng hàng đợi offline / mục chờ xác nhận (M7 Outbox) */}
        <PendingDraftsBanner
          needsReviewCount={outboxSummary.needsReview.length}
          queuedCount={outboxSummary.queuedCount}
          processingCount={outboxSummary.processingCount}
          failedCount={outboxSummary.failedJobs.length}
          onReviewNext={handleReviewNextDraft}
          onRetrySync={() => void syncOutbox(userId)}
          onRetryFailed={() => void retryFailedOutboxJobs(userId)}
          onClearFailed={() => void clearFailedOutboxJobs(userId)}
        />

        {/* Gợi ý 1 dòng nếu chưa có hồ sơ */}
        {profileLoaded && !profile ? (
          <Pressable style={styles.setupBanner} onPress={onGoToProfile}>
            <Text style={styles.setupBannerText}>Chưa cài mục tiêu dinh dưỡng</Text>
            <Text style={styles.setupBannerLink}>Cài đặt ›</Text>
          </Pressable>
        ) : null}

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

        {/* Trục mắt: Hero Card -> Ăn lại nhanh -> Nhật ký hôm nay */}
        <DaySummary
          profile={profile}
          summary={summary}
          loading={loadingToday}
          middleSlot={
            <QuickRepeatList
              items={quickItems}
              busyKey={quickBusyKey}
              onQuickLog={(item) => void handleQuickLog(item)}
            />
          }
        />
      </ScrollView>

      {/* Thanh nhập liệu đa phương thức neo đáy ngay vùng ngón cái */}
      <CaptureBar
        loading={parsing || parsingLabel || parsingReceipt}
        focusSignal={captureFocusSignal}
        onSubmitText={handleSubmitText}
        onVoiceCaptured={(cap) => void handleVoiceCaptured(cap)}
        onVoiceShortTap={() => setStatusToast('Đoạn ghi âm quá ngắn')}
        onVoiceError={(msg) => setErrorMsg(msg)}
        onOpenCamera={() => setCameraVisible(true)}
      />

      {/* Modal chụp ảnh nhãn dinh dưỡng & tem cân / hóa đơn */}
      <CameraCaptureModal
        visible={cameraVisible}
        initialMode="label"
        onClose={() => setCameraVisible(false)}
        onCaptured={(cap) => void handleImageCaptured(cap)}
      />

      {/* Thẻ xác nhận nhãn dinh dưỡng -> Món riêng */}
      <LabelConfirmCard
        visible={parsingLabel || pendingLabelParse !== null}
        loading={parsingLabel}
        parseResult={pendingLabelParse}
        imageUri={pendingImageUri}
        saving={savingLabel}
        onCancel={handleCancelLabelConfirm}
        onSave={(food) => void handleSaveConfirmedLabel(food)}
        onSubmitEval={handleSubmitLabelEval}
      />

      {/* Thẻ xác nhận hóa đơn / tem cân -> Tủ đồ hoặc Nấu Nồi luôn */}
      <ReceiptConfirmCard
        visible={parsingReceipt || pendingReceiptParse !== null}
        loading={parsingReceipt}
        parseResult={pendingReceiptParse}
        imageUri={pendingImageUri}
        saving={savingReceipt}
        onCancel={handleCancelReceiptConfirm}
        onSaveToPantry={(payload) => void handleSaveReceiptToPantry(payload)}
        onCookNow={(rows) => void handleCookNowFromReceipt(rows)}
        onSubmitEval={handleSubmitReceiptEval}
      />

      {/* Thẻ xác nhận dạng Bottom Sheet (hỗ trợ Bữa ăn, Nấu Nồi, Ăn từ Nồi, Phân rã món ghép) */}
      <ConfirmationCard
        visible={parsing || pendingParse !== null}
        loading={parsing}
        inputKind={pendingInputKind}
        parseResult={pendingParse}
        activePots={activePots}
        saving={savingMeal}
        onCancel={handleCancelConfirmation}
        onSave={(payload) => void handleSaveConfirmedMeal(payload)}
        onSavePot={(payload) => void handleSaveConfirmedPot(payload)}
        onSaveCustomFood={handleSaveCustomFood}
        onSubmitEval={pendingIsSyntheticDraft ? undefined : handleSubmitConfirmEval}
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: COLORS.canvas,
  },
  brand: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.brandDark,
    letterSpacing: 0.6,
  },
  dateText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 20,
    gap: 14,
  },
  setupBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  setupBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  setupBannerLink: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brand,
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
});

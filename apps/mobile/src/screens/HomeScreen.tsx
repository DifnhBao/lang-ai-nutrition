import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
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
import { submitEvalSample, type SubmitEvalSampleParams } from '../lib/evalUpload';
import { deleteTempImageFile } from '../lib/media';
import { useVoiceRecorder } from '../lib/useVoiceRecorder';
import { BORDER_WIDTH, COLORS, RADII, SPACE } from '../theme/tokens';
import { FONT_SCALE_CAPS } from '../theme/typography';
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
import { VoiceRecordingSheet } from '../components/VoiceRecordingSheet';
import { BrandWordmark, EditorialIllustration } from '../components/illustrations';
import { StatusBanner } from '../components/ui';
import {
  ReceiptConfirmCard,
  type ReceiptAction,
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
  profileError: string | null;
  refreshTick: number;
  captureFocusSignal?: number;
  onGoToProfile: () => void;
  onRetryProfile: () => void;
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
  profileError,
  refreshTick,
  captureFocusSignal = 0,
  onGoToProfile,
  onRetryProfile,
  onPotCreated,
  onPotConsumed,
  onPantrySaved,
}: HomeScreenProps) {
  const [summary, setSummary] = useState<TodaySummaryData>(EMPTY_SUMMARY);
  const [activePots, setActivePots] = useState<PotWithIngredients[]>([]);
  const [loadingToday, setLoadingToday] = useState(true);
  const [hasLoadedToday, setHasLoadedToday] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const [quickItems, setQuickItems] = useState<QuickRepeatItem[]>([]);
  const [quickBusyKey, setQuickBusyKey] = useState<string | null>(null);

  const [outboxSummary, setOutboxSummary] = useState<OutboxSummary>(EMPTY_OUTBOX);

  const [parsing, setParsing] = useState(false);
  const [pendingParse, setPendingParse] = useState<ParseResponse | null>(null);
  const [pendingInputKind, setPendingInputKind] = useState<'text' | 'audio'>('text');
  const [pendingIsSyntheticDraft, setPendingIsSyntheticDraft] = useState(false);
  const [savingMeal, setSavingMeal] = useState(false);
  const [confirmSaveError, setConfirmSaveError] = useState<string | null>(null);
  const [openTextSignal, setOpenTextSignal] = useState(0);

  // Luồng chụp ảnh: Nhãn dinh dưỡng (M5) & Tem / Hóa đơn (M6)
  const [cameraVisible, setCameraVisible] = useState(false);
  const [parsingLabel, setParsingLabel] = useState(false);
  const [pendingLabelParse, setPendingLabelParse] = useState<ParseResponse | null>(null);
  const [imageSaveError, setImageSaveError] = useState<string | null>(null);
  const [savingLabel, setSavingLabel] = useState(false);

  const activePotsRef = useRef<PotWithIngredients[]>(activePots);
  activePotsRef.current = activePots;
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [pendingReceiptParse, setPendingReceiptParse] = useState<ParseResponse | null>(
    null,
  );
  const [savingReceipt, setSavingReceipt] = useState<ReceiptAction | null>(null);

  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);

  const pendingAudioUriRef = useRef<string | null>(null);
  const pendingImageUriRef = useRef<string | null>(null);
  const pendingTextInputRef = useRef<string | null>(null);
  const activeOutboxDraftRef = useRef<OutboxReviewDraft | null>(null);

  const activeParseRunIdRef = useRef(0);
  const activeLabelRunIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const [discardingDraft, setDiscardingDraft] = useState(false);
  const outboxReadRef = useRef(0);
  const evalTaskRef = useRef<Promise<unknown> | null>(null);
  const aliveRef = useRef(true);
  const imageSubmitRef = useRef(false);
  const textBusyRef = useRef(false);
  const customFoodIds = useRef(new Map<string, string>());
  const quickLogLockRef = useRef(false);

  const [voiceSheetMounted, setVoiceSheetMounted] = useState(false);
  const voiceSheetMountedRef = useRef(false);
  voiceSheetMountedRef.current = voiceSheetMounted;
  const [confirmSheetMounted, setConfirmSheetMounted] = useState(false);
  const confirmSheetMountedRef = useRef(false);
  confirmSheetMountedRef.current = confirmSheetMounted;
  const confirmSubmitLockRef = useRef(false);
  const pendingOpenTextAfterDismissRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

  // Nhận diện trạng thái mạng thiết bị (chỉ hiển thị cảnh báo offline khi isConnected === false tường minh)
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = NetInfo.addEventListener((state) => {
        if (typeof state.isConnected === 'boolean') {
          setIsOffline(!state.isConnected);
        }
      });
    } catch {
      // Bỏ qua an toàn nếu môi trường không hỗ trợ listener
    }
    return () => {
      unsubscribe?.();
    };
  }, []);

  const refreshOutbox = useCallback(async () => {
    const readId = ++outboxReadRef.current;
    try {
      const next = await getOutboxSummary(userId);
      if (readId === outboxReadRef.current && aliveRef.current) setOutboxSummary(next);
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
    if (draft) await removeOutboxJobAndMedia(draft.job.id);
    activeOutboxDraftRef.current = null;
    pendingAudioUriRef.current = null;
    pendingImageUriRef.current = null;
    pendingTextInputRef.current = null;
    setPendingImageUri(null);
    if (draft) await refreshOutbox();
  }, [refreshOutbox]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      activeParseRunIdRef.current++;
      activeLabelRunIdRef.current++;
      if (activeOutboxDraftRef.current) return;
      const audio = pendingAudioUriRef.current;
      const image = pendingImageUriRef.current;
      const releaseMedia = () => {
        if (audio) deleteTempAudioFile(audio);
        if (image) deleteTempImageFile(image);
      };
      if (evalTaskRef.current) void evalTaskRef.current.then(releaseMedia, releaseMedia);
      else releaseMedia();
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
      setLoadFailed(false);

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
        setHasLoadedToday(true);
      } catch (err) {
        // Nếu đang offline mà đã có cache nhanh, không làm ồn giao diện
        const online = await isDeviceOnline();
        if (online || !hasLoadedOnceRef.current) {
          setLoadFailed(true);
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
    if (!trimmed || captureBlocked || textBusyRef.current) return false;
    textBusyRef.current = true;
    cleanupPendingAudio();
    const runId = ++activeParseRunIdRef.current;
    const current = () => activeParseRunIdRef.current === runId;
    const tz = profile?.tz ?? DEFAULT_TZ;
    const idempotencyKey = createClientUuid();
    setErrorMsg(null);
    setConfirmSaveError(null);
    setLoadFailed(false);
    setPendingInputKind('text');
    setPendingIsSyntheticDraft(false);
    setParsing(true);
    pendingTextInputRef.current = trimmed;
    try {
      if (await isDeviceOnline()) {
        if (!current()) return false;
        try {
          const [result, pots] = await Promise.all([
            parseTextMeal(trimmed, tz, { idempotencyKey, expectedUserId: userId }),
            fetchActivePots(userId).catch(() => activePotsRef.current),
          ]);
          if (!current()) return false;
          setActivePots(pots);
          setPendingParse(result);
          return true;
        } catch (err) {
          if (!isNetworkFailureError(err)) throw err;
        }
      }
      if (!current()) return false;
      const job = await enqueueParseTextJob({ userId, text: trimmed, tz, idempotencyKey });
      if (!current()) {
        if (aliveRef.current) await removeOutboxJobAndMedia(job.id);
        return false;
      }
      setStatusToast('Đã lưu vào hàng đợi offline');
      return true;
    } catch (err) {
      if (current()) setErrorMsg(err instanceof Error ? err.message : 'Không phân tích được bữa ăn.');
      return false;
    } finally {
      textBusyRef.current = false;
      if (current()) setParsing(false);
    }
  };

  // Một bộ điều khiển ghi âm duy nhất toàn màn hình Home (D11 & D14)
  const {
    state: voiceState,
    startSession: startVoiceSession,
    stopAndSubmit: stopVoiceAndSubmit,
    cancelSession: cancelVoiceSession,
    closeSheet: closeVoiceSheet,
    subscribeTelemetry: subscribeVoiceTelemetry,
    getTelemetry: getVoiceTelemetry,
  } = useVoiceRecorder({
    onProcessRecording: async (capture, ctx) => {
      const tz = profile?.tz ?? DEFAULT_TZ;
      const idempotencyKey = createClientUuid();
      try {
        if (await isDeviceOnline()) {
          if (!ctx.isCurrentSession()) return;
          const encoded = await readAudioAsBase64(capture.uri);
          if (!ctx.isCurrentSession()) return;
          try {
            const [result, pots] = await Promise.all([
              parseAudioMeal(encoded.base64, encoded.mime, tz, { idempotencyKey, expectedUserId: userId }),
              fetchActivePots(userId).catch(() => activePotsRef.current),
            ]);
            if (!ctx.isCurrentSession()) return;
            cleanupPendingAudio();
            pendingAudioUriRef.current = capture.uri;
            setConfirmSaveError(null);
            setActivePots(pots);
            setPendingInputKind('audio');
            setPendingIsSyntheticDraft(false);
            setPendingParse(result);
            return;
          } catch (err) {
            if (!isNetworkFailureError(err)) throw err;
          }
        }
        if (!ctx.isCurrentSession()) return;
        const job = await enqueueParseAudioJob({
          userId, sourceUri: capture.uri, mime: 'audio/mp4', tz, idempotencyKey,
        });
        if (!ctx.isCurrentSession()) {
          if (aliveRef.current) await removeOutboxJobAndMedia(job.id);
          return;
        }
        setStatusToast('Đã lưu vào hàng đợi offline');
      } finally {
        ctx.onFileReadFinished();
      }
    },
  });

  const isVoiceSessionActive = voiceState.sheetVisible;
  const captureBlocked = discardingDraft || parsing || confirmSheetMounted || pendingParse !== null ||
    isVoiceSessionActive || voiceSheetMounted || cameraVisible ||
    parsingLabel || parsingReceipt || pendingLabelParse !== null || pendingReceiptParse !== null;
  const confirmVisible =
    !isVoiceSessionActive && !voiceSheetMounted && (parsing || pendingParse !== null);

  useEffect(() => {
    if (isVoiceSessionActive) {
      pendingOpenTextAfterDismissRef.current = false;
      setVoiceSheetMounted(true);
    }
  }, [isVoiceSessionActive]);

  useEffect(() => {
    if (confirmVisible) {
      setConfirmSheetMounted(true);
    }
  }, [confirmVisible]);

  const handleVoiceSheetDismissed = useCallback(() => {
    setVoiceSheetMounted(false);
    if (pendingOpenTextAfterDismissRef.current) {
      pendingOpenTextAfterDismissRef.current = false;
      setOpenTextSignal((n) => n + 1);
    }
  }, []);

  const handleConfirmSheetDismissed = useCallback(() => {
    customFoodIds.current.clear();
    setConfirmSheetMounted(false);
    setConfirmSaveError(null);
  }, []);

  const handleClearConfirmSaveError = useCallback(() => {
    setConfirmSaveError(null);
  }, []);

  const handleStartVoiceSession = useCallback(() => {
    if (
      parsing ||
      parsingLabel ||
      savingMeal ||
      savingLabel ||
      voiceSheetMountedRef.current ||
      confirmSheetMountedRef.current
    ) {
      return;
    }
    setErrorMsg(null);
    setLoadFailed(false);
    void startVoiceSession();
  }, [parsing, parsingLabel, savingMeal, savingLabel, startVoiceSession]);

  const handleSwitchVoiceToText = useCallback(() => {
    if (voiceSheetMountedRef.current) {
      pendingOpenTextAfterDismissRef.current = true;
      void closeVoiceSheet();
      return;
    }
    void closeVoiceSheet().then(() => {
      setOpenTextSignal((n) => n + 1);
    });
  }, [closeVoiceSheet]);

  const handleCancelVoice = useCallback(() => {
    void cancelVoiceSession();
  }, [cancelVoiceSession]);

  const handleStopVoice = useCallback(() => {
    void stopVoiceAndSubmit();
  }, [stopVoiceAndSubmit]);

  const handleRetryVoice = useCallback(() => {
    void startVoiceSession();
  }, [startVoiceSession]);

  const handleCloseVoice = useCallback(() => {
    void closeVoiceSheet();
  }, [closeVoiceSheet]);

  const handleOpenCamera = useCallback(() => {
    if (
      !isVoiceSessionActive &&
      !voiceSheetMountedRef.current &&
      !confirmSheetMountedRef.current
    ) {
      setCameraVisible(true);
    }
  }, [isVoiceSessionActive]);

  const discardOutboxDraft = useCallback(async () => {
    setDiscardingDraft(true);
    try {
      await finishActiveOutboxDraft();
    } catch {
      // SQLite still owns this review and its media.
      activeOutboxDraftRef.current = null;
      pendingAudioUriRef.current = null;
      pendingImageUriRef.current = null;
      pendingTextInputRef.current = null;
      setPendingImageUri(null);
      setErrorMsg('Chưa xóa được mục chờ xác nhận.');
    } finally {
      setDiscardingDraft(false);
    }
  }, [finishActiveOutboxDraft]);

  const handleCancelConfirmation = useCallback(() => {
    if (savingMeal || confirmSubmitLockRef.current) return;
    activeParseRunIdRef.current += 1;
    setParsing(false);
    setPendingParse(null);
    setConfirmSaveError(null);
    setPendingIsSyntheticDraft(false);
    if (activeOutboxDraftRef.current) {
      void discardOutboxDraft();
    } else {
      cleanupPendingAudio();
    }
  }, [savingMeal, cleanupPendingAudio, discardOutboxDraft]);

  const handleSaveConfirmedMeal = async (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => {
    if (!pendingParse || confirmSubmitLockRef.current) return;
    confirmSubmitLockRef.current = true;
    setSavingMeal(true);
    setConfirmSaveError(null);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      const consumedPot = payload.items.some((it) => Boolean(it.pot_id));
      const res = await commitMealRpc({
        clientId: activeOutboxDraftRef.current?.job.id ?? pendingParse.request_id,
        inputKind: pendingInputKind,
        transcript: payload.transcript,
        wasEdited: payload.wasEdited,
        items: payload.items,
      });
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingAudio();
      }
      setPendingParse(null);
      setPendingIsSyntheticDraft(false);
      setStatusToast(`Đã lưu · +${Math.round(res.total_kcal)} kcal`);
      if (!aliveRef.current) return;
      if (consumedPot) {
        onPotConsumed();
      }
      await loadData('silent');
    } catch (err) {
      setConfirmSaveError(err instanceof Error ? err.message : 'Lỗi lưu bữa ăn.');
    } finally {
      confirmSubmitLockRef.current = false;
      setSavingMeal(false);
    }
  };

  const handleSaveConfirmedPot = async (payload: SavePotSubmitPayload) => {
    if (!pendingParse || confirmSubmitLockRef.current) return;
    confirmSubmitLockRef.current = true;
    setSavingMeal(true);
    setConfirmSaveError(null);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      const res = await commitPotRpc({
        clientId: activeOutboxDraftRef.current?.job.id ?? pendingParse.request_id,
        name: payload.name,
        cookingMethod: payload.cookingMethod,
        plannedServings: payload.plannedServings,
        ingredients: payload.ingredients,
      });
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingAudio();
      }
      setPendingParse(null);
      setPendingIsSyntheticDraft(false);
      if (!aliveRef.current) return;
      const pots = await fetchActivePots(userId).catch(() => activePotsRef.current);
      setActivePots(pots);
      if (!aliveRef.current) return;
      onPotCreated({
        potName: payload.name,
        defaultOilUpdated: Boolean(res.default_oil_updated),
      });
    } catch (err) {
      setConfirmSaveError(err instanceof Error ? err.message : 'Lỗi lưu Nồi mới.');
    } finally {
      confirmSubmitLockRef.current = false;
      setSavingMeal(false);
    }
  };

  const handleSaveCustomFood = async (food: CommitCustomFoodInput) => {
    const clientId = customFoodIds.current.get(food.name_vi) ?? createClientUuid();
    customFoodIds.current.set(food.name_vi, clientId);
    await commitCustomFoodRpc({ food, clientId });
    const freshQuick = await refreshQuickRepeatItems(userId);
    setQuickItems(freshQuick);
    setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
  };

  const handleImageCaptured = async (capture: CameraCaptureResult) => {
    setCameraVisible(false);
    setImageSaveError(null);
    activeOutboxDraftRef.current = null;
    cleanupPendingImage();
    setErrorMsg(null);

    const tz = profile?.tz ?? DEFAULT_TZ;
    const idempotencyKey = createClientUuid();
    const receipt = capture.hint === 'receipt';
    const jobType = receipt ? 'parse_receipt' : 'parse_label';
    const runId = ++activeLabelRunIdRef.current;
    const current = () => activeLabelRunIdRef.current === runId;
    const setBusy = receipt ? setParsingReceipt : setParsingLabel;
    pendingImageUriRef.current = capture.uri;
    setPendingImageUri(capture.uri);
    setBusy(true);
    setLoadFailed(false);
    try {
      if (await isDeviceOnline()) {
        if (!current()) return;
        try {
          const parse = receipt ? parseImageReceipt : parseImageLabel;
          const result = await parse(capture.base64, capture.mime, tz, { idempotencyKey, expectedUserId: userId });
          if (!current()) return;
          if (!receipt && !result.label) throw new Error('Không đọc được bảng dinh dưỡng trong ảnh.');
          if (receipt) setPendingReceiptParse(result);
          else setPendingLabelParse(result);
          return;
        } catch (err) {
          if (!isNetworkFailureError(err)) throw err;
        }
      }
      if (!current()) return;
      const job = await enqueueParseImageJob({
        userId, jobType, sourceUri: capture.uri, mime: capture.mime, tz, idempotencyKey,
      });
      if (!current()) {
        if (aliveRef.current) await removeOutboxJobAndMedia(job.id);
        return;
      }
      pendingImageUriRef.current = null;
      setPendingImageUri(null);
      setStatusToast('Đã lưu vào hàng đợi offline');
    } catch (err) {
      if (current()) {
        cleanupPendingImage();
        setErrorMsg(err instanceof Error ? err.message : 'Không xử lý được ảnh.');
      }
    } finally {
      if (current()) setBusy(false);
    }
  };

  const handleCancelReceiptConfirm = () => {
    if (savingReceipt || imageSubmitRef.current) return;
    activeLabelRunIdRef.current += 1;
    setParsingReceipt(false);
    setPendingReceiptParse(null);
    if (activeOutboxDraftRef.current) {
      void discardOutboxDraft();
    } else {
      cleanupPendingImage();
    }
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
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingImage();
      }
      setPendingReceiptParse(null);
      if (!aliveRef.current) return;
      onPantrySaved({
        insertedCount: res.inserted_count,
        aliasesLearned: res.aliases_learned,
      });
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
      if (!aliveRef.current) return;
      if (!activeOutboxDraftRef.current) cleanupPendingImage();
      setPendingReceiptParse(null);
      setConfirmSaveError(null);
      setPendingInputKind('text');
      setPendingIsSyntheticDraft(true);
      setPendingParse(draft);
    } catch (err) {
      setImageSaveError(err instanceof Error ? err.message : 'Không mở được thẻ tạo Nồi.');
    } finally {
      imageSubmitRef.current = false;
      setSavingReceipt(null);
    }
  };

  const handleCancelLabelConfirm = () => {
    if (savingLabel || imageSubmitRef.current) return;
    activeLabelRunIdRef.current += 1;
    setParsingLabel(false);
    setPendingLabelParse(null);
    if (activeOutboxDraftRef.current) {
      void discardOutboxDraft();
    } else {
      cleanupPendingImage();
    }
  };

  const handleSaveConfirmedLabel = async (food: CommitCustomFoodInput) => {
    if (imageSubmitRef.current || !pendingLabelParse) return;
    imageSubmitRef.current = true;
    setImageSaveError(null);
    setSavingLabel(true);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      await commitCustomFoodRpc({ food, clientId: pendingLabelParse?.request_id });
      if (activeOutboxDraftRef.current) {
        await finishActiveOutboxDraft();
      } else {
        cleanupPendingImage();
      }
      setPendingLabelParse(null);
      const freshQuick = await refreshQuickRepeatItems(userId);
      setQuickItems(freshQuick);
      setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
    } catch (err) {
      setImageSaveError(err instanceof Error ? err.message : 'Lỗi lưu món riêng.');
    } finally {
      imageSubmitRef.current = false;
      setSavingLabel(false);
    }
  };

  // Mở mục `needs_review` đầu tiên từ PendingDraftsBanner sang đúng Thẻ xác nhận
  const handleReviewNextDraft = () => {
    const draft = outboxSummary.needsReview[0];
    if (!draft || captureBlocked || activeOutboxDraftRef.current) return;
    setConfirmSaveError(null);

    setErrorMsg(null);
    setImageSaveError(null);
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
  const handleQuickLog = useCallback(async (item: QuickRepeatItem) => {
    if (quickLogLockRef.current) return;
    quickLogLockRef.current = true;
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

      if (!aliveRef.current) return;
      const res = await submitCommitMealPayload(payload, { expectedUserId: userId });
      setStatusToast(`+${Math.round(res.total_kcal)} kcal · ${item.display_name}`);
      if (aliveRef.current) await loadData('silent');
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
      quickLogLockRef.current = false;
      setQuickBusyKey(null);
    }
  }, [userId, loadData]);

  const quickRepeatSlot = useMemo(
    () => (
      <QuickRepeatList
        items={quickItems}
        busyKey={quickBusyKey}
        loading={loadingToday}
        onQuickLog={handleQuickLog}
      />
    ),
    [quickItems, quickBusyKey, loadingToday, handleQuickLog],
  );

  const showMissingGoalBanner =
    profileLoaded && !profileError && (!profile || profile.target_kcal <= 0);

  const submitReviewSample = async (sample: SubmitEvalSampleParams) => {
    const task = submitEvalSample(sample);
    evalTaskRef.current = task;
    try {
      await task;
    } finally {
      evalTaskRef.current = null;
    }
  };

  // Thu mẫu Eval chủ động (chỉ chạy khi user bấm nút "Đưa vào bộ eval")
  const handleSubmitConfirmEval = async (
    expected: Record<string, unknown>,
    meta: { wasEdited: boolean },
  ) => {
    if (!pendingParse || pendingIsSyntheticDraft || !aliveRef.current) return;
    const isAudio = pendingInputKind === 'audio';
    const notesParts: string[] = [];
    if (activeOutboxDraftRef.current) notesParts.push('offline_outbox');
    notesParts.push(meta.wasEdited ? 'user_edited' : 'confirmed_as_is');

    await submitReviewSample({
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
    await submitReviewSample({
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
    await submitReviewSample({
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
      {/* Home Header chuẩn V2 (Reference 01): Wordmark LẠNG (biến thể B có lá) + Phụ đề + Avatar thiên nhiên */}
      <View style={styles.header}>
        <View style={styles.brandBlock}>
          <BrandWordmark variant="leaf" height={26} />
          <Text
            style={styles.subtitle}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          >
            Trợ lý dinh dưỡng AI của bạn
          </Text>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.avatarBtn,
            pressed && styles.avatarBtnPressed,
          ]}
          hitSlop={6}
          onPress={onGoToProfile}
          accessibilityRole="button"
          accessibilityLabel="Mở màn hình Cá nhân"
        >
          <EditorialIllustration
            id="avatar_nature"
            width={38}
            height={38}
            circular
          />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (profileError) {
                onRetryProfile();
              }
              void loadData('pull');
              void syncOutbox(userId);
            }}
            colors={[COLORS.forest]}
          />
        }
      >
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

        {isOffline ? (
          <StatusBanner
            variant="warning"
            title="Không có kết nối mạng"
            message="Thiết bị đang ngoại tuyến. Kết nối lại mạng rồi kéo xuống để cập nhật."
          />
        ) : null}

        {profileError ? (
          <StatusBanner
            variant="error"
            message={profileError}
            actionLabel="Thử lại"
            onActionPress={onRetryProfile}
          />
        ) : null}

        {showMissingGoalBanner ? (
          <StatusBanner
            variant="warning"
            message="Chưa thiết lập mục tiêu dinh dưỡng"
            actionLabel="Cài đặt ›"
            onActionPress={onGoToProfile}
          />
        ) : null}

        {statusToast ? (
          <StatusBanner
            variant="success"
            message={statusToast}
            onDismiss={() => setStatusToast(null)}
          />
        ) : null}

        {errorMsg ? (
          <StatusBanner
            variant="error"
            message={errorMsg}
            actionLabel={loadFailed ? 'Thử lại' : undefined}
            onActionPress={loadFailed ? () => void loadData('pull') : undefined}
            onDismiss={!loadFailed ? () => setErrorMsg(null) : undefined}
          />
        ) : null}

        {/* Trục mắt Reference 01: Hero Hôm nay + CalorieRing -> Ăn lại nhanh -> Nhật ký bữa ăn */}
        <DaySummary
          profile={profile}
          profileLoaded={profileLoaded}
          profileError={profileError}
          summary={summary}
          loading={loadingToday}
          initialLoadFailed={loadFailed && !hasLoadedToday}
          middleSlot={quickRepeatSlot}
        />
      </ScrollView>

      {/* Thanh nhập liệu đa phương thức Forest Green neo ngay trên Bottom Navigation */}
      <CaptureBar
        loading={captureBlocked && !isVoiceSessionActive && !voiceSheetMounted}
        focusSignal={captureFocusSignal}
        voiceActive={isVoiceSessionActive || voiceSheetMounted}
        openTextSignal={openTextSignal}
        onSubmitText={handleSubmitText}
        onStartVoice={handleStartVoiceSession}
        onOpenCamera={handleOpenCamera}
      />

      {/* Voice Recording Sheet V2 (Phase 4 — Reference 01) */}
      <VoiceRecordingSheet
        state={voiceState}
        subscribeTelemetry={subscribeVoiceTelemetry}
        getTelemetry={getVoiceTelemetry}
        onCancel={handleCancelVoice}
        onStopAndSubmit={handleStopVoice}
        onRetryRecord={handleRetryVoice}
        onSwitchToText={handleSwitchVoiceToText}
        onClose={handleCloseVoice}
        onDismissed={handleVoiceSheetDismissed}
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
        saveError={imageSaveError}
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
        saveError={imageSaveError}
        onCancel={handleCancelReceiptConfirm}
        onSaveToPantry={(payload) => void handleSaveReceiptToPantry(payload)}
        onCookNow={(rows) => void handleCookNowFromReceipt(rows)}
        onSubmitEval={handleSubmitReceiptEval}
      />

      {/* Thẻ xác nhận dạng Bottom Sheet — chỉ mở sau khi VoiceRecordingSheet đóng xong để tránh chồng 2 modal */}
      <ConfirmationCard
        visible={confirmVisible}
        loading={parsing}
        inputKind={pendingInputKind}
        parseResult={pendingParse}
        activePots={activePots}
        saving={savingMeal}
        saveError={confirmSaveError}
        onClearSaveError={handleClearConfirmSaveError}
        onDismissed={handleConfirmSheetDismissed}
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
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.sm + 2,
    paddingBottom: SPACE.sm,
    backgroundColor: COLORS.canvas,
    gap: SPACE.md,
  },
  brandBlock: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
  },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarBtnPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.xs,
    paddingBottom: SPACE.xxl + 4,
    gap: SPACE.md,
  },
});

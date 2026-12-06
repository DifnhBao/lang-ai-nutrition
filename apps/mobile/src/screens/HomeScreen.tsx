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
  commitCustomFoodRpc,
  commitMealRpc,
  commitPotRpc,
  DEFAULT_TZ,
  fetchActivePots,
  fetchTodayMeals,
  getVietnamDateKey,
  parseAudioMeal,
  parseImageLabel,
  parseTextMeal,
  readCachedQuickRepeat,
  refreshQuickRepeatItems,
  type PotWithIngredients,
  type QuickRepeatItem,
  type TodaySummaryData,
} from '../lib/api';
import { deleteTempAudioFile, readAudioAsBase64 } from '../lib/audio';
import { deleteTempImageFile } from '../lib/media';
import { useVoiceRecorder } from '../lib/useVoiceRecorder';
import { BORDER_WIDTH, COLORS, RADII, SPACE } from '../theme/tokens';
import { FONT_SCALE_CAPS } from '../theme/typography';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { CaptureBar } from '../components/CaptureBar';
import {
  ConfirmationCard,
  type SavePotSubmitPayload,
} from '../components/ConfirmationCard';
import { DaySummary } from '../components/DaySummary';
import { LabelConfirmCard } from '../components/LabelConfirmCard';
import { QuickRepeatList } from '../components/QuickRepeatList';
import { VoiceRecordingSheet } from '../components/VoiceRecordingSheet';
import { BrandWordmark, EditorialIllustration } from '../components/illustrations';
import { StatusBanner } from '../components/ui';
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
  onGoToProfile: () => void;
  onRetryProfile: () => void;
  onPotCreated: (info: { potName: string; defaultOilUpdated: boolean }) => void;
  onPotConsumed: () => void;
}

const EMPTY_SUMMARY: TodaySummaryData = {
  dateKey: getVietnamDateKey(),
  meals: [],
  totals: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
};

export function HomeScreen({
  userId,
  profile,
  profileLoaded,
  profileError,
  refreshTick,
  onGoToProfile,
  onRetryProfile,
  onPotCreated,
  onPotConsumed,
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

  const [parsing, setParsing] = useState(false);
  const [pendingParse, setPendingParse] = useState<ParseResponse | null>(null);
  const [pendingInputKind, setPendingInputKind] = useState<'text' | 'audio'>('text');
  const [savingMeal, setSavingMeal] = useState(false);
  const [confirmSaveError, setConfirmSaveError] = useState<string | null>(null);
  const [openTextSignal, setOpenTextSignal] = useState(0);

  // Luồng chụp nhãn dinh dưỡng (M5)
  const [cameraVisible, setCameraVisible] = useState(false);
  const [parsingLabel, setParsingLabel] = useState(false);
  const [pendingLabelParse, setPendingLabelParse] = useState<ParseResponse | null>(null);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [savingLabel, setSavingLabel] = useState(false);

  const activePotsRef = useRef<PotWithIngredients[]>(activePots);
  activePotsRef.current = activePots;
  const pendingAudioUriRef = useRef<string | null>(null);
  const pendingImageUriRef = useRef<string | null>(null);
  const activeParseRunIdRef = useRef(0);
  const activeLabelRunIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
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

  const cleanupPendingAudio = useCallback(() => {
    if (pendingAudioUriRef.current) {
      deleteTempAudioFile(pendingAudioUriRef.current);
      pendingAudioUriRef.current = null;
    }
  }, []);

  const cleanupPendingImage = useCallback(() => {
    if (pendingImageUriRef.current) {
      deleteTempImageFile(pendingImageUriRef.current);
      pendingImageUriRef.current = null;
    }
    setPendingImageUri(null);
  }, []);

  useEffect(() => {
    return () => {
      cleanupPendingAudio();
      cleanupPendingImage();
    };
  }, [cleanupPendingAudio, cleanupPendingImage]);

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
        setLoadFailed(true);
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải dữ liệu.');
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
    return () => {
      active = false;
    };
  }, [userId, loadData, refreshTick]);

  const handleSubmitText = useCallback(
    async (text: string): Promise<boolean> => {
      if (confirmSheetMountedRef.current) return false;
      cleanupPendingAudio();
      const runId = ++activeParseRunIdRef.current;
      setErrorMsg(null);
      setConfirmSaveError(null);
      setLoadFailed(false);
      setPendingInputKind('text');
      setPendingParse(null);
      setParsing(true);
      try {
        const [result, pots] = await Promise.all([
          parseTextMeal(text, profile?.tz ?? DEFAULT_TZ),
          fetchActivePots(userId).catch(() => activePotsRef.current),
        ]);
        if (activeParseRunIdRef.current !== runId) return false;
        setActivePots(pots);
        setPendingParse(result);
        return true;
      } catch (err) {
        if (activeParseRunIdRef.current === runId) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không phân tích được bữa ăn.',
          );
        }
        return false;
      } finally {
        if (activeParseRunIdRef.current === runId) {
          setParsing(false);
        }
      }
    },
    [cleanupPendingAudio, profile?.tz, userId],
  );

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
      // Đọc base64 từ tệp tạm (không ghi nội dung/base64 vào log); luôn báo xong đọc tệp trong finally
      let encoded: Awaited<ReturnType<typeof readAudioAsBase64>>;
      try {
        encoded = await readAudioAsBase64(capture.uri);
      } finally {
        ctx.onFileReadFinished();
      }

      if (!ctx.isCurrentSession()) {
        return;
      }

      const [result, pots] = await Promise.all([
        parseAudioMeal(
          encoded.base64,
          encoded.mime,
          profile?.tz ?? DEFAULT_TZ,
        ),
        fetchActivePots(userId).catch(() => activePotsRef.current),
      ]);

      // Nếu phiên đã bị hủy / hết thời gian chờ / unmount -> tuyệt đối không mở ConfirmationCard
      if (!ctx.isCurrentSession()) {
        return;
      }

      cleanupPendingAudio();
      pendingAudioUriRef.current = capture.uri;
      setConfirmSaveError(null);
      setActivePots(pots);
      setPendingInputKind('audio');
      setPendingParse(result);
    },
  });

  const isVoiceSessionActive = voiceState.sheetVisible;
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

  const handleCancelConfirmation = useCallback(() => {
    if (savingMeal || confirmSubmitLockRef.current) return;
    activeParseRunIdRef.current += 1;
    setParsing(false);
    setPendingParse(null);
    setConfirmSaveError(null);
    cleanupPendingAudio();
  }, [savingMeal, cleanupPendingAudio]);

  const handleSaveConfirmedMeal = async (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => {
    if (confirmSubmitLockRef.current) return;
    confirmSubmitLockRef.current = true;
    setSavingMeal(true);
    setConfirmSaveError(null);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      const consumedPot = payload.items.some((it) => Boolean(it.pot_id));
      const res = await commitMealRpc({
        inputKind: pendingInputKind,
        transcript: payload.transcript,
        wasEdited: payload.wasEdited,
        items: payload.items,
      });
      setPendingParse(null);
      cleanupPendingAudio();
      setStatusToast(`Đã lưu · +${Math.round(res.total_kcal)} kcal`);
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
    if (confirmSubmitLockRef.current) return;
    confirmSubmitLockRef.current = true;
    setSavingMeal(true);
    setConfirmSaveError(null);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      const res = await commitPotRpc({
        name: payload.name,
        cookingMethod: payload.cookingMethod,
        plannedServings: payload.plannedServings,
        ingredients: payload.ingredients,
      });
      setPendingParse(null);
      cleanupPendingAudio();
      const pots = await fetchActivePots(userId).catch(() => activePotsRef.current);
      setActivePots(pots);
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
    await commitCustomFoodRpc({ food });
    const freshQuick = await refreshQuickRepeatItems(userId);
    setQuickItems(freshQuick);
    setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
  };

  const handleImageCaptured = async (capture: CameraCaptureResult) => {
    setCameraVisible(false);
    cleanupPendingImage();
    pendingImageUriRef.current = capture.uri;
    setPendingImageUri(capture.uri);

    const runId = ++activeLabelRunIdRef.current;
    setErrorMsg(null);
    setLoadFailed(false);
    setPendingLabelParse(null);
    setParsingLabel(true);

    try {
      const result = await parseImageLabel(
        capture.base64,
        capture.mime,
        profile?.tz ?? DEFAULT_TZ,
      );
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
      cleanupPendingImage();
      if (activeLabelRunIdRef.current === runId) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Không đọc được nhãn dinh dưỡng.',
        );
      }
    } finally {
      if (activeLabelRunIdRef.current === runId) {
        setParsingLabel(false);
      }
    }
  };

  const handleCancelLabelConfirm = () => {
    if (savingLabel) return;
    activeLabelRunIdRef.current += 1;
    setParsingLabel(false);
    setPendingLabelParse(null);
    cleanupPendingImage();
  };

  const handleSaveConfirmedLabel = async (food: CommitCustomFoodInput) => {
    setSavingLabel(true);
    setErrorMsg(null);
    setLoadFailed(false);
    try {
      await commitCustomFoodRpc({ food });
      setPendingLabelParse(null);
      cleanupPendingImage();
      const freshQuick = await refreshQuickRepeatItems(userId);
      setQuickItems(freshQuick);
      setStatusToast(`Đã lưu món riêng · ${food.name_vi}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu món riêng.');
    } finally {
      setSavingLabel(false);
    }
  };

  const handleQuickLog = useCallback(
    (item: QuickRepeatItem) => {
      // Khóa đồng bộ phía client chống double-tap trong lúc đang gửi yêu cầu lưu
      if (quickLogLockRef.current) return;
      quickLogLockRef.current = true;
      setErrorMsg(null);
      setLoadFailed(false);
      setQuickBusyKey(item.key);
      void (async () => {
        try {
          const res = await commitMealRpc({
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
          setStatusToast(`+${Math.round(res.total_kcal)} kcal · ${item.display_name}`);
          const todayData = await fetchTodayMeals(userId);
          setSummary(todayData);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Lỗi ghi nhanh.');
        } finally {
          quickLogLockRef.current = false;
          setQuickBusyKey(null);
        }
      })();
    },
    [userId],
  );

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
            }}
            colors={[COLORS.forest]}
          />
        }
      >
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
        loading={parsing || parsingLabel}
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

      {/* Modal chụp ảnh nhãn dinh dưỡng (M5) */}
      <CameraCaptureModal
        visible={cameraVisible}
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

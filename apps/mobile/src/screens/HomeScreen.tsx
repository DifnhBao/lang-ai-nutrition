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
  commitCustomFoodRpc,
  commitMealRpc,
  commitPantryRpc,
  commitPotRpc,
  DEFAULT_TZ,
  fetchActivePots,
  fetchDefaultOilFood,
  fetchTodayMeals,
  getVietnamDateKey,
  parseAudioMeal,
  parseImageLabel,
  parseImageReceipt,
  parseTextMeal,
  readCachedQuickRepeat,
  refreshQuickRepeatItems,
  type PotWithIngredients,
  type QuickRepeatItem,
  type TodaySummaryData,
} from '../lib/api';
import { deleteTempAudioFile, readAudioAsBase64 } from '../lib/audio';
import { deleteTempImageFile } from '../lib/media';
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

export function HomeScreen({
  userId,
  profile,
  profileLoaded,
  refreshTick,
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

  const [parsing, setParsing] = useState(false);
  const [pendingParse, setPendingParse] = useState<ParseResponse | null>(null);
  const [pendingInputKind, setPendingInputKind] = useState<'text' | 'audio'>('text');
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
  const activeParseRunIdRef = useRef(0);
  const activeLabelRunIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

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

  const handleSubmitText = async (text: string): Promise<boolean> => {
    cleanupPendingAudio();
    const runId = ++activeParseRunIdRef.current;
    setErrorMsg(null);
    setPendingInputKind('text');
    setPendingParse(null);
    setParsing(true);
    try {
      const [result, pots] = await Promise.all([
        parseTextMeal(text, profile?.tz ?? DEFAULT_TZ),
        fetchActivePots(userId).catch(() => activePots),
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
  };

  const handleVoiceCaptured = async (capture: { uri: string; durationMs: number }) => {
    cleanupPendingAudio();
    pendingAudioUriRef.current = capture.uri;

    const runId = ++activeParseRunIdRef.current;
    setErrorMsg(null);
    setPendingInputKind('audio');
    setPendingParse(null);
    // Mở khung skeleton Thẻ xác nhận ngay khi thả nút để phản hồi tức thì
    setParsing(true);

    try {
      const encoded = await readAudioAsBase64(capture.uri);
      const [result, pots] = await Promise.all([
        parseAudioMeal(
          encoded.base64,
          encoded.mime,
          profile?.tz ?? DEFAULT_TZ,
        ),
        fetchActivePots(userId).catch(() => activePots),
      ]);
      if (activeParseRunIdRef.current !== runId) {
        cleanupPendingAudio();
        return;
      }
      setActivePots(pots);
      setPendingParse(result);
    } catch (err) {
      cleanupPendingAudio();
      if (activeParseRunIdRef.current === runId) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Không xử lý được đoạn ghi âm.',
        );
      }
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
    cleanupPendingAudio();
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
      cleanupPendingAudio();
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
      cleanupPendingAudio();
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
    cleanupPendingImage();
    pendingImageUriRef.current = capture.uri;
    setPendingImageUri(capture.uri);

    const runId = ++activeLabelRunIdRef.current;
    setErrorMsg(null);

    if (capture.hint === 'receipt') {
      setPendingReceiptParse(null);
      setParsingReceipt(true);
      try {
        const result = await parseImageReceipt(
          capture.base64,
          capture.mime,
          profile?.tz ?? DEFAULT_TZ,
        );
        if (activeLabelRunIdRef.current !== runId) {
          cleanupPendingImage();
          return;
        }
        setPendingReceiptParse(result);
      } catch (err) {
        cleanupPendingImage();
        if (activeLabelRunIdRef.current === runId) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không đọc được hóa đơn. Vui lòng thử lại.',
          );
        }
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

  const handleCancelReceiptConfirm = () => {
    if (savingReceipt) return;
    activeLabelRunIdRef.current += 1;
    setParsingReceipt(false);
    setPendingReceiptParse(null);
    cleanupPendingImage();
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
      cleanupPendingImage();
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
    cleanupPendingImage();
    setErrorMsg(null);
    try {
      const oilFood = await fetchDefaultOilFood().catch(() => null);
      const draft = buildCookDraftFromReceiptItems({
        rows,
        defaultOilG: profile?.default_oil_g ?? 10,
        oilFood,
      });
      setPendingInputKind('text');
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
    cleanupPendingImage();
  };

  const handleSaveConfirmedLabel = async (food: CommitCustomFoodInput) => {
    setSavingLabel(true);
    setErrorMsg(null);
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

  const handleQuickLog = async (item: QuickRepeatItem) => {
    setErrorMsg(null);
    setQuickBusyKey(item.key);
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
      setQuickBusyKey(null);
    }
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
            onRefresh={() => void loadData('pull')}
            colors={[COLORS.brand]}
          />
        }
      >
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

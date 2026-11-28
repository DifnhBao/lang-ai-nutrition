import React, { useCallback, useEffect, useState } from 'react';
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
import type { CommitMealItemInput } from '../shared/schemas/rpc';
import {
  commitMealRpc,
  DEFAULT_TZ,
  fetchTodayMeals,
  getVietnamDateKey,
  parseTextMeal,
  readCachedQuickRepeat,
  refreshQuickRepeatItems,
  type QuickRepeatItem,
  type TodaySummaryData,
} from '../lib/api';
import { COLORS, formatVietnamShortDate, RADII } from '../theme/tokens';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { CaptureBar } from '../components/CaptureBar';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { DaySummary } from '../components/DaySummary';
import { QuickRepeatList } from '../components/QuickRepeatList';

interface HomeScreenProps {
  userId: string;
  profile: Profile | null;
  profileLoaded: boolean;
  onGoToProfile: () => void;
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
  onGoToProfile,
}: HomeScreenProps) {
  const [summary, setSummary] = useState<TodaySummaryData>(EMPTY_SUMMARY);
  const [loadingToday, setLoadingToday] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [quickItems, setQuickItems] = useState<QuickRepeatItem[]>([]);
  const [quickBusyKey, setQuickBusyKey] = useState<string | null>(null);

  const [parsing, setParsing] = useState(false);
  const [pendingParse, setPendingParse] = useState<ParseResponse | null>(null);
  const [savingMeal, setSavingMeal] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => setStatusToast(null), 3500);
    return () => clearTimeout(timer);
  }, [statusToast]);

  const loadData = useCallback(
    async (isPullRefresh = false) => {
      if (isPullRefresh) {
        setRefreshing(true);
      } else {
        setLoadingToday(true);
      }
      setErrorMsg(null);

      try {
        const [todayData, freshQuick] = await Promise.all([
          fetchTodayMeals(userId),
          refreshQuickRepeatItems(userId),
        ]);
        setSummary(todayData);
        setQuickItems(freshQuick);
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
    void readCachedQuickRepeat(userId).then((cached) => {
      if (active && cached.length > 0) {
        setQuickItems(cached);
      }
    });
    void loadData(false);
    return () => {
      active = false;
    };
  }, [userId, loadData]);

  const handleSubmitText = async (text: string): Promise<boolean> => {
    setErrorMsg(null);
    setParsing(true);
    try {
      const result = await parseTextMeal(text, profile?.tz ?? DEFAULT_TZ);
      setPendingParse(result);
      return true;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không phân tích được bữa ăn.',
      );
      return false;
    } finally {
      setParsing(false);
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
      const res = await commitMealRpc({
        inputKind: 'text',
        transcript: payload.transcript,
        wasEdited: payload.wasEdited,
        items: payload.items,
      });
      setPendingParse(null);
      setStatusToast(`Đã lưu · +${Math.round(res.total_kcal)} kcal`);
      await loadData(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu bữa ăn.');
    } finally {
      setSavingMeal(false);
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
            onRefresh={() => void loadData(true)}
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

      {/* Thanh nhập liệu neo đáy ngay vùng ngón cái */}
      <CaptureBar loading={parsing} onSubmitText={handleSubmitText} />

      {/* Thẻ xác nhận dạng Bottom Sheet */}
      <ConfirmationCard
        visible={pendingParse !== null}
        parseResult={pendingParse}
        saving={savingMeal}
        onCancel={() => {
          if (!savingMeal) setPendingParse(null);
        }}
        onSave={(payload) => void handleSaveConfirmedMeal(payload)}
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

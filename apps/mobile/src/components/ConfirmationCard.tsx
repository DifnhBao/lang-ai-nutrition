import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { sumNutrition } from '../shared/nutrition';
import type { CookingMethod } from '../shared/schemas/domain';
import type { FoodCandidate, ParseResponse } from '../shared/schemas/parse';
import type {
  CommitCustomFoodInput,
  CommitMealItemInput,
  CommitPotIngredientInput,
} from '../shared/schemas/rpc';
import type { PotWithIngredients } from '../lib/api';
import {
  buildCustomFoodFromDecomposedGroup,
  buildEditableItemsFromParse,
  selectItemCandidate,
  toCommitMealItems,
  toCommitPotIngredients,
  toggleItemState,
  updateItemGrams,
  updatePotItemFraction,
  type EditableMealItem,
} from '../lib/confirmation';
import {
  buildConfirmationDisplayBlocks,
  buildConfirmationHeaderCopy,
  buildConfirmationItemCountLabel,
  buildInitialExpandedRows,
  buildNextExpandedRowsForToggleAll,
  computeExpandAllButtonState,
  evaluateConfirmationSubmitAction,
  resolveConfirmationSessionUpdate,
} from '../lib/confirmationPresentation';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import {
  BORDER_WIDTH,
  COLORS,
  formatViNumber,
  RADII,
  SPACE,
  TABULAR_NUMS,
  TOUCH_TARGET,
} from '../theme/tokens';
import { FONT_SCALE_CAPS } from '../theme/typography';
import { ConfirmationItemRow } from './ConfirmationItemRow';
import { ConfirmationNutritionSummary } from './ConfirmationNutritionSummary';
import { AppIcon, CategoryIllustration, EditorialIllustration } from './illustrations';
import {
  BottomSheetModal,
  EmptyStateCard,
  PrimaryButton,
  StatusBanner,
  SurfaceCard,
} from './ui';

export interface SavePotSubmitPayload {
  name: string;
  cookingMethod: CookingMethod | null;
  plannedServings: number | null;
  ingredients: CommitPotIngredientInput[];
}

export interface ConfirmationCardProps {
  visible: boolean;
  loading?: boolean;
  inputKind?: 'text' | 'audio';
  parseResult: ParseResponse | null;
  activePots?: ReadonlyArray<PotWithIngredients>;
  saving: boolean;
  /** Lỗi lưu RPC riêng của phiên Confirmation hiện tại (D17) */
  saveError?: string | null;
  /** Xóa lỗi lưu cũ khi người dùng chỉnh sửa hoặc bắt đầu thử lại */
  onClearSaveError?: () => void;
  /** Thông báo đã hoàn tất animation đóng và gỡ native Modal để đồng bộ handoff */
  onDismissed?: () => void;
  onCancel: () => void;
  onSave: (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => void;
  onSavePot?: (payload: SavePotSubmitPayload) => void;
  onSubmitEval?: (
    expected: Record<string, unknown>,
    meta: { wasEdited: boolean },
  ) => Promise<void>;
  onSaveCustomFood?: (food: CommitCustomFoodInput) => Promise<void>;
}

const EMPTY_ACTIVE_POTS: ReadonlyArray<PotWithIngredients> = [];

/**
 * AI Confirmation Sheet chuẩn V2 (Reference 01 — màn hình thứ 3, Phase 5):
 * - Dùng chung BottomSheetModal V2 (Warm Ivory, maxHeight 88%, native driver motion, botanical_sprig).
 * - Bảo toàn 100% nghiệp vụ trong confirmation.ts (meal, eat_from_pot, cook, decomposed, ai_estimate,
 *   low_confidence, oil_suggestion, candidates, validation, busy lock & retry).
 * - Giữ snapshot nội dung trong 190ms đóng để tránh flash empty state; reset sạch khi onDismissed.
 */
export function ConfirmationCard({
  visible,
  loading = false,
  inputKind = 'text',
  parseResult,
  activePots = EMPTY_ACTIVE_POTS,
  saving,
  saveError = null,
  onClearSaveError,
  onDismissed,
  onCancel,
  onSave,
  onSavePot,
  onSaveCustomFood,
  onSubmitEval,
}: ConfirmationCardProps) {
  const [displayParse, setDisplayParse] = useState<ParseResponse | null>(parseResult);
  const [displaySkeleton, setDisplaySkeleton] = useState<boolean>(loading && !parseResult);
  const [items, setItems] = useState<EditableMealItem[]>([]);
  const [wasEdited, setWasEdited] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [validationErr, setValidationErr] = useState<string | null>(null);

  // Chế độ Nấu Nồi (intent === 'cook')
  const [potName, setPotName] = useState('');
  const [plannedServingsText, setPlannedServingsText] = useState('');

  // Trạng thái lưu món riêng cho nhóm phân rã tầng 2
  const [savingCustomDish, setSavingCustomDish] = useState<string | null>(null);
  const [savedCustomDishes, setSavedCustomDishes] = useState<Record<string, boolean>>({});

  // Reduce Motion cho skeleton pulse
  const [reduceMotion, setReduceMotion] = useState(false);

  const keyboardHeight = useKeyboardHeight();
  const keyboardOpen = keyboardHeight > 0;
  const pulseAnim = useRef(new Animated.Value(0.5)).current;

  // Guard đồng bộ chống double-submit trước khi React kịp cập nhật prop `saving`
  const [evalStatus, setEvalStatus] = useState<'idle' | 'submitting' | 'sent'>('idle');
  const [evalError, setEvalError] = useState<string | null>(null);

  const evalBusyRef = useRef(false);
  const submitGuardRef = useRef(false);
  const prevSavingRef = useRef(saving);
  const lastAppliedParseRef = useRef<ParseResponse | null>(null);

  // Hỗ trợ cuộn nhẹ tới TextInput đang focus khi bàn phím Android mở (cộng offset khối + offset dòng trong ScrollView)
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const blockOffsetsRef = useRef<Record<string, number>>({});
  const rowOffsetsRef = useRef<Record<string, { blockKey: string; y: number }>>({});
  const focusScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activePotsById = useMemo(() => {
    const map = new Map<string, PotWithIngredients>();
    for (const p of activePots) {
      map.set(p.id, p);
    }
    return map;
  }, [activePots]);

  const activePotsByIdRef = useRef(activePotsById);
  activePotsByIdRef.current = activePotsById;

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (focusScrollTimerRef.current) {
        clearTimeout(focusScrollTimerRef.current);
        focusScrollTimerRef.current = null;
      }
    };
  }, []);

  // Giải phóng guard đồng bộ khi `saving` kết thúc (true -> false) hoặc có lỗi trả về
  useEffect(() => {
    if (prevSavingRef.current && !saving) {
      submitGuardRef.current = false;
    }
    prevSavingRef.current = saving;
  }, [saving]);

  useEffect(() => {
    if (saveError && !saving) {
      submitGuardRef.current = false;
    }
  }, [saveError, saving]);

  // Đồng bộ phiên mới khi visible=true; giữ nguyên snapshot khi visible=false để không flash rỗng lúc đang đóng 190ms
  useEffect(() => {
    const decision = resolveConfirmationSessionUpdate({
      visible,
      loading,
      parseResult,
      lastAppliedParse: lastAppliedParseRef.current,
    });

    if (decision === 'apply_parse' && parseResult) {
      setEvalStatus('idle');
      setEvalError(null);
      lastAppliedParseRef.current = parseResult;
      const built = buildEditableItemsFromParse(
        parseResult.items,
        activePotsByIdRef.current,
      );
      setDisplayParse(parseResult);
      setDisplaySkeleton(false);
      setItems(built);
      setWasEdited(false);
      setValidationErr(null);
      setSavedCustomDishes({});
      setSavingCustomDish(null);
      setPotName(parseResult.pot_name ?? '');
      setPlannedServingsText(
        parseResult.planned_servings ? String(parseResult.planned_servings) : '',
      );
      setExpandedRows(buildInitialExpandedRows(built));
      submitGuardRef.current = false;
      blockOffsetsRef.current = {};
      rowOffsetsRef.current = {};
      return;
    }

    if (decision === 'enter_skeleton') {
      lastAppliedParseRef.current = null;
      setDisplayParse(null);
      setDisplaySkeleton(true);
      setItems([]);
      setWasEdited(false);
      setExpandedRows({});
      setValidationErr(null);
      setPotName('');
      setPlannedServingsText('');
      setSavedCustomDishes({});
      setSavingCustomDish(null);
      submitGuardRef.current = false;
      blockOffsetsRef.current = {};
      rowOffsetsRef.current = {};
    }
  }, [visible, loading, parseResult]);

  // Pulse cho trạng thái skeleton (tôn trọng Reduce Motion, native driver + isInteraction: false)
  useEffect(() => {
    if (!displaySkeleton || reduceMotion) {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(0.72);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.48,
          duration: 650,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [displaySkeleton, reduceMotion, pulseAnim]);

  const handleSheetDismissed = useCallback(() => {
    lastAppliedParseRef.current = null;
    submitGuardRef.current = false;
    blockOffsetsRef.current = {};
    rowOffsetsRef.current = {};
    setDisplayParse(null);
    setDisplaySkeleton(false);
    setItems([]);
    setWasEdited(false);
    setExpandedRows({});
    setValidationErr(null);
    setPotName('');
    setPlannedServingsText('');
    setSavingCustomDish(null);
    setSavedCustomDishes({});
    onDismissed?.();
  }, [onDismissed]);

  const isSkeleton = displaySkeleton && !displayParse;
  const isCookMode = displayParse?.intent === 'cook';

  const totals = useMemo(
    () => sumNutrition(items.map((it) => it.nutrition)),
    [items],
  );

  const hasPotItem = useMemo(
    () => items.some((it) => it.potId !== null),
    [items],
  );

  const displayBlocks = useMemo(
    () => buildConfirmationDisplayBlocks(items),
    [items],
  );

  const itemIds = useMemo(() => items.map((it) => it.localId), [items]);

  const headerCopy = useMemo(
    () =>
      buildConfirmationHeaderCopy({
        isSkeleton,
        inputKind,
        intent: displayParse?.intent,
        hasPotItem,
      }),
    [isSkeleton, inputKind, displayParse?.intent, hasPotItem],
  );

  const expandAllState = useMemo(
    () =>
      computeExpandAllButtonState({
        itemIds,
        expandedRows,
        isSkeleton,
        keyboardOpen,
      }),
    [itemIds, expandedRows, isSkeleton, keyboardOpen],
  );

  const itemCountLabel = useMemo(
    () =>
      buildConfirmationItemCountLabel({
        itemCount: items.length,
        isCookMode,
        isSkeleton,
      }),
    [items.length, isCookMode, isSkeleton],
  );

  const clearErrorsOnEdit = useCallback(() => {
    setValidationErr(null);
    onClearSaveError?.();
  }, [onClearSaveError]);

  const scrollToKey = useCallback((key: string) => {
    if (focusScrollTimerRef.current) {
      clearTimeout(focusScrollTimerRef.current);
    }
    focusScrollTimerRef.current = setTimeout(() => {
      const rowPos = rowOffsetsRef.current[key];
      const y = rowPos
        ? (blockOffsetsRef.current[rowPos.blockKey] ?? 0) + rowPos.y
        : blockOffsetsRef.current[key];
      if (typeof y === 'number' && Number.isFinite(y)) {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
      }
    }, 120);
  }, []);

  const toggleExpand = useCallback((localId: string) => {
    setExpandedRows((prev) => ({ ...prev, [localId]: !prev[localId] }));
  }, []);

  const handleToggleExpandAll = useCallback(() => {
    if (saving) return;
    setExpandedRows((prev) => buildNextExpandedRowsForToggleAll(itemIds, prev));
  }, [itemIds, saving]);

  const handleGramsChange = useCallback(
    (localId: string, text: string) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) => (row.localId === localId ? updateItemGrams(row, text) : row)),
      );
    },
    [clearErrorsOnEdit],
  );

  const handleStepGrams = useCallback(
    (localId: string, delta: number, minGrams = 10) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) => {
          if (row.localId !== localId) return row;
          const next = Math.max(minGrams, Math.round(row.grams + delta));
          return updateItemGrams(row, String(next));
        }),
      );
    },
    [clearErrorsOnEdit],
  );

  const handleSetPotFraction = useCallback(
    (localId: string, fraction: number) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) =>
          row.localId === localId ? updatePotItemFraction(row, fraction) : row,
        ),
      );
    },
    [clearErrorsOnEdit],
  );

  const handleStepPotPercent = useCallback(
    (localId: string, deltaPct: number) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) => {
          if (row.localId !== localId) return row;
          const curPct = Math.round((row.portionFraction ?? 0.25) * 100);
          const nextPct = Math.max(5, Math.min(100, curPct + deltaPct));
          return updatePotItemFraction(row, nextPct / 100);
        }),
      );
    },
    [clearErrorsOnEdit],
  );

  const handleFlipState = useCallback(
    (localId: string) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) => {
          if (row.localId !== localId || row.state === 'na' || row.potId) return row;
          const nextState = row.state === 'raw' ? 'cooked' : 'raw';
          return toggleItemState(row, nextState);
        }),
      );
    },
    [clearErrorsOnEdit],
  );

  const handlePickCandidate = useCallback(
    (localId: string, cand: FoodCandidate) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) =>
        prev.map((row) =>
          row.localId === localId ? selectItemCandidate(row, cand) : row,
        ),
      );
    },
    [clearErrorsOnEdit],
  );

  const handleDeleteRow = useCallback(
    (localId: string) => {
      clearErrorsOnEdit();
      setWasEdited(true);
      setItems((prev) => prev.filter((row) => row.localId !== localId));
    },
    [clearErrorsOnEdit],
  );

  const handleSaveDecomposedAsCustomFood = useCallback(
    async (dishName: string, groupRows: EditableMealItem[]) => {
      if (!onSaveCustomFood || savingCustomDish || saving) return;
      clearErrorsOnEdit();
      setSavingCustomDish(dishName);
      try {
        const foodPayload = buildCustomFoodFromDecomposedGroup(dishName, groupRows);
        await onSaveCustomFood(foodPayload);
        setSavedCustomDishes((prev) => ({ ...prev, [dishName]: true }));
      } catch (err) {
        setValidationErr(
          err instanceof Error ? err.message : 'Không lưu được món riêng.',
        );
      } finally {
        setSavingCustomDish(null);
      }
    },
    [onSaveCustomFood, savingCustomDish, saving, clearErrorsOnEdit],
  );

  const handleSubmitEvalPress = async () => {
    if (!onSubmitEval || !parseResult || evalStatus !== 'idle' || evalBusyRef.current || saving || submitGuardRef.current) return;
    evalBusyRef.current = true;
    setEvalError(null);
    setEvalStatus('submitting');
    try {
      const parsedServings =
        plannedServingsText.trim() !== ''
          ? Number(plannedServingsText.replace(',', '.'))
          : null;
      const expected: Record<string, unknown> = isCookMode
        ? {
            intent: parseResult.intent,
            pot_name: potName.trim() || parseResult.pot_name || null,
            cooking_method: parseResult.cooking_method ?? null,
            planned_servings:
              parsedServings !== null && Number.isFinite(parsedServings) && parsedServings > 0
                ? parsedServings
                : null,
            ingredients: toCommitPotIngredients(items),
            was_edited: wasEdited,
          }
        : {
            intent: parseResult.intent,
            transcript: parseResult.transcript ?? null,
            items: toCommitMealItems(items),
            was_edited: wasEdited,
          };
      await onSubmitEval(expected, { wasEdited });
      setEvalStatus('sent');
    } catch (err) {
      setEvalStatus('idle');
      setEvalError(err instanceof Error ? err.message : 'Không gửi được mẫu eval.');
    } finally {
      evalBusyRef.current = false;
    }
  };

  const handleSavePress = useCallback(() => {
    if (evalBusyRef.current) return;
    const gate = evaluateConfirmationSubmitAction({
      saving,
      syncLocked: submitGuardRef.current,
      itemCount: items.length,
    });
    if (gate.reason === 'busy') return;

    clearErrorsOnEdit();

    if (gate.reason === 'empty') {
      setValidationErr(
        isCookMode ? 'Cần ít nhất 1 nguyên liệu để tạo Nồi.' : 'Cần ít nhất 1 món để lưu.',
      );
      return;
    }

    if (isCookMode) {
      const cleanName = potName.trim();
      if (!cleanName) {
        setValidationErr('Nhập tên Nồi trước khi lưu.');
        scrollToKey('cook-meta');
        return;
      }
      const invalidRow = items.find(
        (row) => !Number.isFinite(row.grams) || row.grams <= 0,
      );
      if (invalidRow) {
        setValidationErr(`Nhập số gram > 0 cho "${invalidRow.display_name}".`);
        return;
      }
      let plannedServings: number | null = null;
      if (plannedServingsText.trim() !== '') {
        const parsedServings = Number(plannedServingsText.replace(',', '.'));
        if (!Number.isFinite(parsedServings) || parsedServings <= 0) {
          setValidationErr('Số suất dự kiến phải lớn hơn 0.');
          scrollToKey('cook-meta');
          return;
        }
        plannedServings = parsedServings;
      }

      if (!onSavePot) return;
      submitGuardRef.current = true;
      onSavePot({
        name: cleanName,
        cookingMethod: displayParse?.cooking_method ?? null,
        plannedServings,
        ingredients: toCommitPotIngredients(items),
      });
      return;
    }

    const invalidRow = items.find((row) => {
      if (row.potId) {
        return !(
          (row.portionFraction !== null && row.portionFraction > 0) ||
          row.grams > 0
        );
      }
      return !Number.isFinite(row.grams) || row.grams <= 0;
    });
    if (invalidRow) {
      setValidationErr(
        invalidRow.potId
          ? `Chọn tỷ lệ hoặc gram chín cho "${invalidRow.display_name}".`
          : `Nhập số gram > 0 cho "${invalidRow.display_name}".`,
      );
      return;
    }

    submitGuardRef.current = true;
    onSave({
      items: toCommitMealItems(items),
      transcript: displayParse?.transcript ?? null,
      wasEdited,
    });
  }, [
    saving,
    clearErrorsOnEdit,
    items,
    isCookMode,
    potName,
    plannedServingsText,
    onSavePot,
    displayParse,
    onSave,
    wasEdited,
    scrollToKey,
  ]);

  const headerLeft = useMemo(
    () => (
      <AppIcon
        name="sparkles"
        size={20}
        color={isSkeleton ? COLORS.inkMuted : COLORS.limeDeep}
      />
    ),
    [isSkeleton],
  );

  const topRightDecoration = useMemo(
    () => (
      <EditorialIllustration
        id="botanical_sprig"
        width={68}
        height={68}
        style={styles.botanicalSprig}
      />
    ),
    [],
  );

  const question = displayParse?.questions?.[0];
  const activeError = validationErr ?? saveError ?? null;
  const primaryDisabled = saving || evalStatus === 'submitting' || items.length === 0;

  const footerNode = useMemo(() => {
    if (isSkeleton) return null;

    return (
      <View style={styles.footerWrap}>
        {activeError ? (
          <StatusBanner variant="error" message={activeError} />
        ) : null}

        {items.length > 0 ? (
          <ConfirmationNutritionSummary totals={totals} compact={keyboardOpen} />
        ) : null}

        <PrimaryButton
          label={headerCopy.primaryCtaLabel}
          variant="primary"
          size="lg"
          pill
          loading={saving}
          disabled={primaryDisabled}
          leftAdornment={
            <AppIcon
              name="check"
              size={18}
              color={primaryDisabled ? COLORS.disabledInk : COLORS.inkOnForest}
            />
          }
          onPress={handleSavePress}
        />

        {expandAllState.visible ? (
          <PrimaryButton
            label={expandAllState.label}
            variant="secondary"
            size="md"
            pill
            disabled={saving}
            leftAdornment={
              <AppIcon
                name="sliders"
                size={16}
                color={saving ? COLORS.disabledInk : COLORS.ink}
              />
            }
            onPress={handleToggleExpandAll}
          />
        ) : null}
      </View>
    );
  }, [
    isSkeleton,
    activeError,
    items.length,
    totals,
    keyboardOpen,
    headerCopy.primaryCtaLabel,
    saving,
    primaryDisabled,
    handleSavePress,
    expandAllState.visible,
    expandAllState.label,
    handleToggleExpandAll,
  ]);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={() => { if (!evalBusyRef.current) onCancel(); }}
      onDismissed={handleSheetDismissed}
      busy={saving || evalStatus === 'submitting'}
      dismissable={!saving && evalStatus !== 'submitting'}
      title={headerCopy.title}
      subtitle={headerCopy.subtitle}
      headerLeft={headerLeft}
      showCloseButton
      topRightDecoration={topRightDecoration}
      scrollable={false}
      maxHeight="88%"
      contentStyle={styles.sheetBody}
      footer={footerNode}
    >
      {isSkeleton ? (
        <View style={styles.skeletonWrap}>
          <Animated.View style={[styles.skeletonTranscript, { opacity: pulseAnim }]} />
          <SurfaceCard variant="default" padding="md" style={styles.skeletonCardBox}>
            <View style={styles.skeletonRow}>
              <Animated.View style={[styles.skeletonCircle, { opacity: pulseAnim }]} />
              <View style={styles.skeletonLines}>
                <Animated.View style={[styles.skeletonLineWide, { opacity: pulseAnim }]} />
                <Animated.View style={[styles.skeletonLineShort, { opacity: pulseAnim }]} />
              </View>
            </View>
            <View style={styles.skeletonDivider} />
            <View style={styles.skeletonRow}>
              <Animated.View style={[styles.skeletonCircle, { opacity: pulseAnim }]} />
              <View style={styles.skeletonLines}>
                <Animated.View style={[styles.skeletonLineWide, { opacity: pulseAnim }]} />
                <Animated.View style={[styles.skeletonLineShort, { opacity: pulseAnim }]} />
              </View>
            </View>
          </SurfaceCard>
          <Animated.View style={[styles.skeletonSummary, { opacity: pulseAnim }]} />
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Nhãn ngữ cảnh thực (Nấu mẻ / Ăn từ Nồi) & bản chép lời thật */}
          {headerCopy.modeTag || displayParse?.transcript ? (
            <View style={styles.contextBlock}>
              {headerCopy.modeTag ? (
                <View style={styles.modeTag}>
                  <Text
                    style={styles.modeTagText}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                  >
                    {headerCopy.modeTag}
                  </Text>
                </View>
              ) : null}

              {displayParse?.transcript ? (
                <View style={styles.transcriptBox}>
                  <Text
                    style={styles.transcriptText}
                    numberOfLines={3}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
                  >
                    “{displayParse.transcript}”
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Ô tên Nồi & số suất dự kiến khi ở chế độ Nấu Nồi */}
          {isCookMode ? (
            <View
              style={styles.potMetaRow}
              onLayout={(e) => {
                blockOffsetsRef.current['cook-meta'] = e.nativeEvent.layout.y;
              }}
            >
              <TextInput
                style={[styles.potNameInput, saving && styles.inputDisabled]}
                value={potName}
                onChangeText={(t) => {
                  setPotName(t);
                  clearErrorsOnEdit();
                }}
                onFocus={() => scrollToKey('cook-meta')}
                editable={!saving}
                placeholder="Tên Nồi (vd: Thịt ba chỉ kho trứng)"
                placeholderTextColor={COLORS.inkSubtle}
                accessibilityLabel="Tên Nồi"
                maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
              />
              <TextInput
                style={[
                  styles.servingsInput,
                  TABULAR_NUMS,
                  saving && styles.inputDisabled,
                ]}
                value={plannedServingsText}
                onChangeText={(t) => {
                  setPlannedServingsText(t);
                  clearErrorsOnEdit();
                }}
                onFocus={() => scrollToKey('cook-meta')}
                editable={!saving}
                placeholder="Số suất"
                placeholderTextColor={COLORS.inkSubtle}
                keyboardType="decimal-pad"
                accessibilityLabel="Số suất dự kiến"
                maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
              />
            </View>
          ) : null}

          {/* Tối đa 1 câu hỏi làm rõ khi độ tự tin thấp */}
          {question ? <StatusBanner variant="info" message={question} /> : null}

          {/* V02 — Nhãn đếm số lượng thực phẩm / nguyên liệu gọn nhẹ ngay trước danh sách */}
          {itemCountLabel ? (
            <Text
              style={styles.listCountLabel}
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              {itemCountLabel}
            </Text>
          ) : null}

          {/* Danh sách món ăn / nhóm phân rã */}
          {displayBlocks.length === 0 ? (
            <EmptyStateCard
              illustration={<CategoryIllustration category="meal" size={56} />}
              title={isCookMode ? 'Chưa có nguyên liệu nào' : 'Chưa nhận diện được món ăn'}
              description="Bạn có thể đóng thẻ này để nói hoặc nhập lại chi tiết hơn."
            />
          ) : (
            displayBlocks.map((block, blockIdx) => {
              if (block.kind === 'single_group') {
                const blockKey = `group-${blockIdx}-${block.rows[0]?.localId ?? 'empty'}`;
                return (
                  <View
                    key={blockKey}
                    onLayout={(e) => {
                      blockOffsetsRef.current[blockKey] = e.nativeEvent.layout.y;
                    }}
                  >
                    <SurfaceCard
                      variant="default"
                      padding="none"
                      radius="card"
                      style={styles.itemsCard}
                    >
                      {block.rows.map((row, rowIdx) => (
                        <View
                          key={row.localId}
                          onLayout={(e) => {
                            rowOffsetsRef.current[row.localId] = {
                              blockKey,
                              y: e.nativeEvent.layout.y,
                            };
                          }}
                        >
                          <ConfirmationItemRow
                            row={row}
                            expanded={Boolean(expandedRows[row.localId])}
                            disabled={saving}
                            showTopDivider={rowIdx > 0}
                            onToggleExpand={toggleExpand}
                            onGramsChange={handleGramsChange}
                            onStepGrams={handleStepGrams}
                            onSetPotFraction={handleSetPotFraction}
                            onStepPotPercent={handleStepPotPercent}
                            onFlipState={handleFlipState}
                            onPickCandidate={handlePickCandidate}
                            onDelete={handleDeleteRow}
                            onInputFocus={scrollToKey}
                          />
                        </View>
                      ))}
                    </SurfaceCard>
                  </View>
                );
              }

              const blockKey = `decomp-${block.dishName}`;
              const groupTotals = sumNutrition(block.rows.map((r) => r.nutrition));
              const isSavingThis = savingCustomDish === block.dishName;
              const isSavedThis = Boolean(savedCustomDishes[block.dishName]);

              return (
                <View
                  key={blockKey}
                  onLayout={(e) => {
                    blockOffsetsRef.current[blockKey] = e.nativeEvent.layout.y;
                  }}
                >
                  <SurfaceCard
                    variant="default"
                    padding="none"
                    radius="card"
                    style={styles.decompCard}
                  >
                    <View style={styles.decompHeader}>
                      <View style={styles.decompTitleWrap}>
                        <Text
                          style={styles.decompTitle}
                          numberOfLines={1}
                          maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                        >
                          Phân rã: {block.dishName}
                        </Text>
                        <Text
                          style={[styles.decompKcal, TABULAR_NUMS]}
                          numberOfLines={1}
                          maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                        >
                          {formatViNumber(groupTotals.kcal)} kcal
                        </Text>
                      </View>

                      {onSaveCustomFood ? (
                        <Pressable
                          style={({ pressed }) => [
                            styles.customFoodBtn,
                            isSavedThis && styles.customFoodBtnSaved,
                            pressed &&
                              !isSavingThis &&
                              !isSavedThis &&
                              !saving &&
                              styles.customFoodBtnPressed,
                          ]}
                          disabled={isSavingThis || isSavedThis || saving}
                          hitSlop={6}
                          onPress={() =>
                            void handleSaveDecomposedAsCustomFood(
                              block.dishName,
                              block.rows,
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={
                            isSavedThis
                              ? `Đã lưu ${block.dishName} làm món riêng`
                              : `Lưu ${block.dishName} làm món riêng`
                          }
                        >
                          {isSavingThis ? (
                            <ActivityIndicator size="small" color={COLORS.forest} />
                          ) : (
                            <Text
                              style={[
                                styles.customFoodBtnText,
                                isSavedThis && styles.customFoodBtnTextSaved,
                              ]}
                              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                            >
                              {isSavedThis ? '✓ Đã lưu riêng' : '+ Món riêng'}
                            </Text>
                          )}
                        </Pressable>
                      ) : null}
                    </View>

                    {block.rows.map((row, rowIdx) => (
                      <View
                        key={row.localId}
                        onLayout={(e) => {
                          rowOffsetsRef.current[row.localId] = {
                            blockKey,
                            y: e.nativeEvent.layout.y,
                          };
                        }}
                      >
                        <ConfirmationItemRow
                          row={row}
                          expanded={Boolean(expandedRows[row.localId])}
                          disabled={saving}
                          showTopDivider={rowIdx > 0}
                          onToggleExpand={toggleExpand}
                          onGramsChange={handleGramsChange}
                          onStepGrams={handleStepGrams}
                          onSetPotFraction={handleSetPotFraction}
                          onStepPotPercent={handleStepPotPercent}
                          onFlipState={handleFlipState}
                          onPickCandidate={handlePickCandidate}
                          onDelete={handleDeleteRow}
                          onInputFocus={scrollToKey}
                        />
                      </View>
                    ))}
                  </SurfaceCard>
                </View>
              );
            })
          )}
          {/* Nút opt-in "Đưa vào bộ eval" (tuyệt đối không tự gửi media) */}
          {onSubmitEval && visible && parseResult && items.length > 0 ? (
            <View style={styles.evalWrap}>
              <Pressable
                style={({ pressed }) => [
                  styles.evalBtn,
                  evalStatus === 'sent' && styles.evalBtnSent,
                  pressed && evalStatus === 'idle' && styles.evalBtnPressed,
                ]}
                accessibilityRole="button"
                disabled={evalStatus !== 'idle' || saving}
                onPress={() => void handleSubmitEvalPress()}
              >
                {evalStatus === 'submitting' ? (
                  <ActivityIndicator size="small" color={COLORS.inkSecondary} />
                ) : (
                  <Text
                    style={[
                      styles.evalBtnText,
                      evalStatus === 'sent' && styles.evalBtnTextSent,
                    ]}
                  >
                    {evalStatus === 'sent'
                      ? '✓ Đã gửi vào bộ eval'
                      : 'Đưa vào bộ eval'}
                  </Text>
                )}
              </Pressable>
              {evalError ? (
                <Text style={styles.evalErrText} numberOfLines={2}>
                  {evalError}
                </Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  evalWrap: {
    gap: 4,
    alignItems: 'center',
  },
  evalBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  evalBtnSent: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brandBorder,
  },
  evalBtnPressed: {
    opacity: 0.78,
  },
  evalBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  evalBtnTextSent: {
    color: COLORS.brandDark,
  },
  evalErrText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.danger,
    textAlign: 'center',
  },

  sheetBody: {
    flexShrink: 1,
    gap: 0,
  },
  botanicalSprig: {
    opacity: 0.84,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: SPACE.md,
    paddingBottom: SPACE.xs,
  },
  contextBlock: {
    gap: SPACE.sm,
  },
  modeTag: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.sageSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  modeTagText: {
    fontSize: 11.5,
    fontWeight: '800',
    lineHeight: 16,
    color: COLORS.forest,
  },
  transcriptBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm + 1,
  },
  transcriptText: {
    fontSize: 13.5,
    fontStyle: 'italic',
    lineHeight: 19,
    color: COLORS.inkSecondary,
  },
  potMetaRow: {
    flexDirection: 'row',
    gap: SPACE.sm,
  },
  potNameInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: SPACE.md,
    minHeight: TOUCH_TARGET.min,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  servingsInput: {
    width: 88,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: SPACE.sm + 2,
    minHeight: TOUCH_TARGET.min,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  inputDisabled: {
    opacity: 0.55,
  },
  listCountLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: COLORS.inkMuted,
    paddingHorizontal: 2,
    marginBottom: -4,
  },
  itemsCard: {
    overflow: 'hidden',
  },
  decompCard: {
    overflow: 'hidden',
    borderColor: COLORS.sageBorder,
  },
  decompHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.sageSoft,
    borderBottomWidth: BORDER_WIDTH.hairline,
    borderBottomColor: COLORS.sageBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: SPACE.sm,
  },
  decompTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  decompTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 18,
    color: COLORS.forest,
  },
  decompKcal: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    color: COLORS.inkSecondary,
  },
  customFoodBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.forest,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACE.md,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  customFoodBtnSaved: {
    backgroundColor: COLORS.forest,
    borderColor: COLORS.forest,
  },
  customFoodBtnPressed: {
    opacity: 0.82,
  },
  customFoodBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    lineHeight: 15,
    color: COLORS.forest,
  },
  customFoodBtnTextSaved: {
    color: COLORS.inkOnForest,
  },
  footerWrap: {
    gap: SPACE.sm + 2,
  },
  skeletonWrap: {
    gap: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  skeletonTranscript: {
    height: 40,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonCardBox: {
    gap: SPACE.md,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  skeletonCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonLines: {
    flex: 1,
    gap: SPACE.sm,
  },
  skeletonLineWide: {
    height: 16,
    width: '72%',
    borderRadius: RADII.chip,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonLineShort: {
    height: 12,
    width: '46%',
    borderRadius: RADII.chip,
    backgroundColor: COLORS.surfaceSubtle,
  },
  skeletonDivider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  skeletonSummary: {
    height: 92,
    borderRadius: RADII.card,
    backgroundColor: COLORS.surfaceSubtle,
  },
});

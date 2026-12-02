import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  formatPotFractionLabel,
  selectItemCandidate,
  toCommitMealItems,
  toCommitPotIngredients,
  toggleItemState,
  updateItemGrams,
  updatePotItemFraction,
  type EditableMealItem,
} from '../lib/confirmation';
import { COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';

export interface SavePotSubmitPayload {
  name: string;
  cookingMethod: CookingMethod | null;
  plannedServings: number | null;
  ingredients: CommitPotIngredientInput[];
}

interface ConfirmationCardProps {
  visible: boolean;
  loading?: boolean;
  inputKind?: 'text' | 'audio';
  parseResult: ParseResponse | null;
  activePots?: ReadonlyArray<PotWithIngredients>;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => void;
  onSavePot?: (payload: SavePotSubmitPayload) => void;
  onSaveCustomFood?: (food: CommitCustomFoodInput) => Promise<void>;
  onSubmitEval?: (
    expected: Record<string, unknown>,
    meta: { wasEdited: boolean },
  ) => Promise<void>;
}

type DisplayBlock =
  | { kind: 'single'; row: EditableMealItem }
  | { kind: 'decomposed_group'; dishName: string; rows: EditableMealItem[] };

const POT_QUICK_FRACTIONS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '1/2', value: 0.5 },
  { label: '1/3', value: 1 / 3 },
  { label: '1/4', value: 0.25 },
];

const EMPTY_ACTIVE_POTS: ReadonlyArray<PotWithIngredients> = [];

export function ConfirmationCard({
  visible,
  loading = false,
  inputKind = 'text',
  parseResult,
  activePots = EMPTY_ACTIVE_POTS,
  saving,
  onCancel,
  onSave,
  onSavePot,
  onSaveCustomFood,
  onSubmitEval,
}: ConfirmationCardProps) {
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

  // Trạng thái nút chủ động "Đưa vào bộ eval" (chống gửi trùng trên cùng 1 thẻ)
  const [evalStatus, setEvalStatus] = useState<'idle' | 'submitting' | 'sent'>('idle');
  const [evalError, setEvalError] = useState<string | null>(null);

  const keyboardHeight = useKeyboardHeight();
  const pulseAnim = useRef(new Animated.Value(0.45)).current;

  const isSkeleton = loading && !parseResult;
  const isCookMode = parseResult?.intent === 'cook';

  const activePotsById = useMemo(() => {
    const map = new Map<string, PotWithIngredients>();
    for (const p of activePots) {
      map.set(p.id, p);
    }
    return map;
  }, [activePots]);

  useEffect(() => {
    if (!isSkeleton) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isSkeleton, pulseAnim]);

  useEffect(() => {
    if (parseResult) {
      const built = buildEditableItemsFromParse(parseResult.items, activePotsById);
      setItems(built);
      setWasEdited(false);
      setValidationErr(null);
      setSavedCustomDishes({});
      setSavingCustomDish(null);
      setEvalStatus('idle');
      setEvalError(null);

      setPotName(parseResult.pot_name ?? '');
      setPlannedServingsText(
        parseResult.planned_servings ? String(parseResult.planned_servings) : '',
      );

      // Chỉ mở sẵn ngăn chỉnh cho món khớp mờ hoặc AI ước tính (progressive disclosure)
      const autoExpand: Record<string, boolean> = {};
      for (const row of built) {
        if (
          row.flags.includes('low_confidence') ||
          row.flags.includes('ai_estimate')
        ) {
          autoExpand[row.localId] = true;
        }
      }
      setExpandedRows(autoExpand);
    } else {
      setItems([]);
      setWasEdited(false);
      setExpandedRows({});
      setValidationErr(null);
      setPotName('');
      setPlannedServingsText('');
      setSavedCustomDishes({});
      setSavingCustomDish(null);
      setEvalStatus('idle');
      setEvalError(null);
    }
  }, [parseResult, activePotsById]);

  const totals = useMemo(
    () => sumNutrition(items.map((it) => it.nutrition)),
    [items],
  );

  const hasPotItem = useMemo(
    () => items.some((it) => it.potId !== null),
    [items],
  );

  // Gom nhóm các dòng phân rã (decomposed_from) để hiển thị thành bảng nhóm trực quan
  const displayBlocks = useMemo<DisplayBlock[]>(() => {
    const blocks: DisplayBlock[] = [];
    const groupByDish = new Map<string, Extract<DisplayBlock, { kind: 'decomposed_group' }>>();

    for (const row of items) {
      const dish = row.flags.includes('decomposed') ? row.decomposedFrom : null;
      if (dish) {
        const key = dish.trim().toLowerCase();
        let group = groupByDish.get(key);
        if (!group) {
          group = { kind: 'decomposed_group', dishName: dish, rows: [] };
          groupByDish.set(key, group);
          blocks.push(group);
        }
        group.rows.push(row);
      } else {
        blocks.push({ kind: 'single', row });
      }
    }
    return blocks;
  }, [items]);

  const toggleExpand = (localId: string) => {
    setExpandedRows((prev) => ({ ...prev, [localId]: !prev[localId] }));
  };

  const handleGramsChange = (localId: string, text: string) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => (row.localId === localId ? updateItemGrams(row, text) : row)),
    );
  };

  const handleStepGrams = (localId: string, delta: number, minGrams = 10) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const next = Math.max(minGrams, Math.round(row.grams + delta));
        return updateItemGrams(row, String(next));
      }),
    );
  };

  const handleSetPotFraction = (localId: string, fraction: number) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) =>
        row.localId === localId ? updatePotItemFraction(row, fraction) : row,
      ),
    );
  };

  const handleStepPotPercent = (localId: string, deltaPct: number) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const curPct = Math.round((row.portionFraction ?? 0.25) * 100);
        const nextPct = Math.max(5, Math.min(100, curPct + deltaPct));
        return updatePotItemFraction(row, nextPct / 100);
      }),
    );
  };

  const handleFlipState = (localId: string) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId || row.state === 'na' || row.potId) return row;
        const nextState = row.state === 'raw' ? 'cooked' : 'raw';
        return toggleItemState(row, nextState);
      }),
    );
  };

  const handlePickCandidate = (localId: string, cand: FoodCandidate) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) =>
        row.localId === localId ? selectItemCandidate(row, cand) : row,
      ),
    );
  };

  const handleDeleteRow = (localId: string) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) => prev.filter((row) => row.localId !== localId));
  };

  const handleSaveDecomposedAsCustomFood = async (
    dishName: string,
    groupRows: EditableMealItem[],
  ) => {
    if (!onSaveCustomFood || savingCustomDish) return;
    setValidationErr(null);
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
  };

  const handleSubmitEvalPress = async () => {
    if (!onSubmitEval || !parseResult || evalStatus !== 'idle') return;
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
    }
  };

  const handleSavePress = () => {
    if (items.length === 0) {
      setValidationErr(
        isCookMode ? 'Cần ít nhất 1 nguyên liệu để tạo Nồi.' : 'Cần ít nhất 1 món để lưu.',
      );
      return;
    }

    if (isCookMode) {
      const cleanName = potName.trim();
      if (!cleanName) {
        setValidationErr('Nhập tên Nồi trước khi lưu.');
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
          return;
        }
        plannedServings = parsedServings;
      }

      onSavePot?.({
        name: cleanName,
        cookingMethod: parseResult?.cooking_method ?? null,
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

    onSave({
      items: toCommitMealItems(items),
      transcript: parseResult?.transcript ?? null,
      wasEdited,
    });
  };

  const renderItemRow = (row: EditableMealItem, insideGroup = false) => {
    const isPotRow = row.potId !== null;
    const isOilRow = row.isOilSuggestion;
    const isAiEstimate =
      !isPotRow &&
      (row.source === 'ai_estimate' || row.flags.includes('ai_estimate'));
    const isLowConf = row.flags.includes('low_confidence');
    const selectedCandidate =
      !isPotRow && row.selectedFoodId
        ? row.candidates.find((c) => c.food_id === row.selectedFoodId)
        : undefined;
    const showPantryBadge =
      !isPotRow &&
      !isOilRow &&
      (Boolean(selectedCandidate?.in_pantry) ||
        row.candidates.slice(0, 3).some((c) => c.in_pantry));
    const expanded = Boolean(expandedRows[row.localId]);

    const stepDelta = isOilRow ? 5 : 50;
    const minStep = isOilRow ? 1 : 10;

    let portionSummary = `${Math.round(row.grams)}g`;
    if (isPotRow) {
      if (row.grams > 0 && row.potTotalCookedGrams) {
        portionSummary = `${Math.round(row.grams)}g / ${Math.round(row.potTotalCookedGrams)}g (${Math.round((row.portionFraction ?? 0) * 100)}%)`;
      } else if (row.portionFraction) {
        portionSummary = formatPotFractionLabel(row.portionFraction);
      }
    }

    return (
      <View
        key={row.localId}
        style={[
          insideGroup ? styles.groupItemCard : styles.itemCard,
          isAiEstimate && styles.itemCardAmber,
          isOilRow && styles.itemCardOil,
        ]}
      >
        {/* Mặt gọn mặc định */}
        <Pressable
          style={styles.itemSummary}
          onPress={() => toggleExpand(row.localId)}
        >
          <View style={styles.itemTopRow}>
            <View style={styles.itemTitleRow}>
              <Text style={styles.itemName} numberOfLines={1}>
                {row.display_name}
              </Text>
              {isPotRow ? (
                <View style={styles.potBadge}>
                  <Text style={styles.potBadgeText}>Từ Nồi</Text>
                </View>
              ) : isOilRow ? (
                <View style={styles.oilBadge}>
                  <Text style={styles.oilBadgeText}>Dầu gợi ý</Text>
                </View>
              ) : row.state !== 'na' ? (
                <Pressable
                  style={[
                    styles.statePill,
                    row.state === 'raw'
                      ? styles.statePillRaw
                      : styles.statePillCooked,
                  ]}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleFlipState(row.localId);
                  }}
                >
                  <Text
                    style={[
                      styles.statePillText,
                      row.state === 'raw'
                        ? styles.statePillTextRaw
                        : styles.statePillTextCooked,
                    ]}
                  >
                    {row.state === 'raw' ? 'Sống ⇄' : 'Chín ⇄'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={[styles.itemKcal, TABULAR_NUMS]}>
              {Math.round(row.nutrition.kcal)}
            </Text>
          </View>

          <View style={styles.itemBottomRow}>
            <Text style={[styles.itemMeta, TABULAR_NUMS]} numberOfLines={1}>
              {portionSummary} · Đạm {row.nutrition.protein_g}g · TB{' '}
              {row.nutrition.carb_g}g · Béo {row.nutrition.fat_g}g
            </Text>
            <View style={styles.quickActionLinks}>
              {isOilRow && !expanded ? (
                <Pressable
                  hitSlop={8}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleDeleteRow(row.localId);
                  }}
                >
                  <Text style={styles.removeOilLink}>Bỏ</Text>
                </Pressable>
              ) : null}
              <Text style={styles.editLink}>{expanded ? 'Xong' : 'Sửa'}</Text>
            </View>
          </View>

          {(showPantryBadge || isAiEstimate || isLowConf) ? (
            <View style={styles.flagRow}>
              {showPantryBadge ? (
                <View style={styles.pantryPill}>
                  <Text style={styles.pantryPillText}>Trong Tủ đồ</Text>
                </View>
              ) : null}
              {isAiEstimate ? (
                <View style={styles.aiPill}>
                  <Text style={styles.aiPillText}>✦ AI ước tính</Text>
                </View>
              ) : null}
              {isLowConf && !isAiEstimate ? (
                <View style={styles.lowConfPill}>
                  <Text style={styles.lowConfPillText}>
                    {isPotRow ? 'Chọn lại phần nồi' : 'Chọn lại món'}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </Pressable>

        {/* Ngăn chỉnh mở rộng */}
        {expanded ? (
          <View style={styles.drawer}>
            {isPotRow ? (
              <View style={styles.potDrawer}>
                {/* Chọn nhanh tỷ lệ phần Nồi */}
                <View style={styles.potChipRow}>
                  {POT_QUICK_FRACTIONS.map((opt) => {
                    const selected =
                      row.portionFraction !== null &&
                      Math.abs(row.portionFraction - opt.value) < 0.01;
                    return (
                      <Pressable
                        key={opt.label}
                        style={[
                          styles.candChip,
                          selected && styles.candChipSelected,
                        ]}
                        onPress={() => handleSetPotFraction(row.localId, opt.value)}
                      >
                        <Text
                          style={[
                            styles.candChipText,
                            selected && styles.candChipTextSelected,
                          ]}
                        >
                          {opt.label} nồi
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    style={styles.stepBtnSmall}
                    onPress={() => handleStepPotPercent(row.localId, -5)}
                  >
                    <Text style={styles.stepBtnText}>−5%</Text>
                  </Pressable>
                  <Pressable
                    style={styles.stepBtnSmall}
                    onPress={() => handleStepPotPercent(row.localId, 5)}
                  >
                    <Text style={styles.stepBtnText}>+5%</Text>
                  </Pressable>
                </View>

                {/* Nếu Nồi có tổng gram chín -> cho chỉnh trực tiếp theo gram chín */}
                <View style={styles.drawerRow}>
                  {row.potTotalCookedGrams && row.potTotalCookedGrams > 0 ? (
                    <View style={styles.stepper}>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() => handleStepGrams(row.localId, -50, 10)}
                      >
                        <Text style={styles.stepBtnText}>−50</Text>
                      </Pressable>
                      <View style={styles.gramInputWrap}>
                        <TextInput
                          style={[styles.gramInput, TABULAR_NUMS]}
                          value={row.gramsText}
                          onChangeText={(t) => handleGramsChange(row.localId, t)}
                          keyboardType="decimal-pad"
                          selectTextOnFocus
                        />
                        <Text style={styles.gramUnit}>g</Text>
                      </View>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() => handleStepGrams(row.localId, 50, 10)}
                      >
                        <Text style={styles.stepBtnText}>+50</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={[styles.potPctLabel, TABULAR_NUMS]}>
                      Đang chọn {Math.round((row.portionFraction ?? 0) * 100)}% nồi
                    </Text>
                  )}

                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() => handleDeleteRow(row.localId)}
                  >
                    <Text style={styles.deleteBtnText}>Xóa</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <View style={styles.drawerRow}>
                  <View style={styles.stepper}>
                    <Pressable
                      style={styles.stepBtn}
                      onPress={() =>
                        handleStepGrams(row.localId, -stepDelta, minStep)
                      }
                    >
                      <Text style={styles.stepBtnText}>−{stepDelta}</Text>
                    </Pressable>
                    <View style={styles.gramInputWrap}>
                      <TextInput
                        style={[styles.gramInput, TABULAR_NUMS]}
                        value={row.gramsText}
                        onChangeText={(t) => handleGramsChange(row.localId, t)}
                        keyboardType="decimal-pad"
                        selectTextOnFocus
                      />
                      <Text style={styles.gramUnit}>g</Text>
                    </View>
                    <Pressable
                      style={styles.stepBtn}
                      onPress={() =>
                        handleStepGrams(row.localId, stepDelta, minStep)
                      }
                    >
                      <Text style={styles.stepBtnText}>+{stepDelta}</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    style={styles.deleteBtn}
                    onPress={() => handleDeleteRow(row.localId)}
                  >
                    <Text style={styles.deleteBtnText}>Xóa</Text>
                  </Pressable>
                </View>

                {row.candidates.length > 1 || isAiEstimate ? (
                  <View style={styles.candWrap}>
                    {row.candidates.slice(0, 3).map((cand) => {
                      const selected = cand.food_id === row.selectedFoodId;
                      return (
                        <Pressable
                          key={cand.food_id}
                          style={[
                            styles.candChip,
                            selected && styles.candChipSelected,
                          ]}
                          onPress={() => handlePickCandidate(row.localId, cand)}
                        >
                          <Text
                            style={[
                              styles.candChipText,
                              selected && styles.candChipTextSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {cand.name_vi} · {cand.per_100g.kcal}
                            {cand.in_pantry ? ' · Trong Tủ đồ' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : null}
      </View>
    );
  };

  const question = parseResult?.questions?.[0];

  const headerTitle = isSkeleton
    ? inputKind === 'audio'
      ? 'Đang nghe & phân tích...'
      : 'Đang phân tích...'
    : isCookMode
      ? 'Tạo Nồi mới'
      : 'Xác nhận bữa ăn';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={saving ? undefined : onCancel}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          Platform.OS === 'android' && keyboardHeight > 0 && { paddingBottom: keyboardHeight },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header tối giản */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.title}>{headerTitle}</Text>
              {!isSkeleton && isCookMode ? (
                <View style={styles.modeTag}>
                  <Text style={styles.modeTagText}>Nấu mẻ</Text>
                </View>
              ) : !isSkeleton && hasPotItem ? (
                <View style={styles.modeTag}>
                  <Text style={styles.modeTagText}>Ăn từ Nồi</Text>
                </View>
              ) : null}
            </View>
            <Pressable
              style={styles.closeBtn}
              disabled={saving}
              onPress={onCancel}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {isSkeleton ? (
            <View style={styles.skeletonWrap}>
              <Animated.View style={[styles.skeletonBar, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skeletonCard, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skeletonCard, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skeletonCardShort, { opacity: pulseAnim }]} />
            </View>
          ) : (
            <>
              {parseResult?.transcript ? (
                <View style={styles.transcriptBox}>
                  <Text style={styles.transcriptText} numberOfLines={2}>
                    “{parseResult.transcript}”
                  </Text>
                </View>
              ) : null}

              {/* Thanh tổng macro sống */}
              <View style={styles.totalBar}>
                <Text style={[styles.totalKcal, TABULAR_NUMS]}>
                  {formatViNumber(totals.kcal)} kcal
                </Text>
                <View style={styles.totalPills}>
                  <Text style={[styles.macroChip, styles.proteinChip, TABULAR_NUMS]}>
                    Đạm {Math.round(totals.protein_g)}g
                  </Text>
                  <Text style={[styles.macroChip, styles.carbChip, TABULAR_NUMS]}>
                    TB {Math.round(totals.carb_g)}g
                  </Text>
                  <Text style={[styles.macroChip, styles.fatChip, TABULAR_NUMS]}>
                    Béo {Math.round(totals.fat_g)}g
                  </Text>
                </View>
              </View>

              {/* Ô tên Nồi & số suất dự kiến khi ở chế độ Nấu Nồi */}
              {isCookMode ? (
                <View style={styles.potMetaRow}>
                  <TextInput
                    style={styles.potNameInput}
                    value={potName}
                    onChangeText={(t) => {
                      setPotName(t);
                      setValidationErr(null);
                    }}
                    placeholder="Tên Nồi (vd: Thịt ba chỉ kho trứng)"
                    placeholderTextColor={COLORS.inkSubtle}
                  />
                  <TextInput
                    style={[styles.servingsInput, TABULAR_NUMS]}
                    value={plannedServingsText}
                    onChangeText={(t) => {
                      setPlannedServingsText(t);
                      setValidationErr(null);
                    }}
                    placeholder="Số suất"
                    placeholderTextColor={COLORS.inkSubtle}
                    keyboardType="decimal-pad"
                  />
                </View>
              ) : null}

              {question ? (
                <View style={styles.questionBox}>
                  <Text style={styles.questionText}>{question}</Text>
                </View>
              ) : null}

              {validationErr ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{validationErr}</Text>
                </View>
              ) : null}

              {/* Danh sách món / nhóm phân rã */}
              <ScrollView
                style={styles.listScroll}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
              >
                {displayBlocks.length === 0 ? (
                  <Text style={styles.emptyText}>Chưa nhận diện được món ăn</Text>
                ) : (
                  displayBlocks.map((block) => {
                    if (block.kind === 'single') {
                      return renderItemRow(block.row, false);
                    }

                    const groupTotals = sumNutrition(
                      block.rows.map((r) => r.nutrition),
                    );
                    const isSavingThis = savingCustomDish === block.dishName;
                    const isSavedThis = Boolean(savedCustomDishes[block.dishName]);

                    return (
                      <View
                        key={`decomp-${block.dishName}`}
                        style={styles.decompGroup}
                      >
                        <View style={styles.decompHeader}>
                          <View style={styles.decompTitleWrap}>
                            <Text style={styles.decompTitle} numberOfLines={1}>
                              Phân rã: {block.dishName}
                            </Text>
                            <Text style={[styles.decompKcal, TABULAR_NUMS]}>
                              {formatViNumber(groupTotals.kcal)} kcal
                            </Text>
                          </View>
                          {onSaveCustomFood ? (
                            <Pressable
                              style={[
                                styles.customFoodBtn,
                                isSavedThis && styles.customFoodBtnSaved,
                              ]}
                              disabled={isSavingThis || isSavedThis || saving}
                              onPress={() =>
                                void handleSaveDecomposedAsCustomFood(
                                  block.dishName,
                                  block.rows,
                                )
                              }
                            >
                              {isSavingThis ? (
                                <ActivityIndicator size="small" color={COLORS.brandDark} />
                              ) : (
                                <Text
                                  style={[
                                    styles.customFoodBtnText,
                                    isSavedThis && styles.customFoodBtnTextSaved,
                                  ]}
                                >
                                  {isSavedThis ? '✓ Đã lưu riêng' : '+ Món riêng'}
                                </Text>
                              )}
                            </Pressable>
                          ) : null}
                        </View>

                        <View style={styles.decompItemsWrap}>
                          {block.rows.map((r) => renderItemRow(r, true))}
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>

              {/* Nút opt-in "Đưa vào bộ eval" (tuyệt đối không tự gửi media) */}
              {onSubmitEval && parseResult ? (
                <View style={styles.evalWrap}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.evalBtn,
                      evalStatus === 'sent' && styles.evalBtnSent,
                      pressed && evalStatus === 'idle' && styles.evalBtnPressed,
                    ]}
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

              {/* 1 nút hành động chính to rõ ngay tầm ngón cái */}
              <Pressable
                style={({ pressed }) => [
                  styles.saveBtn,
                  (saving || items.length === 0) && styles.saveBtnDisabled,
                  pressed && !saving && items.length > 0 && styles.saveBtnPressed,
                ]}
                disabled={saving || items.length === 0}
                onPress={handleSavePress}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {isCookMode ? 'Lưu Nồi mới' : 'Lưu bữa ăn'}
                  </Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    maxHeight: '88%',
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'android' ? 18 : 26,
    gap: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.ink,
  },
  modeTag: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  modeTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  transcriptBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  transcriptText: {
    fontSize: 13,
    fontStyle: 'italic',
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
  skeletonWrap: {
    gap: 10,
    paddingVertical: 6,
    paddingBottom: 14,
  },
  skeletonBar: {
    height: 44,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skeletonCard: {
    height: 68,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skeletonCardShort: {
    height: 52,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  totalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalKcal: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  totalPills: {
    flexDirection: 'row',
    gap: 6,
  },
  macroChip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  proteinChip: {
    backgroundColor: COLORS.proteinSoft,
    color: COLORS.protein,
  },
  carbChip: {
    backgroundColor: COLORS.carbSoft,
    color: COLORS.carb,
  },
  fatChip: {
    backgroundColor: COLORS.fatSoft,
    color: COLORS.fat,
  },
  potMetaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  potNameInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  servingsInput: {
    width: 84,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    minHeight: 42,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  questionBox: {
    backgroundColor: COLORS.proteinSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  questionText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.protein,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: 4,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.inkSubtle,
    fontSize: 13,
    paddingVertical: 20,
  },
  decompGroup: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    overflow: 'hidden',
  },
  decompHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  decompTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  decompTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.brandDark,
    flexShrink: 1,
  },
  decompKcal: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  customFoodBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.brand,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minHeight: 30,
    justifyContent: 'center',
  },
  customFoodBtnSaved: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  customFoodBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  customFoodBtnTextSaved: {
    color: '#FFFFFF',
  },
  decompItemsWrap: {
    padding: 6,
    gap: 6,
    backgroundColor: COLORS.canvas,
  },
  groupItemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  itemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  itemCardAmber: {
    borderColor: COLORS.amberBorder,
    backgroundColor: COLORS.amberSoft,
  },
  itemCardOil: {
    borderColor: COLORS.amberBorder,
  },
  itemSummary: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 5,
  },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    flexShrink: 1,
  },
  potBadge: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  potBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  oilBadge: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  oilBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  statePill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statePillRaw: {
    backgroundColor: COLORS.brandSoft,
  },
  statePillCooked: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  statePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statePillTextRaw: {
    color: COLORS.brandDark,
  },
  statePillTextCooked: {
    color: COLORS.inkSecondary,
  },
  itemKcal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  itemBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemMeta: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.inkMuted,
    flex: 1,
  },
  quickActionLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  removeOilLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  editLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  flagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  pantryPill: {
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pantryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  aiPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  aiPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  lowConfPill: {
    backgroundColor: COLORS.proteinSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  lowConfPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.protein,
  },
  drawer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceSubtle,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    backgroundColor: COLORS.surface,
  },
  potDrawer: {
    gap: 10,
  },
  potChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  stepBtnSmall: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  potPctLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  drawerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  stepBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  gramInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    minWidth: 74,
    backgroundColor: COLORS.surface,
  },
  gramInput: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    paddingVertical: 6,
    minWidth: 44,
    textAlign: 'right',
  },
  gramUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkMuted,
    marginLeft: 3,
  },
  deleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.control,
    backgroundColor: COLORS.dangerSoft,
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  candWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  candChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  candChipSelected: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  candChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  candChipTextSelected: {
    color: COLORS.brandDark,
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: RADII.card,
    paddingVertical: 15,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: COLORS.borderStrong,
  },
  saveBtnPressed: {
    opacity: 0.88,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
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
});

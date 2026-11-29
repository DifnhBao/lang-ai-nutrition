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
import type { FoodCandidate, ParseResponse } from '../shared/schemas/parse';
import type { CommitMealItemInput } from '../shared/schemas/rpc';
import {
  buildEditableItemsFromParse,
  selectItemCandidate,
  toCommitMealItems,
  toggleItemState,
  updateItemGrams,
  type EditableMealItem,
} from '../lib/confirmation';
import { COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';

interface ConfirmationCardProps {
  visible: boolean;
  loading?: boolean;
  inputKind?: 'text' | 'audio';
  parseResult: ParseResponse | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: {
    items: CommitMealItemInput[];
    transcript: string | null;
    wasEdited: boolean;
  }) => void;
}

export function ConfirmationCard({
  visible,
  loading = false,
  inputKind = 'text',
  parseResult,
  saving,
  onCancel,
  onSave,
}: ConfirmationCardProps) {
  const [items, setItems] = useState<EditableMealItem[]>([]);
  const [wasEdited, setWasEdited] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [validationErr, setValidationErr] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const pulseAnim = useRef(new Animated.Value(0.45)).current;

  const isSkeleton = loading && !parseResult;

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
      const built = buildEditableItemsFromParse(parseResult.items);
      setItems(built);
      setWasEdited(false);
      setValidationErr(null);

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
    }
  }, [parseResult]);

  const totals = useMemo(
    () => sumNutrition(items.map((it) => it.nutrition)),
    [items],
  );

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

  const handleStepGrams = (localId: string, delta: number) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const next = Math.max(10, Math.round(row.grams + delta));
        return updateItemGrams(row, String(next));
      }),
    );
  };

  const handleFlipState = (localId: string) => {
    setValidationErr(null);
    setWasEdited(true);
    setItems((prev) =>
      prev.map((row) => {
        if (row.localId !== localId || row.state === 'na') return row;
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

  const handleSavePress = () => {
    if (items.length === 0) {
      setValidationErr('Cần ít nhất 1 món để lưu.');
      return;
    }
    const invalidRow = items.find((row) => !Number.isFinite(row.grams) || row.grams <= 0);
    if (invalidRow) {
      setValidationErr(`Nhập số gram > 0 cho "${invalidRow.display_name}".`);
      return;
    }

    onSave({
      items: toCommitMealItems(items),
      transcript: parseResult?.transcript ?? null,
      wasEdited,
    });
  };

  const question = parseResult?.questions?.[0];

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
            <Text style={styles.title}>
              {isSkeleton
                ? inputKind === 'audio'
                  ? 'Đang nghe & phân tích...'
                  : 'Đang phân tích...'
                : 'Xác nhận bữa ăn'}
            </Text>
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
              {/* Bản chép lời gọn phía trên Thẻ để kiểm tra nhanh AI nghe đúng chưa */}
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

              {/* Danh sách món gọn — chạm 1 lần để bung chỉnh chi tiết */}
              <ScrollView
                style={styles.listScroll}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
              >
                {items.length === 0 ? (
                  <Text style={styles.emptyText}>Chưa nhận diện được món ăn</Text>
                ) : (
                  items.map((row) => {
                    const isAiEstimate =
                      row.source === 'ai_estimate' || row.flags.includes('ai_estimate');
                    const isLowConf = row.flags.includes('low_confidence');
                    const expanded = Boolean(expandedRows[row.localId]);

                    return (
                      <View
                        key={row.localId}
                        style={[
                          styles.itemCard,
                          isAiEstimate && styles.itemCardAmber,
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
                              {row.state !== 'na' ? (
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
                              {Math.round(row.grams)}g · Đạm {row.nutrition.protein_g}g · TB{' '}
                              {row.nutrition.carb_g}g · Béo {row.nutrition.fat_g}g
                            </Text>
                            <Text style={styles.editLink}>
                              {expanded ? 'Xong' : 'Sửa'}
                            </Text>
                          </View>

                          {(isAiEstimate || isLowConf) ? (
                            <View style={styles.flagRow}>
                              {isAiEstimate ? (
                                <View style={styles.aiPill}>
                                  <Text style={styles.aiPillText}>✦ AI ước tính</Text>
                                </View>
                              ) : null}
                              {isLowConf && !isAiEstimate ? (
                                <View style={styles.lowConfPill}>
                                  <Text style={styles.lowConfPillText}>Chọn lại món</Text>
                                </View>
                              ) : null}
                            </View>
                          ) : null}
                        </Pressable>

                        {/* Ngăn chỉnh mở rộng */}
                        {expanded ? (
                          <View style={styles.drawer}>
                            <View style={styles.drawerRow}>
                              <View style={styles.stepper}>
                                <Pressable
                                  style={styles.stepBtn}
                                  onPress={() => handleStepGrams(row.localId, -50)}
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
                                  onPress={() => handleStepGrams(row.localId, 50)}
                                >
                                  <Text style={styles.stepBtnText}>+50</Text>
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
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </ScrollView>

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
                  <Text style={styles.saveBtnText}>Lưu bữa ăn</Text>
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
    gap: 12,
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
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.ink,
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
    gap: 8,
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    flexShrink: 1,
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
  editLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  flagRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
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
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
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
import type { PantryStore } from '../shared/schemas/domain';
import type { FoodCandidate, ParseResponse } from '../shared/schemas/parse';
import { searchFoodsLocalOrRemote, type CommitPantryItemDraft } from '../lib/api';
import {
  buildEditableReceiptItems,
  getPantryStoreLabel,
  selectReceiptItemCandidate,
  toCommitPantryItems,
  updateReceiptItemGrams,
  type EditableReceiptItem,
} from '../lib/pantryDraft';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';

export interface SaveReceiptToPantryPayload {
  store: PantryStore;
  items: CommitPantryItemDraft[];
}

interface ReceiptConfirmCardProps {
  visible: boolean;
  loading?: boolean;
  parseResult: ParseResponse | null;
  imageUri?: string | null;
  saving: boolean;
  saveError?: string | null;
  onCancel: () => void;
  onSaveToPantry: (payload: SaveReceiptToPantryPayload) => void;
  onCookNow: (rows: EditableReceiptItem[]) => void;
  onSubmitEval?: (expected: Record<string, unknown>) => Promise<void>;
}

const STORE_OPTIONS: ReadonlyArray<{ value: PantryStore; label: string }> = [
  { value: 'bhx', label: 'Bách Hóa Xanh' },
  { value: 'maxidi', label: 'Maxidi' },
  { value: 'other', label: 'Siêu thị / Chợ' },
];

/**
 * Thẻ xác nhận Tem cân & Hóa đơn (Ảnh ② -> Tủ đồ hoặc Nấu Nồi luôn) theo chuẩn Warm Clean Organic:
 * - Hiện skeleton khi đang đọc hóa đơn
 * - Chọn/đổi nhanh chuỗi siêu thị (BHX / Maxidi / Siêu thị - Chợ)
 * - Hiển thị gọn từng dòng: tên món DB khớp, tên gốc hóa đơn, khối lượng gram, nút xóa nhanh
 * - Mở ngăn Sửa để chỉnh gram, chọn top 3 ứng viên HOẶC tìm nhanh món trong DB
 * - Tự gắn cờ learn_receipt_alias khi người dùng sửa khớp sai ("Sẽ ghi nhớ cho lần sau")
 */
export function ReceiptConfirmCard({
  visible,
  loading = false,
  parseResult,
  imageUri,
  saving: savingToDatabase,
  saveError,
  onCancel,
  onSaveToPantry,
  onCookNow,
  onSubmitEval,
}: ReceiptConfirmCardProps) {
  const [store, setStore] = useState<PantryStore>('other');
  const [rows, setRows] = useState<EditableReceiptItem[]>([]);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [searchByRow, setSearchByRow] = useState<Record<string, string>>({});
  const [searchResultsByRow, setSearchResultsByRow] = useState<
    Record<string, FoodCandidate[]>
  >({});
  const [searchingRowId, setSearchingRowId] = useState<string | null>(null);
  const [validationErr, setValidationErr] = useState<string | null>(null);
  const [evalStatus, setEvalStatus] = useState<'idle' | 'submitting' | 'sent'>('idle');
  const evalBusyRef = useRef(false);
  const saving = savingToDatabase || evalStatus === 'submitting';
  const close = () => { if (!saving && !evalBusyRef.current) onCancel(); };
  const [evalError, setEvalError] = useState<string | null>(null);

  const keyboardHeight = useKeyboardHeight();
  const pulseAnim = useRef(new Animated.Value(0.45)).current;
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRunIdRef = useRef(0);

  const isSkeleton = loading && !parseResult;
  const question = parseResult?.questions?.[0];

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
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (parseResult) {
      const detected = parseResult.store_detected ?? 'other';
      setStore(detected === 'bhx' || detected === 'maxidi' ? detected : 'other');

      const built = buildEditableReceiptItems(parseResult.items, parseResult.request_id);
      setRows(built);
      setSearchByRow({});
      setSearchResultsByRow({});
      setSearchingRowId(null);
      setValidationErr(null);
      setEvalStatus('idle');
      setEvalError(null);

      // Mở sẵn ngăn chỉnh cho dòng chưa khớp hoặc độ tự tin thấp
      const autoExpand: Record<string, boolean> = {};
      for (const r of built) {
        if (!r.selectedFoodId || r.confidence < 0.65) {
          autoExpand[r.localId] = true;
        }
      }
      setExpandedRows(autoExpand);
    } else {
      setStore('other');
      setRows([]);
      setExpandedRows({});
      setSearchByRow({});
      setSearchResultsByRow({});
      setSearchingRowId(null);
      setValidationErr(null);
      setEvalStatus('idle');
      setEvalError(null);
    }
  }, [parseResult]);

  const learnedCount = useMemo(
    () => rows.filter((r) => r.learnReceiptAlias).length,
    [rows],
  );

  const unmatchedCount = useMemo(
    () => rows.filter((r) => !r.selectedFoodId).length,
    [rows],
  );

  const matchedRows = useMemo(
    () => rows.filter((r) => Boolean(r.selectedFoodId)),
    [rows],
  );

  const toggleExpand = (localId: string) => {
    setExpandedRows((prev) => ({ ...prev, [localId]: !prev[localId] }));
  };

  const handleGramsChange = (localId: string, text: string) => {
    setValidationErr(null);
    setRows((prev) =>
      prev.map((r) => (r.localId === localId ? updateReceiptItemGrams(r, text) : r)),
    );
  };

  const handleStepGrams = (localId: string, delta: number) => {
    setValidationErr(null);
    setRows((prev) =>
      prev.map((r) => {
        if (r.localId !== localId) return r;
        const next = Math.max(10, Math.round(r.grams + delta));
        return updateReceiptItemGrams(r, String(next));
      }),
    );
  };

  const handlePickCandidate = (localId: string, candidate: FoodCandidate) => {
    setValidationErr(null);
    setRows((prev) =>
      prev.map((r) =>
        r.localId === localId ? selectReceiptItemCandidate(r, candidate) : r,
      ),
    );
  };

  const handleDeleteRow = (localId: string) => {
    setValidationErr(null);
    setRows((prev) => prev.filter((r) => r.localId !== localId));
  };

  const handleSearchChange = (localId: string, text: string) => {
    setSearchByRow((prev) => ({ ...prev, [localId]: text }));

    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setSearchResultsByRow((prev) => ({ ...prev, [localId]: [] }));
      setSearchingRowId((cur) => (cur === localId ? null : cur));
      return;
    }

    const runId = ++searchRunIdRef.current;
    setSearchingRowId(localId);

    searchTimerRef.current = setTimeout(() => {
      void searchFoodsLocalOrRemote(trimmed, 8)
        .then((results) => {
          if (searchRunIdRef.current !== runId) return;
          setSearchResultsByRow((prev) => ({ ...prev, [localId]: results }));
        })
        .catch(() => {
          if (searchRunIdRef.current !== runId) return;
          setSearchResultsByRow((prev) => ({ ...prev, [localId]: [] }));
        })
        .finally(() => {
          if (searchRunIdRef.current === runId) {
            setSearchingRowId((cur) => (cur === localId ? null : cur));
          }
        });
    }, 180);
  };

  const handleSaveToPantryPress = (skipUnmatched = false) => {
    if (saving || evalBusyRef.current) return;
    if (rows.length === 0) {
      setValidationErr('Cần ít nhất 1 nguyên liệu để lưu vào Tủ đồ.');
      return;
    }

    const targetRows = skipUnmatched ? matchedRows : rows;
    if (targetRows.length === 0) {
      const firstUnmatched = rows[0];
      if (firstUnmatched) {
        setExpandedRows((prev) => ({ ...prev, [firstUnmatched.localId]: true }));
      }
      setValidationErr('Chọn ít nhất 1 món khớp để lưu vào Tủ đồ.');
      return;
    }

    if (!skipUnmatched) {
      const missingMatch = rows.find((r) => !r.selectedFoodId);
      if (missingMatch) {
        setExpandedRows((prev) => ({ ...prev, [missingMatch.localId]: true }));
        setValidationErr(
          matchedRows.length > 0
            ? `Còn ${unmatchedCount} dòng chưa khớp ("${missingMatch.rawLabel}"). Bạn có thể chọn món khớp, xóa dòng đó, hoặc bấm "Lưu ${matchedRows.length} món đã khớp".`
            : `Chọn món khớp cho "${missingMatch.rawLabel}" hoặc xóa dòng này.`,
        );
        return;
      }
    }

    const invalidGrams = targetRows.find(
      (r) => !Number.isFinite(r.grams) || r.grams <= 0,
    );
    if (invalidGrams) {
      setExpandedRows((prev) => ({ ...prev, [invalidGrams.localId]: true }));
      setValidationErr(
        `Nhập khối lượng > 0g cho "${invalidGrams.selectedCandidate?.name_vi ?? invalidGrams.rawLabel}".`,
      );
      return;
    }

    setValidationErr(null);
    onSaveToPantry({
      store,
      items: toCommitPantryItems(targetRows),
    });
  };

  const handleSubmitEvalPress = async () => {
    if (!onSubmitEval || !parseResult || evalStatus !== 'idle' || saving || evalBusyRef.current) return;
    evalBusyRef.current = true;
    setEvalError(null);
    setEvalStatus('submitting');
    try {
      const expected: Record<string, unknown> = {
        intent: 'purchase',
        store,
        items: rows.map((r) => ({
          raw_label: r.rawLabel,
          food_id: r.selectedFoodId,
          name_vi: r.selectedCandidate?.name_vi ?? null,
          grams: r.grams,
          learn_receipt_alias: r.learnReceiptAlias,
        })),
      };
      await onSubmitEval(expected);
      setEvalStatus('sent');
    } catch (err) {
      setEvalStatus('idle');
      setEvalError(err instanceof Error ? err.message : 'Không gửi được mẫu eval.');
    } finally {
      evalBusyRef.current = false;
    }
  };

  const handleCookNowPress = () => {
    if (saving || evalBusyRef.current) return;
    if (rows.length === 0) {
      setValidationErr('Cần ít nhất 1 nguyên liệu để nấu Nồi.');
      return;
    }
    const invalidGrams = rows.find((r) => !Number.isFinite(r.grams) || r.grams <= 0);
    if (invalidGrams) {
      setExpandedRows((prev) => ({ ...prev, [invalidGrams.localId]: true }));
      setValidationErr(
        `Nhập khối lượng > 0g cho "${invalidGrams.selectedCandidate?.name_vi ?? invalidGrams.rawLabel}".`,
      );
      return;
    }
    setValidationErr(null);
    onCookNow(rows);
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          Platform.OS === 'android' &&
            keyboardHeight > 0 && { paddingBottom: keyboardHeight },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.grabber} />

          {/* Header gọn */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              {imageUri ? (
                <Image
                  source={{ uri: imageUri }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
              ) : null}
              <View style={styles.headerTitles}>
                <Text style={styles.sheetTitle}>
                  {isSkeleton ? 'Đang đọc hóa đơn...' : 'Xác nhận đồ mua'}
                </Text>
                {!isSkeleton ? (
                  <View style={styles.badgeRow}>
                    <View style={styles.storeTag}>
                      <Text style={styles.storeTagText}>
                        {getPantryStoreLabel(store)}
                      </Text>
                    </View>
                    <Text style={[styles.countText, TABULAR_NUMS]}>
                      {rows.length} món
                    </Text>
                    {learnedCount > 0 ? (
                      <View style={styles.learnBadge}>
                        <Text style={styles.learnBadgeText}>
                          Nhớ {learnedCount} viết tắt
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>

            <Pressable
              style={styles.closeBtn}
              disabled={saving}
              onPress={close}
              accessibilityLabel="Đóng thẻ hóa đơn"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {isSkeleton ? (
            <View style={styles.skeletonWrap}>
              <Animated.View style={[styles.skelPillRow, { opacity: pulseAnim }]}>
                <View style={styles.skelPill} />
                <View style={styles.skelPill} />
                <View style={styles.skelPill} />
              </Animated.View>
              <Animated.View style={[styles.skelRow, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skelRow, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skelRowShort, { opacity: pulseAnim }]} />
              <Text style={styles.skelCaption}>
                Đang tách nguyên liệu & khối lượng...
              </Text>
            </View>
          ) : (
            <>
              {/* Chọn nhanh chuỗi siêu thị */}
              <View style={styles.storePickerRow}>
                {STORE_OPTIONS.map((opt) => {
                  const active = store === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      style={[
                        styles.storePill,
                        active && styles.storePillActive,
                      ]}
                      onPress={() => setStore(opt.value)}
                    >
                      <Text
                        style={[
                          styles.storePillText,
                          active && styles.storePillTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {question ? (
                <View style={styles.questionBox}>
                  <Text style={styles.questionText}>{question}</Text>
                </View>
              ) : null}

              {validationErr || saveError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{validationErr ?? saveError}</Text>
                  {unmatchedCount > 0 && matchedRows.length > 0 ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.skipUnmatchedBtn,
                        pressed && styles.pressed,
                      ]}
                      disabled={saving}
                      onPress={() => handleSaveToPantryPress(true)}
                    >
                      <Text style={styles.skipUnmatchedBtnText}>
                        Lưu {matchedRows.length} món đã khớp (bỏ qua {unmatchedCount} dòng)
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              <ScrollView
                style={styles.listScroll}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
              >
                {rows.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>
                      Chưa đọc được nguyên liệu nào
                    </Text>
                    <Text style={styles.emptySub}>
                      Hãy chụp gần phần danh sách thực phẩm trên hóa đơn hơn.
                    </Text>
                  </View>
                ) : (
                  rows.map((row) => {
                    const expanded = Boolean(expandedRows[row.localId]);
                    const isUnmatched = !row.selectedFoodId;
                    const searchQuery = searchByRow[row.localId] ?? '';
                    const searchResults = searchResultsByRow[row.localId] ?? [];
                    const isSearching = searchingRowId === row.localId;

                    return (
                      <View
                        key={row.localId}
                        style={[
                          styles.itemCard,
                          isUnmatched && styles.itemCardAmber,
                        ]}
                      >
                        {/* Mặt gọn mặc định */}
                        <Pressable
                          style={styles.itemSummary}
                          onPress={() => toggleExpand(row.localId)}
                        >
                          <View style={styles.itemTopRow}>
                            <View style={styles.itemTitleCol}>
                              <Text
                                style={[
                                  styles.itemName,
                                  isUnmatched && styles.itemNameMissing,
                                ]}
                                numberOfLines={1}
                              >
                                {row.selectedCandidate
                                  ? row.selectedCandidate.name_vi
                                  : 'Chưa khớp món'}
                              </Text>
                            </View>

                            <View style={styles.itemRightControls}>
                              <Text style={[styles.gramBadge, TABULAR_NUMS]}>
                                {Math.round(row.grams)}g
                              </Text>
                              {!expanded ? (
                                <Pressable
                                  style={styles.quickDeleteBtn}
                                  hitSlop={8}
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    handleDeleteRow(row.localId);
                                  }}
                                  accessibilityLabel={`Xóa ${row.rawLabel}`}
                                >
                                  <Text style={styles.quickDeleteText}>✕</Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>

                          <View style={styles.itemBottomRow}>
                            <Text style={styles.rawLabelText} numberOfLines={1}>
                              {row.rawLabel}
                            </Text>
                            <Text style={styles.editLink}>
                              {expanded ? 'Xong' : 'Sửa'}
                            </Text>
                          </View>

                          {(row.learnReceiptAlias || isUnmatched) ? (
                            <View style={styles.statusTagRow}>
                              {isUnmatched ? (
                                <View style={styles.warnPill}>
                                  <Text style={styles.warnPillText}>
                                    Chọn món khớp
                                  </Text>
                                </View>
                              ) : null}
                              {row.learnReceiptAlias ? (
                                <View style={styles.rememberPill}>
                                  <Text style={styles.rememberPillText}>
                                    ✓ Sẽ ghi nhớ cho lần sau
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          ) : null}
                        </Pressable>

                        {/* Ngăn sửa mở rộng: chỉnh gram + chọn top 3 + tìm nhanh trong DB */}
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
                                    onChangeText={(t) =>
                                      handleGramsChange(row.localId, t)
                                    }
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

                            {/* Top 3 ứng viên */}
                            {row.candidates.length > 0 ? (
                              <View style={styles.candSection}>
                                <Text style={styles.candLabel}>Gợi ý khớp</Text>
                                <View style={styles.candWrap}>
                                  {row.candidates.slice(0, 3).map((cand) => {
                                    const selected =
                                      cand.food_id === row.selectedFoodId;
                                    return (
                                      <Pressable
                                        key={cand.food_id}
                                        style={[
                                          styles.candChip,
                                          selected && styles.candChipSelected,
                                        ]}
                                        onPress={() =>
                                          handlePickCandidate(row.localId, cand)
                                        }
                                      >
                                        <Text
                                          style={[
                                            styles.candChipText,
                                            selected && styles.candChipTextSelected,
                                          ]}
                                          numberOfLines={1}
                                        >
                                          {cand.name_vi}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              </View>
                            ) : null}

                            {/* Tìm nhanh trong bảng foods khi top 3 chưa đúng */}
                            <View style={styles.searchSection}>
                              <View style={styles.searchInputWrap}>
                                <TextInput
                                  style={styles.searchInput}
                                  value={searchQuery}
                                  onChangeText={(t) =>
                                    handleSearchChange(row.localId, t)
                                  }
                                  placeholder="Tìm món khác trong danh mục..."
                                  placeholderTextColor={COLORS.inkSubtle}
                                  autoCorrect={false}
                                />
                                {isSearching ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={COLORS.brand}
                                  />
                                ) : searchQuery.length > 0 ? (
                                  <Pressable
                                    hitSlop={8}
                                    onPress={() =>
                                      handleSearchChange(row.localId, '')
                                    }
                                  >
                                    <Text style={styles.clearSearchText}>✕</Text>
                                  </Pressable>
                                ) : null}
                              </View>

                              {searchQuery.trim().length > 0 ? (
                                searchResults.length > 0 ? (
                                  <View style={styles.candWrap}>
                                    {searchResults.map((cand) => {
                                      const selected =
                                        cand.food_id === row.selectedFoodId;
                                      return (
                                        <Pressable
                                          key={`srch-${cand.food_id}`}
                                          style={[
                                            styles.candChip,
                                            selected && styles.candChipSelected,
                                          ]}
                                          onPress={() =>
                                            handlePickCandidate(row.localId, cand)
                                          }
                                        >
                                          <Text
                                            style={[
                                              styles.candChipText,
                                              selected &&
                                                styles.candChipTextSelected,
                                            ]}
                                            numberOfLines={1}
                                          >
                                            {cand.name_vi} · {Math.round(cand.per_100g.kcal)}
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                  </View>
                                ) : !isSearching ? (
                                  <Text style={styles.noSearchResult}>
                                    Không tìm thấy món phù hợp
                                  </Text>
                                ) : null
                              ) : null}
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </ScrollView>

              {/* Nút opt-in "Đưa vào bộ eval" */}
              {onSubmitEval && parseResult ? (
                <View style={styles.evalWrap}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.evalBtn,
                      evalStatus === 'sent' && styles.evalBtnSent,
                      pressed && evalStatus === 'idle' && styles.pressed,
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

              {/* 2 nút hành động đáy thẻ ở vùng ngón cái */}
              <View style={styles.footer}>
                <Pressable
                  style={({ pressed }) => [
                    styles.cookBtn,
                    (saving || rows.length === 0) && styles.btnDisabled,
                    pressed && !saving && rows.length > 0 && styles.pressed,
                  ]}
                  disabled={saving || rows.length === 0}
                  onPress={handleCookNowPress}
                >
                  <Text style={styles.cookBtnText}>Nấu Nồi luôn</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.saveBtn,
                    (saving || rows.length === 0 || unmatchedCount > 0) &&
                      styles.saveBtnMuted,
                    pressed && !saving && rows.length > 0 && styles.pressed,
                  ]}
                  disabled={saving || rows.length === 0}
                  onPress={() => handleSaveToPantryPress(false)}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>Lưu vào Tủ đồ</Text>
                  )}
                </Pressable>
              </View>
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
    backgroundColor: 'rgba(17, 24, 39, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    maxHeight: '90%',
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'android' ? 18 : 26,
    gap: 10,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  thumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerTitles: {
    flex: 1,
    gap: 4,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  storeTag: {
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  storeTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  learnBadge: {
    backgroundColor: COLORS.proteinSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  learnBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.protein,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  skeletonWrap: {
    paddingVertical: 8,
    gap: 12,
    paddingBottom: 20,
  },
  skelPillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  skelPill: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.border,
  },
  skelRow: {
    height: 68,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skelRowShort: {
    height: 54,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skelCaption: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  storePickerRow: {
    flexDirection: 'row',
    gap: 6,
  },
  storePill: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  storePillActive: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  storePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  storePillTextActive: {
    color: COLORS.brandDark,
    fontWeight: '800',
  },
  questionBox: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  questionText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.amberDark,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  skipUnmatchedBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: 'center',
  },
  skipUnmatchedBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
    paddingBottom: 6,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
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
    paddingVertical: 11,
    gap: 4,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitleCol: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemNameMissing: {
    color: COLORS.amberDark,
  },
  itemRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gramBadge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  quickDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDeleteText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  itemBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rawLabelText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  editLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  statusTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  warnPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  warnPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  rememberPill: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  rememberPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.brandDark,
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
    minHeight: 38,
    justifyContent: 'center',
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
    minWidth: 78,
    backgroundColor: COLORS.surface,
  },
  gramInput: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    paddingVertical: 6,
    minWidth: 46,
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
    minHeight: 38,
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  candSection: {
    gap: 6,
  },
  candLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkMuted,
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
  searchSection: {
    gap: 8,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 12,
    minHeight: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    paddingVertical: 8,
  },
  clearSearchText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  noSearchResult: {
    fontSize: 12,
    color: COLORS.inkSubtle,
    fontStyle: 'italic',
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  cookBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: RADII.card,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  cookBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  saveBtn: {
    flex: 1.35,
    minHeight: 52,
    borderRadius: RADII.card,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  saveBtnMuted: {
    opacity: 0.72,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  evalWrap: {
    alignItems: 'center',
    gap: 4,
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

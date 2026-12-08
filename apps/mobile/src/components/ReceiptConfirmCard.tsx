import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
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
import { COLORS, formatViDecimal, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { PrimaryButton, StatusBanner } from './ui';
import { PhotoReviewModal } from './PhotoReviewModal';
import { FoodIllustration, AppIcon } from './illustrations';
import { pantryIngredientAsset } from '../lib/pantryPresentation';

export interface SaveReceiptToPantryPayload {
  store: PantryStore;
  items: CommitPantryItemDraft[];
}

export type ReceiptAction = 'pantry' | 'cook';

interface ReceiptConfirmCardProps {
  visible: boolean;
  loading?: boolean;
  parseResult: ParseResponse | null;
  imageUri?: string | null;
  saving: ReceiptAction | null;
  saveError?: string | null;
  onCancel: () => void;
  onSaveToPantry: (payload: SaveReceiptToPantryPayload) => void;
  onCookNow: (rows: EditableReceiptItem[]) => void;
  searchFoods?: typeof searchFoodsLocalOrRemote;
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
  saving: submissionAction,
  saveError,
  onCancel,
  onSaveToPantry,
  onCookNow,
  searchFoods = searchFoodsLocalOrRemote,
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
  const saving = Boolean(submissionAction) || evalStatus === 'submitting';
  const close = () => { if (!saving && !evalBusyRef.current) onCancel(); };
  const [evalError, setEvalError] = useState<string | null>(null);

  const { width, fontScale } = useWindowDimensions();
  const stackActions = width / fontScale < 290;
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRunIdRef = useRef(0);

  const isSkeleton = loading && !parseResult;
  const question = parseResult?.questions?.[0];

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    searchRunIdRef.current += 1;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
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

    const runId = ++searchRunIdRef.current;
    const trimmed = text.trim();
    if (!trimmed) {
      setSearchResultsByRow((prev) => ({ ...prev, [localId]: [] }));
      setSearchingRowId(null);
      return;
    }

    setSearchingRowId(localId);

    searchTimerRef.current = setTimeout(() => {
      void searchFoods(trimmed, 8)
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
    <PhotoReviewModal
      title={isSkeleton ? 'Đang đọc hóa đơn…' : 'Xác nhận hóa đơn'}
      description={!isSkeleton ? (
        <View style={styles.badgeRow}>
          <Text style={styles.storeTagText}>{getPantryStoreLabel(store)}</Text>
          <Text style={[styles.countText, TABULAR_NUMS]}>{rows.length} nguyên liệu</Text>
          {learnedCount > 0 ? <Text style={styles.learnBadgeText}>Sẽ nhớ {learnedCount} viết tắt</Text> : null}
        </View>
      ) : undefined}
      imageUri={imageUri}
      loadingLabel={isSkeleton ? 'Đang tách tên và khối lượng nguyên liệu' : undefined}
      busy={saving}
      onClose={close}
    >
      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={TYPOGRAPHY.bodyStrong}>Cửa hàng</Text>
        <View style={styles.storePickerRow} accessibilityRole="radiogroup">
          {STORE_OPTIONS.map(({ value, label }) => (
            <Pressable
              key={value}
              style={[styles.storePill, store === value && styles.storePillActive]}
              accessibilityRole="radio"
              accessibilityState={{ checked: store === value, disabled: saving }}
              disabled={saving}
              onPress={() => setStore(value)}
            >
              <Text style={[styles.storePillText, store === value && styles.storePillTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {question ? <StatusBanner variant="warning" message={question} /> : null}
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
            const food = !isUnmatched && row.confidence >= 0.65 ? row.selectedCandidate : null;

            return (
              <View
                key={row.localId}
                style={[
                  styles.itemCard,
                  isUnmatched && styles.itemCardAmber,
                ]}
              >
                <View style={styles.summaryRow}>
                  <Pressable
                    style={styles.itemSummary}
                    onPress={() => toggleExpand(row.localId)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded, disabled: saving }}
                    disabled={saving}
                  >
                    <FoodIllustration
                      name={food?.name_vi}
                      assetId={food ? pantryIngredientAsset({
                        name: food.name_vi, state: food.state, source: food.source,
                      }) : 'fallback_packaged_item'}
                      size={44}
                    />
                    <View style={styles.summaryCopy}>
                      <Text style={[TYPOGRAPHY.cardTitle, isUnmatched && styles.warnPillText]}>
                        {row.selectedCandidate?.name_vi ?? 'Chưa khớp món'}
                      </Text>
                      {row.rawLabel ? <Text style={TYPOGRAPHY.caption}>Trên hóa đơn · {row.rawLabel}</Text> : null}
                      <Text style={[TYPOGRAPHY.bodyStrong, TABULAR_NUMS]}>
                        {Number.isInteger(row.grams) ? formatViNumber(row.grams) : formatViDecimal(row.grams)} g
                      </Text>
                      {isUnmatched || row.confidence < 0.65 ? (
                        <Text style={styles.warnPillText}>
                          {isUnmatched ? 'Chọn món khớp' : 'Kiểm tra lại dòng này'}
                        </Text>
                      ) : null}
                      {row.learnReceiptAlias ? <Text style={styles.rememberPillText}>Sẽ ghi nhớ viết tắt</Text> : null}
                    </View>
                    <Text style={styles.editLink}>{expanded ? 'Xong' : 'Sửa'}</Text>
                  </Pressable>
                  {!expanded ? (
                    <Pressable
                      style={styles.quickDeleteBtn}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel={`Xóa ${row.rawLabel || row.selectedCandidate?.name_vi || 'dòng'}`}
                      onPress={() => handleDeleteRow(row.localId)}
                    >
                      <AppIcon name="close" size={16} color={COLORS.inkSecondary} />
                    </Pressable>
                  ) : null}
                </View>

                {/* Ngăn sửa mở rộng: chỉnh gram + chọn top 3 + tìm nhanh trong DB */}
                {expanded ? (
                  <View style={styles.drawer}>
                    <View style={styles.drawerRow}>
                      <View style={styles.stepper}>
                        <Pressable
                          style={styles.stepBtn}
                          accessibilityRole="button"
                          disabled={saving}
                          accessibilityLabel="Giảm 50 gam"
                          onPress={() => handleStepGrams(row.localId, -50)}
                        >
                          <Text style={styles.stepBtnText}>−50</Text>
                        </Pressable>
                        <View style={styles.gramInputWrap}>
                          <TextInput
                            editable={!saving}
                            accessibilityLabel={`Khối lượng (g) · ${row.rawLabel}`}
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
                          accessibilityRole="button"
                          disabled={saving}
                          accessibilityLabel="Tăng 50 gam"
                          onPress={() => handleStepGrams(row.localId, 50)}
                        >
                          <Text style={styles.stepBtnText}>+50</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        style={styles.deleteBtn}
                        accessibilityRole="button"
                        disabled={saving}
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
                                accessibilityRole="button"
                                accessibilityState={{ selected, disabled: saving }}
                                disabled={saving}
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
                          editable={!saving}
                          style={styles.searchInput}
                          accessibilityLabel="Tìm thực phẩm thay thế"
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
                            style={styles.clearSearch}
                            accessibilityRole="button"
                            accessibilityLabel="Xóa tìm kiếm"
                            disabled={saving}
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
                                  accessibilityRole="button"
                                  accessibilityState={{ selected, disabled: saving }}
                                  disabled={saving}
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
        {/* Nút opt-in "Đưa vào bộ eval" */}
        {onSubmitEval && parseResult ? (
          <View style={styles.evalWrap}>
            <Pressable
              style={({ pressed }) => [
                styles.evalBtn,
                evalStatus === 'sent' && styles.evalBtnSent,
                pressed && evalStatus === 'idle' && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ busy: evalStatus === 'submitting', disabled: evalStatus !== 'idle' || saving }}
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

      {validationErr || saveError ? (
        <View style={styles.errorBox} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{validationErr ?? saveError}</Text>
          {unmatchedCount > 0 && matchedRows.length > 0 ? (
            <Pressable
              style={styles.skipUnmatchedBtn}
              accessibilityRole="button"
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
      <View style={[styles.footer, stackActions && styles.stacked]}>
        <PrimaryButton
          label="Nấu Nồi luôn"
          variant="secondary"
          fullWidth={false}
          style={styles.secondary}
          loading={submissionAction === 'cook'}
          disabled={saving || rows.length === 0}
          onPress={handleCookNowPress}
        />
        <PrimaryButton
          label="Lưu vào Tủ đồ"
          fullWidth={false}
          style={styles.primary}
          loading={submissionAction === 'pantry'}
          disabled={saving || rows.length === 0}
          onPress={() => handleSaveToPantryPress(false)}
        />
      </View>
    </PhotoReviewModal>
  );
}

const styles = StyleSheet.create({
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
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
  learnBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.protein,
  },
  storePickerRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 6,
  },
  storePill: {
    flexGrow: 1,
    minHeight: 44,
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
    minHeight: 44,
    justifyContent: 'center',
  },
  skipUnmatchedBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  listScroll: {
    flexShrink: 1,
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
  summaryRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  itemSummary: { flex: 1, minHeight: 44, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryCopy: { flex: 1, gap: 3 },
  quickDeleteBtn: { width: 44, height: 44, borderRadius: RADII.pill, backgroundColor: COLORS.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  editLink: { ...TYPOGRAPHY.captionStrong, color: COLORS.forest, flexShrink: 1 },
  warnPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.amberDark,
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
    flexWrap: 'wrap',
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
    minHeight: 44,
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
    minHeight: 44,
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
    minHeight: 44,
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
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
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
    minHeight: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
    paddingVertical: 8,
  },
  clearSearch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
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
  primary: { flexGrow: 1.35 },
  secondary: { flexGrow: 1 },
  stacked: { flexDirection: 'column' },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  pressed: {
    opacity: 0.85,
  },
  evalWrap: {
    alignItems: 'center',
    gap: 4,
  },
  evalBtn: {
    minHeight: 44,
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

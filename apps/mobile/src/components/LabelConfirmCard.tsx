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
import { normalizeLabelToPer100g, round1 } from '../shared/nutrition';
import type { LabelReading, ParseResponse } from '../shared/schemas/parse';
import type { CommitCustomFoodInput } from '../shared/schemas/rpc';
import { COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { PrimaryButton, StatusBanner } from './ui';
import { PhotoReviewModal } from './PhotoReviewModal';


interface LabelConfirmCardProps {
  visible: boolean;
  loading?: boolean;
  parseResult: ParseResponse | null;
  imageUri?: string | null;
  saving: boolean;
  saveError?: string | null;
  onCancel: () => void;
  onSave: (food: CommitCustomFoodInput) => void;
  onSubmitEval?: (expected: Record<string, unknown>) => Promise<void>;
}

function parseNumericInput(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function fmtInputNum(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '';
  return Number.isInteger(value) ? String(value) : String(round1(value));
}

/**
 * Thẻ xác nhận nhãn dinh dưỡng (Ảnh ① -> Món riêng) theo chuẩn Warm Clean Organic:
 * - Hiện skeleton ngay khi đang đọc ảnh
 * - Gắn cờ rõ "Đọc từ nhãn"
 * - Làm nổi bật 2 nút chọn lớn: "Trên 100g" | "Trên 1 khẩu phần" (kèm ô serving_size_g & serving_label)
 * - Tự quy đổi và xem trước bản chuẩn /100g tức thì bằng normalizeLabelToPer100g
 */
export function LabelConfirmCard({
  visible,
  loading = false,
  parseResult,
  imageUri,
  saving: savingToDatabase,
  saveError,
  onCancel,
  onSave,
  onSubmitEval,
}: LabelConfirmCardProps) {
  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [basis, setBasis] = useState<'per_100g' | 'per_serving'>('per_100g');
  const [servingSizeText, setServingSizeText] = useState('');
  const [servingLabel, setServingLabel] = useState('');
  const [kcalText, setKcalText] = useState('');
  const [proteinText, setProteinText] = useState('');
  const [carbText, setCarbText] = useState('');
  const [fatText, setFatText] = useState('');
  const [validationErr, setValidationErr] = useState<string | null>(null);
  const [evalStatus, setEvalStatus] = useState<'idle' | 'submitting' | 'sent'>('idle');
  const evalBusyRef = useRef(false);
  const saving = savingToDatabase || evalStatus === 'submitting';
  const close = () => { if (!saving && !evalBusyRef.current) onCancel(); };
  const [evalError, setEvalError] = useState<string | null>(null);

  const { width, fontScale } = useWindowDimensions();
  const stackActions = width / fontScale < 290;

  const label = parseResult?.label ?? null;
  const isSkeleton = loading && !label;
  const question = parseResult?.questions?.[0];

  useEffect(() => {
    if (label) {
      setProductName(label.product_name ?? '');
      setBrand(label.brand ?? '');
      setBasis(label.basis);
      setServingSizeText(
        label.serving_size_g !== undefined ? fmtInputNum(label.serving_size_g) : '',
      );
      setServingLabel(label.serving_label ?? '');
      setKcalText(fmtInputNum(label.kcal));
      setProteinText(fmtInputNum(label.protein_g));
      setCarbText(fmtInputNum(label.carb_g));
      setFatText(fmtInputNum(label.fat_g));
      setValidationErr(null);
      setEvalStatus('idle');
      setEvalError(null);
    } else {
      setProductName('');
      setBrand('');
      setBasis('per_100g');
      setServingSizeText('');
      setServingLabel('');
      setKcalText('');
      setProteinText('');
      setCarbText('');
      setFatText('');
      setValidationErr(null);
      setEvalStatus('idle');
      setEvalError(null);
    }
  }, [label]);

  const parsedValues = useMemo(() => {
    const kcal = parseNumericInput(kcalText);
    const protein_g = parseNumericInput(proteinText);
    const carb_g = parseNumericInput(carbText);
    const fat_g = parseNumericInput(fatText);
    const serving_size_g = parseNumericInput(servingSizeText);
    return { kcal, protein_g, carb_g, fat_g, serving_size_g };
  }, [kcalText, proteinText, carbText, fatText, servingSizeText]);

  const per100gPreview = useMemo(() => {
    const { kcal, protein_g, carb_g, fat_g, serving_size_g } = parsedValues;
    if (
      kcal === null ||
      protein_g === null ||
      carb_g === null ||
      fat_g === null ||
      kcal < 0 ||
      protein_g < 0 ||
      carb_g < 0 ||
      fat_g < 0
    ) {
      return null;
    }
    if (basis === 'per_serving' && (!serving_size_g || serving_size_g <= 0)) {
      return null;
    }

    const draftReading: LabelReading = {
      product_name: productName.trim() || 'Món riêng',
      basis,
      ...(serving_size_g && serving_size_g > 0 ? { serving_size_g } : {}),
      kcal,
      protein_g,
      carb_g,
      fat_g,
      confidence: label?.confidence ?? 1,
    };

    try {
      return normalizeLabelToPer100g(draftReading);
    } catch {
      return null;
    }
  }, [parsedValues, basis, productName, label?.confidence]);

  const quickTapPreview = useMemo(() => {
    if (!per100gPreview) return null;
    const grams =
      parsedValues.serving_size_g && parsedValues.serving_size_g > 0
        ? parsedValues.serving_size_g
        : 100;
    const factor = grams / 100;
    return {
      grams: round1(grams),
      kcal: round1(per100gPreview.kcal * factor),
      protein_g: round1(per100gPreview.protein_g * factor),
      label: servingLabel.trim() || `${round1(grams)}g`,
    };
  }, [per100gPreview, parsedValues.serving_size_g, servingLabel]);

  const handleSubmitEvalPress = async () => {
    if (!onSubmitEval || !parseResult || evalStatus !== 'idle' || saving || evalBusyRef.current) return;
    evalBusyRef.current = true;
    setEvalError(null);
    setEvalStatus('submitting');
    try {
      const expected: Record<string, unknown> = {
        intent: 'label',
        product_name: productName.trim() || label?.product_name || '',
        brand: brand.trim() || null,
        basis,
        serving_size_g: parsedValues.serving_size_g,
        serving_label: servingLabel.trim() || null,
        kcal: parsedValues.kcal,
        protein_g: parsedValues.protein_g,
        carb_g: parsedValues.carb_g,
        fat_g: parsedValues.fat_g,
        per_100g: per100gPreview,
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

  const handleSubmit = () => {
    if (saving || evalBusyRef.current) return;
    const cleanName = productName.trim();
    if (!cleanName) {
      setValidationErr('Vui lòng nhập tên sản phẩm.');
      return;
    }

    const { kcal, protein_g, carb_g, fat_g, serving_size_g } = parsedValues;
    if (
      kcal === null ||
      protein_g === null ||
      carb_g === null ||
      fat_g === null ||
      kcal < 0 ||
      protein_g < 0 ||
      carb_g < 0 ||
      fat_g < 0
    ) {
      setValidationErr('Vui lòng nhập đủ số kcal và Đạm / Tinh bột / Béo (≥ 0).');
      return;
    }

    if (basis === 'per_serving' && (!serving_size_g || serving_size_g <= 0)) {
      setValidationErr('Nhập khối lượng 1 khẩu phần (g) để quy đổi chuẩn /100g.');
      return;
    }

    if (!per100gPreview) {
      setValidationErr('Không quy đổi được dinh dưỡng về chuẩn /100g.');
      return;
    }

    setValidationErr(null);

    const validServingG =
      serving_size_g !== null && serving_size_g > 0 ? round1(serving_size_g) : null;
    const cleanBrand = brand.trim() || null;
    const cleanServingLabel =
      servingLabel.trim() || (validServingG ? `1 khẩu phần (${validServingG}g)` : null);

    onSave({
      name_vi: cleanName,
      kind: 'packaged',
      state: 'na',
      kcal_per_100g: per100gPreview.kcal,
      protein_per_100g: per100gPreview.protein_g,
      carb_per_100g: per100gPreview.carb_g,
      fat_per_100g: per100gPreview.fat_g,
      fiber_per_100g: 0,
      edible_ratio: 1,
      brand: cleanBrand,
      serving_size_g: validServingG,
      serving_label: cleanServingLabel,
      source: 'label',
      confidence: label?.confidence ?? 1,
    });
  };

  if (!visible) return null;

  const isLowConfidence = label !== null && label.confidence < 0.65;

  return (
    <PhotoReviewModal
      title={isSkeleton ? 'Đang đọc nhãn…' : 'Xác nhận nhãn dinh dưỡng'}
      description={!isSkeleton ? (
        <View style={styles.badgeRow}>
          <Text style={styles.labelReadText}>Đọc từ nhãn</Text>
          {isLowConfidence ? <Text style={styles.warnPillText}>Kiểm tra lại số</Text> : null}
        </View>
      ) : undefined}
      imageUri={imageUri}
      loadingLabel={isSkeleton ? 'Đang đọc năng lượng và các chất dinh dưỡng' : undefined}
      busy={saving}
      onClose={close}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {question ? <StatusBanner variant="warning" message={question} /> : null}
        {/* Nổi bật 2 nút chọn lớn: Trên 100g | Trên 1 khẩu phần */}
        <View style={styles.basisSection}>
          <Text style={styles.sectionLabel}>Số trên nhãn tính theo</Text>
          <View style={styles.basisRow} accessibilityRole="radiogroup">
            <Pressable
              style={[
                styles.basisBtn,
                basis === 'per_100g' && styles.basisBtnActive,
              ]}
              accessibilityState={{ checked: basis === 'per_100g', disabled: saving }}
              accessibilityRole="radio"
              disabled={saving}
              onPress={() => {
                setBasis('per_100g');
                setValidationErr(null);
              }}
            >
              <Text
                style={[
                  styles.basisBtnText,
                  basis === 'per_100g' && styles.basisBtnTextActive,
                ]}
              >
                Trên 100g
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.basisBtn,
                basis === 'per_serving' && styles.basisBtnActive,
              ]}
              accessibilityState={{ checked: basis === 'per_serving', disabled: saving }}
              accessibilityRole="radio"
              disabled={saving}
              onPress={() => {
                setBasis('per_serving');
                setValidationErr(null);
              }}
            >
              <Text
                style={[
                  styles.basisBtnText,
                  basis === 'per_serving' && styles.basisBtnTextActive,
                ]}
              >
                Trên 1 khẩu phần
              </Text>
            </Pressable>
          </View>

          <View style={[styles.servingRow, stackActions && styles.stacked]}>
            <View style={styles.servingSizeCol}>
              <Text style={styles.fieldLabel}>
                Khẩu phần (g){basis === 'per_serving' ? ' *' : ''}
              </Text>
              <TextInput
                editable={!saving}
                style={[
                  styles.input,
                  TABULAR_NUMS,
                  basis === 'per_serving' &&
                    (!parsedValues.serving_size_g ||
                      parsedValues.serving_size_g <= 0) &&
                    styles.inputHighlight,
                ]}
                accessibilityLabel="Khối lượng khẩu phần (g)"
                value={servingSizeText}
                onChangeText={(t) => {
                  setServingSizeText(t);
                  setValidationErr(null);
                }}
                keyboardType="decimal-pad"
                placeholder="vd 30"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>

            <View style={styles.servingLabelCol}>
              <Text style={styles.fieldLabel}>Tên khẩu phần</Text>
              <TextInput
                editable={!saving}
                style={styles.input}
                accessibilityLabel="Tên khẩu phần"
                value={servingLabel}
                onChangeText={setServingLabel}
                placeholder="vd 1 muỗng (30g)"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>
          </View>
        </View>

        {/* Tên sản phẩm & Hãng */}
        <View style={styles.cardGroup}>
          <View style={[styles.nameRow, stackActions && styles.stacked]}>
            <View style={styles.nameCol}>
              <Text style={styles.fieldLabel}>Tên sản phẩm *</Text>
              <TextInput
                editable={!saving}
                style={[styles.input, styles.nameInput]}
                accessibilityLabel="Tên sản phẩm"
                value={productName}
                onChangeText={(t) => {
                  setProductName(t);
                  setValidationErr(null);
                }}
                multiline
                textAlignVertical="top"
                placeholder="vd Whey Gold Standard"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>
            <View style={styles.brandCol}>
              <Text style={styles.fieldLabel}>Hãng</Text>
              <TextInput
                editable={!saving}
                style={styles.input}
                accessibilityLabel="Thương hiệu"
                value={brand}
                onChangeText={setBrand}
                placeholder="Tùy chọn"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>
          </View>
        </View>

        {/* Kcal & 3 Macro đọc từ nhãn */}
        <View style={styles.cardGroup}>
          <Text style={styles.sectionLabel}>
            {basis === 'per_100g'
              ? 'Số trên nhãn · 100 g'
              : `Số trên nhãn · 1 khẩu phần${
                  parsedValues.serving_size_g
                    ? ` (${round1(parsedValues.serving_size_g)}g)`
                    : ''
                }`}
          </Text>

          <View style={styles.macroGrid}>
            <View style={[styles.macroBox, styles.kcalBox]}>
              <Text style={styles.kcalTag}>Năng lượng (kcal)</Text>
              <TextInput
                editable={!saving}
                style={[styles.macroInput, TABULAR_NUMS]}
                accessibilityLabel="Năng lượng (kcal)"
                value={kcalText}
                onChangeText={(t) => {
                  setKcalText(t);
                  setValidationErr(null);
                }}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>

            <View style={[styles.macroBox, styles.proteinBox]}>
              <Text style={styles.proteinTag}>Đạm (g)</Text>
              <TextInput
                editable={!saving}
                style={[styles.macroInput, styles.proteinVal, TABULAR_NUMS]}
                accessibilityLabel="Đạm (g)"
                value={proteinText}
                onChangeText={(t) => {
                  setProteinText(t);
                  setValidationErr(null);
                }}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>

            <View style={[styles.macroBox, styles.carbBox]}>
              <Text style={styles.carbTag}>Tinh bột (g)</Text>
              <TextInput
                editable={!saving}
                style={[styles.macroInput, styles.carbVal, TABULAR_NUMS]}
                accessibilityLabel="Tinh bột (g)"
                value={carbText}
                onChangeText={(t) => {
                  setCarbText(t);
                  setValidationErr(null);
                }}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>

            <View style={[styles.macroBox, styles.fatBox]}>
              <Text style={styles.fatTag}>Béo (g)</Text>
              <TextInput
                editable={!saving}
                style={[styles.macroInput, styles.fatVal, TABULAR_NUMS]}
                accessibilityLabel="Béo (g)"
                value={fatText}
                onChangeText={(t) => {
                  setFatText(t);
                  setValidationErr(null);
                }}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={COLORS.inkSubtle}
              />
            </View>
          </View>
        </View>

        {/* Xem trước quy đổi chuẩn /100g tức thì */}
        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>Xem trước · trên 100 g</Text>
            {per100gPreview ? (
              <Text style={[styles.previewKcal, TABULAR_NUMS]}>
                {formatViNumber(per100gPreview.kcal)} kcal
              </Text>
            ) : (
              <Text style={styles.previewMissing}>Kiểm tra số dinh dưỡng và khối lượng khẩu phần</Text>
            )}
          </View>

          {per100gPreview ? (
            <View style={styles.previewMacros}>
              <View style={[styles.previewChip, { backgroundColor: COLORS.proteinSoft }]}>
                <Text style={[styles.previewChipText, { color: COLORS.protein }, TABULAR_NUMS]}>
                  Đạm {round1(per100gPreview.protein_g)}g
                </Text>
              </View>
              <View style={[styles.previewChip, { backgroundColor: COLORS.carbSoft }]}>
                <Text style={[styles.previewChipText, { color: COLORS.carb }, TABULAR_NUMS]}>
                  Bột {round1(per100gPreview.carb_g)}g
                </Text>
              </View>
              <View style={[styles.previewChip, { backgroundColor: COLORS.fatSoft }]}>
                <Text style={[styles.previewChipText, { color: COLORS.fat }, TABULAR_NUMS]}>
                  Béo {round1(per100gPreview.fat_g)}g
                </Text>
              </View>
            </View>
          ) : null}

          {quickTapPreview ? (
            <Text style={[styles.quickHint, TABULAR_NUMS]}>
              Ăn lại 1 chạm: {quickTapPreview.label} · {Math.round(quickTapPreview.kcal)} kcal ·{' '}
              {quickTapPreview.protein_g}g đạm
            </Text>
          ) : null}
        </View>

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
        <StatusBanner variant="error" message={validationErr ?? saveError ?? ''} />
      ) : null}
      <View style={[styles.footer, stackActions && styles.stacked]}>
        <PrimaryButton
          label="Hủy"
          variant="secondary"
          fullWidth={false}
          style={styles.secondary}
          disabled={saving}
          onPress={close}
        />
        <PrimaryButton
          label="Lưu món riêng"
          fullWidth={false}
          style={styles.primary}
          loading={savingToDatabase}
          disabled={saving || !per100gPreview}
          onPress={handleSubmit}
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
  labelReadText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.brandDark,
  },
  warnPill: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  warnPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.amberDark,
  },
  scroll: {
    flexShrink: 1,
  },
  scrollContent: {
    gap: 12,
    paddingBottom: 12,
  },
  basisSection: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    padding: 14,
    gap: 10,
  },
  sectionLabel: TYPOGRAPHY.bodyStrong,
  basisRow: {
    flexDirection: 'row',
    gap: 8,
  },
  basisBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.control,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  basisBtnActive: {
    borderColor: COLORS.brand,
    backgroundColor: COLORS.brand,
  },
  basisBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.inkSecondary,
  },
  basisBtnTextActive: {
    color: '#FFFFFF',
  },
  servingRow: {
    flexDirection: 'row',
    gap: 8,
  },
  servingSizeCol: {
    flex: 0.9,
    gap: 4,
  },
  servingLabelCol: {
    flex: 1.4,
    gap: 4,
  },
  cardGroup: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 8,
  },
  nameCol: {
    flex: 1.5,
    gap: 4,
  },
  brandCol: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  input: {
    minHeight: 44,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.control,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  nameInput: {
    lineHeight: 20,
    maxHeight: 100,
  },
  inputHighlight: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  macroBox: {
    flexBasis: '46%',
    flexGrow: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
    borderWidth: 1,
  },
  kcalBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  proteinBox: {
    backgroundColor: COLORS.proteinSoft,
    borderColor: '#DBEAFE',
  },
  carbBox: {
    backgroundColor: COLORS.carbSoft,
    borderColor: '#FDE68A',
  },
  fatBox: {
    backgroundColor: COLORS.fatSoft,
    borderColor: '#FECDD3',
  },
  kcalTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  proteinTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.protein,
  },
  carbTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.carb,
  },
  fatTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.fat,
  },
  macroInput: {
    minHeight: 44,
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    paddingVertical: 2,
  },
  proteinVal: {
    color: COLORS.protein,
  },
  carbVal: {
    color: COLORS.carb,
  },
  fatVal: {
    color: COLORS.fat,
  },
  previewCard: {
    backgroundColor: COLORS.sageSoft,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  previewHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.inkSecondary,
  },
  previewKcal: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.ink,
  },
  previewMissing: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amber,
  },
  previewMacros: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  previewChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  previewChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  quickHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.brandDark,
  },
  primary: { flexGrow: 1.6 },
  secondary: { flexGrow: 1 },
  stacked: { flexDirection: 'column' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  pressed: {
    opacity: 0.82,
  },
  evalWrap: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 4,
  },
  evalBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceSubtle,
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

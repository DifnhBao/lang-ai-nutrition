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
import { normalizeLabelToPer100g, round1 } from '../shared/nutrition';
import type { LabelReading, ParseResponse } from '../shared/schemas/parse';
import type { CommitCustomFoodInput } from '../shared/schemas/rpc';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, formatViNumber, RADII, TABULAR_NUMS } from '../theme/tokens';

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

  const keyboardHeight = useKeyboardHeight();
  const pulseAnim = useRef(new Animated.Value(0.45)).current;

  const label = parseResult?.label ?? null;
  const isSkeleton = loading && !label;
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

          {/* Header gọn 1 hàng */}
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
                  {isSkeleton ? 'Đang đọc nhãn...' : 'Xác nhận nhãn'}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={styles.labelReadPill}>
                    <Text style={styles.labelReadText}>Đọc từ nhãn</Text>
                  </View>
                  {isLowConfidence ? (
                    <View style={styles.warnPill}>
                      <Text style={styles.warnPillText}>Kiểm tra lại số</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            <Pressable
              style={styles.closeBtn}
              disabled={saving}
              onPress={close}
              accessibilityLabel="Đóng thẻ xác nhận nhãn"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {isSkeleton ? (
            <View style={styles.skeletonWrap}>
              <Animated.View style={[styles.skelPillRow, { opacity: pulseAnim }]}>
                <View style={styles.skelToggle} />
                <View style={styles.skelToggle} />
              </Animated.View>
              <Animated.View style={[styles.skelBox, { opacity: pulseAnim }]} />
              <Animated.View style={[styles.skelMacroGrid, { opacity: pulseAnim }]}>
                <View style={styles.skelMacroCard} />
                <View style={styles.skelMacroCard} />
              </Animated.View>
              <Animated.View style={[styles.skelPreview, { opacity: pulseAnim }]} />
              <Text style={styles.skelCaption}>Đang tách kcal, đạm, tinh bột, béo...</Text>
            </View>
          ) : (
            <>
              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
              >
                {question ? (
                  <View style={styles.questionBox}>
                    <Text style={styles.questionText}>{question}</Text>
                  </View>
                ) : null}

                {/* Nổi bật 2 nút chọn lớn: Trên 100g | Trên 1 khẩu phần */}
                <View style={styles.basisSection}>
                  <Text style={styles.sectionLabel}>Số trên nhãn tính theo</Text>
                  <View style={styles.basisRow}>
                    <Pressable
                      style={[
                        styles.basisBtn,
                        basis === 'per_100g' && styles.basisBtnActive,
                      ]}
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

                  <View style={styles.servingRow}>
                    <View style={styles.servingSizeCol}>
                      <Text style={styles.fieldLabel}>
                        Khẩu phần (g){basis === 'per_serving' ? ' *' : ''}
                      </Text>
                      <TextInput
                        style={[
                          styles.input,
                          TABULAR_NUMS,
                          basis === 'per_serving' &&
                            (!parsedValues.serving_size_g ||
                              parsedValues.serving_size_g <= 0) &&
                            styles.inputHighlight,
                        ]}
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
                        style={styles.input}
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
                  <View style={styles.nameRow}>
                    <View style={styles.nameCol}>
                      <Text style={styles.fieldLabel}>Tên sản phẩm *</Text>
                      <TextInput
                        style={[styles.input, styles.nameInput]}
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
                        style={styles.input}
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
                      ? 'Dinh dưỡng trên 100g'
                      : `Dinh dưỡng trên 1 khẩu phần${
                          parsedValues.serving_size_g
                            ? ` (${round1(parsedValues.serving_size_g)}g)`
                            : ''
                        }`}
                  </Text>

                  <View style={styles.macroGrid}>
                    <View style={[styles.macroBox, styles.kcalBox]}>
                      <Text style={styles.kcalTag}>Năng lượng (kcal)</Text>
                      <TextInput
                        style={[styles.macroInput, TABULAR_NUMS]}
                        value={kcalText}
                        onChangeText={(t) => {
                          setKcalText(t);
                          setValidationErr(null);
                        }}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={COLORS.inkSubtle}
                      />
                    </View>

                    <View style={[styles.macroBox, styles.proteinBox]}>
                      <Text style={styles.proteinTag}>Đạm (g)</Text>
                      <TextInput
                        style={[styles.macroInput, styles.proteinVal, TABULAR_NUMS]}
                        value={proteinText}
                        onChangeText={(t) => {
                          setProteinText(t);
                          setValidationErr(null);
                        }}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={COLORS.inkSubtle}
                      />
                    </View>

                    <View style={[styles.macroBox, styles.carbBox]}>
                      <Text style={styles.carbTag}>Tinh bột (g)</Text>
                      <TextInput
                        style={[styles.macroInput, styles.carbVal, TABULAR_NUMS]}
                        value={carbText}
                        onChangeText={(t) => {
                          setCarbText(t);
                          setValidationErr(null);
                        }}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={COLORS.inkSubtle}
                      />
                    </View>

                    <View style={[styles.macroBox, styles.fatBox]}>
                      <Text style={styles.fatTag}>Béo (g)</Text>
                      <TextInput
                        style={[styles.macroInput, styles.fatVal, TABULAR_NUMS]}
                        value={fatText}
                        onChangeText={(t) => {
                          setFatText(t);
                          setValidationErr(null);
                        }}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={COLORS.inkSubtle}
                      />
                    </View>
                  </View>
                </View>

                {/* Xem trước quy đổi chuẩn /100g tức thì */}
                <View style={styles.previewCard}>
                  <View style={styles.previewHeader}>
                    <Text style={styles.previewTitle}>Quy đổi chuẩn / 100g</Text>
                    {per100gPreview ? (
                      <Text style={[styles.previewKcal, TABULAR_NUMS]}>
                        {formatViNumber(per100gPreview.kcal)} kcal
                      </Text>
                    ) : (
                      <Text style={styles.previewMissing}>Thiếu số khẩu phần</Text>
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
                    <Text style={[styles.quickHint, TABULAR_NUMS]} numberOfLines={1}>
                      Ăn lại 1 chạm: {quickTapPreview.label} · {Math.round(quickTapPreview.kcal)} kcal ·{' '}
                      {quickTapPreview.protein_g}g đạm
                    </Text>
                  ) : null}
                </View>

                {validationErr || saveError ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{validationErr ?? saveError}</Text>
                  </View>
                ) : null}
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

              {/* Vùng nút hành động dưới cùng (ngón cái) */}
              <View style={styles.footer}>
                <Pressable
                  style={({ pressed }) => [
                    styles.cancelBtn,
                    pressed && styles.pressed,
                  ]}
                  disabled={saving}
                  onPress={close}
                >
                  <Text style={styles.cancelBtnText}>Hủy</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.saveBtn,
                    (saving || !per100gPreview) && styles.saveBtnDisabled,
                    pressed && !saving && per100gPreview && styles.pressed,
                  ]}
                  disabled={saving || !per100gPreview}
                  onPress={handleSubmit}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>Lưu món riêng</Text>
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
    maxHeight: '92%',
    paddingTop: 10,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headerTitles: {
    gap: 4,
    flex: 1,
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
  labelReadPill: {
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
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
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  skeletonWrap: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  skelPillRow: {
    flexDirection: 'row',
    gap: 10,
  },
  skelToggle: {
    flex: 1,
    height: 48,
    borderRadius: RADII.control,
    backgroundColor: COLORS.border,
  },
  skelBox: {
    height: 68,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skelMacroGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  skelMacroCard: {
    flex: 1,
    height: 76,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skelPreview: {
    height: 82,
    borderRadius: RADII.card,
    backgroundColor: COLORS.border,
  },
  skelCaption: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  scroll: {
    maxHeight: 520,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 20,
  },
  questionBox: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  questionText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  basisSection: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    padding: 14,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
  },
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
    minHeight: 42,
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
    maxHeight: 68,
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
    width: '48.5%',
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
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  previewHeader: {
    flexDirection: 'row',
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
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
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
  cancelBtn: {
    flex: 0.9,
    minHeight: 50,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.inkSecondary,
  },
  saveBtn: {
    flex: 1.6,
    minHeight: 50,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: COLORS.borderStrong,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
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
    minHeight: 36,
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

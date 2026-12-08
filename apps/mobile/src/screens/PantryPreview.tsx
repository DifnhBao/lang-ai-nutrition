import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { LabelConfirmCard } from '../components/LabelConfirmCard';
import { PantryContent } from '../components/PantryContent';
import { PendingDraftsBanner } from '../components/PendingDraftsBanner';
import { ReceiptConfirmCard, type ReceiptAction } from '../components/ReceiptConfirmCard';
import { PrimaryButton, StatusBanner } from '../components/ui';
import type { PantryItemWithFood } from '../lib/api';
import { buildCookDraftFromReceiptItems, buildDraftFromPantryItems } from '../lib/pantryDraft';
import { vnNorm } from '../shared/units';
import type { FoodCandidate, ParsedItem, ParseResponse } from '../shared/schemas/parse';
import { COLORS, SPACE } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { CameraCaptureView, type CameraCaptureMode } from './CameraCaptureModal';

type PantryFixture = 'active' | 'archived' | 'empty';
type FixtureModal = 'camera' | 'receipt' | 'label' | 'confirmation';
type ReviewKind = 'receipt' | 'label' | 'meal';
type FixtureSaveAction = ReceiptAction | 'label';

const FIXTURE_USER = '00000000-0000-4000-8000-000000000008';
const CHICKEN_ID = '00000000-0000-4000-8000-000000000801';
const TOFU_ID = '00000000-0000-4000-8000-000000000802';
const TOMATO_ID = '00000000-0000-4000-8000-000000000803';

const FOODS: FoodCandidate[] = [
  { food_id: CHICKEN_ID, name_vi: 'Ức gà phi lê bỏ da', state: 'raw', source: 'vn_fct', score: 0.92, in_pantry: true, is_custom: false,
    per_100g: { kcal: 120, protein_g: 22.5, carb_g: 0, fat_g: 2.6, edible_ratio: 1 } },
  { food_id: TOFU_ID, name_vi: 'Đậu phụ trắng', state: 'na', source: 'vn_fct', score: 0.86, in_pantry: true, is_custom: false,
    per_100g: { kcal: 76, protein_g: 8, carb_g: 1.9, fat_g: 4.8, edible_ratio: 1 } },
  { food_id: TOMATO_ID, name_vi: 'Cà chua bi đỏ dùng cho món salad hoặc nấu canh rau củ', state: 'raw', source: 'vn_fct', score: 0.79, in_pantry: false, is_custom: false,
    per_100g: { kcal: 18, protein_g: 0.9, carb_g: 3.9, fat_g: 0.2, edible_ratio: 1 } },
];

const PANTRY: PantryItemWithFood[] = FOODS.map((candidate, index) => ({
  id: `00000000-0000-4000-8000-0000000008${index}0`,
  client_id: `00000000-0000-4000-8000-0000000008${index}1`,
  user_id: FIXTURE_USER,
  food_id: candidate.food_id,
  archived: index === 1,
  purchased_grams: [500.5, 300, null][index],
  purchased_at: '2026-12-06T03:00:00.000Z',
  store: index === 0 ? 'bhx' : index === 1 ? 'market' : 'maxidi',
  food: {
    id: candidate.food_id, name_vi: candidate.name_vi, state: candidate.state,
    source: candidate.source, kcal_per_100g: candidate.per_100g.kcal,
    protein_per_100g: candidate.per_100g.protein_g, carb_per_100g: candidate.per_100g.carb_g,
    fat_per_100g: candidate.per_100g.fat_g, edible_ratio: 1, cooked_yield_factor: null,
  },
}));

const META: ParseResponse['meta'] = {
  model: 'local_draft', escalated: false, latency_ms: { llm: 0, embed: 0, match: 0, total: 0 },
};

function receiptFixture(mixed: boolean): ParseResponse {
  const items = Array.from({ length: mixed ? 3 : 9 }, (_, index): ParsedItem => {
    const candidate = FOODS[index % FOODS.length];
    const unknown = mixed && index === 1;
    return {
      raw_name: unknown ? 'DAU HG 016' : ['UC GA PHI LE', 'DAU PHU', 'CA CHUA BI DO'][index % 3],
      grams: 155 + 50 * index,
      state: candidate.state,
      confidence: unknown ? 0.49 : 0.9,
      match: unknown ? { candidates: [FOODS[1], FOODS[2]] } :
        { food_id: candidate.food_id, candidates: [candidate] },
      nutrition: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
      flags: unknown ? ['low_confidence'] : [],
    };
  });
  return {
    request_id: '00000000-0000-4000-8000-000000008801',
    intent: 'purchase', store_detected: 'bhx', items, meta: META,
    questions: mixed ? ['Kiểm tra dòng viết tắt trên hóa đơn.'] : [],
  };
}

function labelFixture(perServing: boolean): ParseResponse {
  return {
    request_id: '00000000-0000-4000-8000-000000008802',
    intent: 'label', items: [], meta: META,
    label: {
      product_name: 'Sữa yến mạch mẫu', brand: 'Mẫu LẠNG',
      basis: perServing ? 'per_serving' : 'per_100g',
      serving_size_g: 30, serving_label: '1 khẩu phần',
      kcal: 110, protein_g: 4, carb_g: 18, fat_g: 2, confidence: 0.63,
    },
  };
}

function searchFixture(query: string, limit?: number): Promise<FoodCandidate[]> {
  const normalized = vnNorm(query);
  return Promise.resolve(FOODS.filter((food) => vnNorm(food.name_vi).includes(normalized)).slice(0, limit));
}

const NOOP = () => undefined;

export function PantryPreview({ onBack }: { onBack: () => void }) {
  const [page, setPage] = useState<'pantry' | 'supporting'>('pantry');
  const [pantry, setPantry] = useState(PANTRY);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [preparingDraft, setPreparingDraft] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modal, setModal] = useState<FixtureModal | null>(null);
  const [confirmationMounted, setConfirmationMounted] = useState(false);
  const [draft, setDraft] = useState<ParseResponse | null>(null);
  const [saving, setSaving] = useState<FixtureSaveAction | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [mode, setMode] = useState<CameraCaptureMode>('receipt');
  const [cameraState, setCameraState] = useState<'permission' | 'live' | 'preview'>('live');
  const [capturing, setCapturing] = useState(false);
  const [reviewKind, setReviewKind] = useState<ReviewKind>('receipt');
  const [hasReview, setHasReview] = useState(true);
  const [failedCount, setFailedCount] = useState(2);
  const [syncing, setSyncing] = useState(false);
  const fixtureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(new Set<string>());

  const after = (callback: () => void) => {
    if (fixtureTimer.current !== null) clearTimeout(fixtureTimer.current);
    fixtureTimer.current = setTimeout(() => {
      fixtureTimer.current = null;
      callback();
    }, 700);
  };

  useEffect(() => () => {
    if (fixtureTimer.current !== null) clearTimeout(fixtureTimer.current);
  }, []);

  useEffect(() => {
    if (modal || confirmationMounted) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [modal, confirmationMounted, onBack]);

  const open = (next: FixtureModal, result: ParseResponse | null) => {
    setSaveError(null);
    setDraft(result);
    if (next === 'confirmation') setConfirmationMounted(true);
    setModal(next);
  };

  const close = () => {
    if (saving) return;
    setModal(null);
    setDraft(null);
  };

  const pantryBusy = loading || busyItemId !== null || preparingDraft;

  const load = (fixture: PantryFixture, fail = false) => {
    if (pantryBusy) return;
    setLoading(true);
    setLoadError(null);
    setNotice(null);
    after(() => {
      setLoading(false);
      setSelectedIds({});
      if (fail) {
        setPantry([]);
        setLoadError('Lỗi tải Tủ đồ mô phỏng.');
      } else {
        setPantry(fixture === 'empty' ? [] : fixture === 'archived' ? PANTRY.map((item) => ({ ...item, archived: true })) : PANTRY);
      }
    });
  };

  const changeArchive = (item: PantryItemWithFood, archived: boolean) => {
    if (pantryBusy) return;
    setBusyItemId(item.id);
    after(() => {
      setPantry((current) => current.map((row) => row.id === item.id ? { ...row, archived } : row));
      setSelectedIds((current) => ({ ...current, [item.id]: false }));
      setNotice(archived ? 'Đã lưu trữ nguyên liệu mẫu.' : 'Đã khôi phục nguyên liệu mẫu.');
      setBusyItemId(null);
    });
  };

  const showCamera = (initial: CameraCaptureMode, permissionFixture = false) => {
    if (pantryBusy) return;
    setMode(initial);
    setCameraState(permissionFixture ? 'permission' : 'live');
    open('camera', null);
  };

  const simulateSave = (action: FixtureSaveAction, then: () => void) => {
    if (saving) return;
    setSaving(action);
    setSaveError(null);
    after(() => {
      setSaving(null);
      if (!attempts.current.has(action)) {
        attempts.current.add(action);
        setSaveError('Lỗi lưu mô phỏng. Bấm lại để dùng dữ liệu đã sửa.');
        return;
      }
      then();
    });
  };

  const prepareDraft = (intent: 'meal' | 'cook') => {
    setPreparingDraft(true);
    after(() => {
      const items = pantry.filter((item) => !item.archived && selectedIds[item.id]);
      open('confirmation', buildDraftFromPantryItems({ mode: intent, pantryItems: items }));
      setPreparingDraft(false);
    });
  };

  const reviewNext = () => {
    setHasReview(false);
    if (reviewKind === 'receipt') open('receipt', receiptFixture(true));
    else if (reviewKind === 'label') open('label', labelFixture(true));
    else open('confirmation', buildDraftFromPantryItems({ mode: 'meal', pantryItems: PANTRY.slice(0, 1) }));
  };

  const localConfirmation = (message: string) => {
    setModal(null);
    setDraft(null);
    setNotice(message);
  };

  return (
    <View style={[styles.screen, page === 'pantry' && styles.pantryViewport]}>
      <View style={styles.header}>
        <PrimaryButton label="Quay lại Prototype" variant="ghost" size="md" fullWidth={false} onPress={onBack} />
        <Text style={TYPOGRAPHY.sectionTitle}>13. Tủ đồ & giao diện hỗ trợ V2</Text>
        <View style={styles.buttons}>
          <PrimaryButton label="Tủ đồ" variant={page === 'pantry' ? 'primary' : 'secondary'} size="md" fullWidth={false} disabled={pantryBusy} onPress={() => setPage('pantry')} />
          <PrimaryButton label="Giao diện hỗ trợ" variant={page === 'supporting' ? 'primary' : 'secondary'} size="md" fullWidth={false} disabled={pantryBusy} onPress={() => setPage('supporting')} />
        </View>
      </View>

      {page === 'pantry' ? (
        <>
          <View style={styles.fixtureButtons}>
            <PrimaryButton label="Có dữ liệu" variant="secondary" size="md" fullWidth={false} disabled={pantryBusy} onPress={() => load('active')} />
            <PrimaryButton label="Trống" variant="secondary" size="md" fullWidth={false} disabled={pantryBusy} onPress={() => load('empty')} />
            <PrimaryButton label="Lưu trữ" variant="secondary" size="md" fullWidth={false} disabled={pantryBusy} onPress={() => load('archived')} />
            <PrimaryButton label="Lỗi tải" variant="secondary" size="md" fullWidth={false} disabled={pantryBusy} onPress={() => load('active', true)} />
          </View>
          <PantryContent
            activeItems={pantry.filter((item) => !item.archived)}
            archivedItems={pantry.filter((item) => item.archived)}
            selectedIds={selectedIds}
            busyItemId={busyItemId}
            preparingDraft={preparingDraft}
            loading={loading}
            dataReady={!loading && !loadError}
            refreshing={false}
            loadError={loadError}
            actionError={null}
            statusToast={notice}
            onRefresh={() => load('active')}
            onRetry={() => load('active')}
            onScan={() => showCamera('receipt')}
            onToggle={(id) => setSelectedIds((current) => ({ ...current, [id]: !current[id] }))}
            onArchive={(item) => changeArchive(item, true)}
            onRestore={(item) => changeArchive(item, false)}
            onClearSelection={() => setSelectedIds({})}
            onPrepare={prepareDraft}
          />
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.menu}>
          {notice ? <StatusBanner variant="success" message={notice} /> : null}
          <Text style={TYPOGRAPHY.sectionTitle}>Hóa đơn và nhãn</Text>
          <PrimaryButton label="Hóa đơn nhiều dòng" variant="secondary" onPress={() => open('receipt', receiptFixture(false))} />
          <PrimaryButton label="Hóa đơn có dòng chưa khớp" variant="secondary" onPress={() => open('receipt', receiptFixture(true))} />
          <PrimaryButton label="Nhãn theo 100 g" variant="secondary" onPress={() => open('label', labelFixture(false))} />
          <PrimaryButton label="Nhãn theo khẩu phần" variant="secondary" onPress={() => open('label', labelFixture(true))} />
          <PrimaryButton label="Máy ảnh và quyền mô phỏng" variant="secondary" onPress={() => showCamera('label', true)} />

          <Text style={TYPOGRAPHY.sectionTitle}>Bản nháp offline mô phỏng</Text>
          <View style={styles.buttons}>
            {(['receipt', 'label', 'meal'] as const).map((kind) => (
              <PrimaryButton
                key={kind}
                label={{ receipt: 'Hóa đơn', label: 'Nhãn', meal: 'Bữa ăn' }[kind]}
                variant={reviewKind === kind ? 'primary' : 'secondary'}
                size="md"
                fullWidth={false}
                onPress={() => {
                  setReviewKind(kind);
                  setHasReview(true);
                }}
              />
            ))}
          </View>
          <PendingDraftsBanner needsReviewCount={hasReview ? 1 : 0} queuedCount={0} processingCount={0} failedCount={0}
            onReviewNext={reviewNext} onRetrySync={NOOP} onRetryFailed={NOOP} onClearFailed={NOOP} />
          <PendingDraftsBanner needsReviewCount={0} queuedCount={2} processingCount={syncing ? 1 : 0} failedCount={0}
            onReviewNext={NOOP} onRetrySync={() => setSyncing(true)} onRetryFailed={NOOP} onClearFailed={NOOP} />
          <PendingDraftsBanner needsReviewCount={0} queuedCount={0} processingCount={0} failedCount={failedCount}
            onReviewNext={NOOP} onRetrySync={NOOP} onRetryFailed={() => { setFailedCount(0); setSyncing(true); }} onClearFailed={() => setFailedCount(0)} />
          <PrimaryButton label="Đặt lại hàng đợi mẫu" variant="ghost" onPress={() => {
            setHasReview(true);
            setFailedCount(2);
            setSyncing(false);
          }} />
        </ScrollView>
      )}

      {modal === 'camera' ? (
        <Modal animationType="none" visible statusBarTranslucent onRequestClose={() => { if (!capturing) close(); }}>
          <CameraCaptureView
            mode={mode}
            permission={{ granted: cameraState !== 'permission', canAskAgain: true }}
            cameraReady
            torchOn={false}
            capturing={capturing}
            errorMsg={null}
            preview={cameraState === 'preview' ? { width: 1024, height: 768, sizeKb: 110 } : null}
            camera={<View style={styles.cameraPlaceholder}><Text style={styles.cameraText}>Khung máy ảnh mô phỏng</Text></View>}
            previewSource={cameraState === 'preview' ? require('../../assets/illustrations/fallbacks/packaged-item.png') : undefined}
            onModeChange={setMode}
            onClose={close}
            onToggleTorch={NOOP}
            onRequestPermission={() => setCameraState('live')}
            onOpenSettings={NOOP}
            onTakePicture={() => {
              setCapturing(true);
              after(() => { setCapturing(false); setCameraState('preview'); });
            }}
            onRetake={() => setCameraState('live')}
            onConfirmPhoto={() => mode === 'receipt'
              ? open('receipt', receiptFixture(true))
              : open('label', labelFixture(true))}
          />
        </Modal>
      ) : null}
      <ReceiptConfirmCard
        visible={modal === 'receipt'}
        parseResult={modal === 'receipt' ? draft : null}
        saving={saving === 'label' ? null : saving}
        saveError={saveError}
        searchFoods={searchFixture}
        onCancel={close}
        onSaveToPantry={(payload) => simulateSave('pantry', () =>
          localConfirmation(`Lưu mô phỏng ${payload.items.length} nguyên liệu vào Tủ đồ.`))}
        onCookNow={(rows) => simulateSave('cook', () => open('confirmation',
          buildCookDraftFromReceiptItems({ rows, defaultOilG: 10, oilFood: null })))}
      />
      <LabelConfirmCard
        visible={modal === 'label'}
        parseResult={modal === 'label' ? draft : null}
        saving={Boolean(saving)}
        saveError={saveError}
        onCancel={close}
        onSave={(food) => simulateSave('label', () => localConfirmation(`Lưu mô phỏng · ${food.name_vi}`))}
      />
      <ConfirmationCard
        visible={modal === 'confirmation'}
        parseResult={modal === 'confirmation' ? draft : null}
        loading={false}
        inputKind="text"
        saving={Boolean(saving)}
        saveError={saveError}
        onDismissed={() => setConfirmationMounted(false)}
        onCancel={close}
        onSave={() => localConfirmation('Đã xác nhận bản nháp bữa ăn mẫu.')}
        onSavePot={() => localConfirmation('Đã xác nhận bản nháp Nồi mẫu.')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  // Mục 13 không có tab bar ở dưới để tách nút khỏi vùng cử chỉ.
  pantryViewport: { paddingBottom: Platform.OS === 'android' ? SPACE.lg : 0 },
  header: { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.sm, gap: SPACE.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  fixtureButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, paddingHorizontal: SPACE.lg },
  menu: { padding: SPACE.lg, gap: SPACE.sm },
  cameraPlaceholder: { alignItems: 'center', paddingTop: SPACE.lg },
  cameraText: { ...TYPOGRAPHY.body, color: COLORS.inkOnForest },
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { compileFunction } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import * as nutrition from '../src/shared/nutrition.ts';
import * as units from '../src/shared/units.ts';
import * as formatters from '../src/theme/formatters.ts';

const file = (path) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const styleSheet = { create: (styles) => styles, absoluteFill: {} };
const rn = new Proxy({
  StyleSheet: styleSheet,
  useWindowDimensions: () => ({ width: 360, fontScale: 1.5 }),
  Platform: { OS: 'android' },
}, { get: (object, key) => object[key] ?? key });
const ui = { PrimaryButton: 'PrimaryButton', StatusBanner: 'StatusBanner', SurfaceCard: 'SurfaceCard' };
const illustrations = { AppIcon: 'AppIcon', FoodIllustration: 'FoodIllustration' };
const typography = { TYPOGRAPHY: {} };

function element(type, props, ...children) {
  return { type, props: { ...props, children } };
}

function load(path, dependencies) {
  const compiled = ts.transpileModule(file(path), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React, esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  compileFunction(compiled, ['require', 'exports', '__DEV__'])((id) => {
    assert.ok(Object.hasOwn(dependencies, id), 'Unexpected dependency ' + id);
    return dependencies[id];
  }, exports, false);
  return exports;
}

// Evaluate production event handlers and re-render their state. Native layout and window dismissal need device QA.
function component(path, name, overrides = {}) {
  const hooks = [];
  let cursor = 0;
  let effects = [];
  let dirty = false;
  let tree = null;
  const react = {
    createElement: element,
    Fragment: 'Fragment',
    useState(initial) {
      const slot = cursor++;
      if (!(slot in hooks)) hooks[slot] = typeof initial === 'function' ? initial() : initial;
      return [hooks[slot], (value) => {
        const next = typeof value === 'function' ? value(hooks[slot]) : value;
        if (Object.is(next, hooks[slot])) return;
        hooks[slot] = next;
        dirty = true;
      }];
    },
    useRef(initial) {
      const slot = cursor++;
      return (hooks[slot] ??= { current: initial });
    },
    useMemo(fn) { return fn(); },
    useCallback(fn, deps) {
      const slot = cursor++;
      if (changed(deps, hooks[slot]?.deps)) hooks[slot] = { fn, deps };
      return hooks[slot].fn;
    },
    useEffect(effect, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!changed(deps, previous?.deps)) return;
      effects.push(() => {
        previous?.cleanup?.();
        hooks[slot] = { deps, cleanup: effect() };
      });
    },
  };
  const components = load(path, { react, 'react-native': rn, ...overrides });
  return {
    render(props) {
      do {
        cursor = 0;
        effects = [];
        dirty = false;
        tree = components[name](props);
        effects.forEach((effect) => effect());
      } while (dirty);
      return tree;
    },
    dispose() { hooks.forEach((entry) => entry?.cleanup?.()); },
  };
}

function changed(current, previous) {
  return !current || !previous || current.length !== previous.length ||
    current.some((item, index) => !Object.is(item, previous[index]));
}

function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...nodes(tree.props.children)];
}

function content(tree) {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (Array.isArray(tree)) return tree.map(content).join('');
  if (!tree || typeof tree !== 'object') return '';
  return tree.props.label ?? content(tree.props.children);
}

function find(tree, predicate) {
  const result = nodes(tree).find(predicate);
  assert.ok(result, 'Expected element missing from ' + content(tree));
  return result;
}

const named = (tree, label) => find(tree, (node) => node.props.accessibilityLabel === label);
const action = (tree, label) => find(tree, (node) =>
  (node.props.onPress || node.type === 'PrimaryButton') && content(node) === label);

const api = {
  createClientUuid: randomUUID,
  getVietnamDateKey: (date) => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10),
};
const pantryDraft = load('lib/pantryDraft.ts', { '../shared/nutrition': nutrition, '../shared/units': units, './api': api });
const resolver = load('assets/illustrationResolver.ts', {});
const presentation = load('lib/pantryPresentation.ts', {
  '../assets/illustrationResolver': resolver, './pantryDraft': pantryDraft, '../theme/formatters': formatters,
});
const tokens = load('theme/tokens.ts', { './formatters': formatters });
const cardDependencies = {
  './ui': ui, './illustrations': illustrations, './PhotoReviewModal': { PhotoReviewModal: 'PhotoReviewModal' },
  '../theme/tokens': tokens, '../theme/typography': typography, '../shared/nutrition': nutrition,
  '../lib/pantryDraft': pantryDraft,
  '../lib/pantryPresentation': presentation,
  '../lib/api': { searchFoodsLocalOrRemote: () => assert.fail('Unexpected network search') },
};
const candidate = (name_vi, food_id = randomUUID()) => ({
  food_id, name_vi, state: 'raw', source: 'vn_fct', in_pantry: false, is_custom: false, score: 0.9,
  per_100g: { kcal: 80, protein_g: 8, carb_g: 2, fat_g: 4, edible_ratio: 1 },
});
const known = candidate('Ức gà phi lê');
const replacement = candidate('Đậu phụ trắng');
const tomato = candidate('Cà chua đỏ');
const receiptId = '00000000-0000-4000-8000-000000008800';
const sampleItem = {
  raw_name: 'UC GA', state: 'raw', grams: 150, confidence: 0.9,
  match: { food_id: known.food_id, candidates: [known] },
  nutrition: { kcal: 100, protein_g: 12, carb_g: 0, fat_g: 2 }, flags: [],
};
const receipt = {
  request_id: receiptId, intent: 'purchase', store_detected: 'maxidi',
  items: [sampleItem, { ...sampleItem, raw_name: 'DAU HG', confidence: 0.5, match: { candidates: [replacement] } }],
};
const labelDraft = {
  request_id: randomUUID(), intent: 'label',
  label: {
    product_name: 'Sữa mẫu', brand: 'Hãng mẫu', basis: 'per_serving', serving_size_g: 25,
    serving_label: '1 phần', kcal: 120, protein_g: 10, carb_g: 10, fat_g: 4, confidence: 0.9,
  },
};
const purchased = {
  id: randomUUID(), purchased_grams: 420.5, raw_label: 'UC GA', store: 'bhx', purchased_at: '2026-12-06T22:40:00Z',
  food: {
    id: known.food_id, name_vi: known.name_vi, state: known.state, source: known.source,
    kcal_per_100g: 80, protein_per_100g: 8, carb_per_100g: 2, fat_per_100g: 4, edible_ratio: 1,
  },
};
const noOp = () => {};

test('Pantry presents actual purchase grams and source; empty, loading and error are distinct', () => {
  assert.deepEqual(presentation.pantryRowDetails(purchased, new Date('2026-12-07T04:00:00Z')), {
    name: known.name_vi, purchaseWeight: 'Đã mua 420,5 g', purchaseSource: 'Bách Hóa Xanh · Hôm nay',
  });
  assert.deepEqual(presentation.pantryRowDetails({ ...purchased, food: null, store: null, purchased_at: 'bad', purchased_grams: null }),
    { name: 'UC GA', purchaseWeight: null, purchaseSource: '' });
  const state = { loading: false, dataReady: true, loadError: null, count: 0 };
  assert.equal(presentation.pantryListState(state), 'empty');
  assert.equal(presentation.pantryListState({ ...state, count: 3 }), 'list');
  assert.equal(presentation.pantryListState({ ...state, loading: true }), 'loading');
  assert.equal(presentation.pantryListState({ ...state, dataReady: false }), 'loading');
  assert.equal(presentation.pantryListState({ ...state, dataReady: false, loadError: 'Offline' }), 'error');
});

test('Pantry tabs, counts, selection and restore use the loaded rows and supplied callbacks', () => {
  const view = component('components/PantryContent.tsx', 'PantryContent', {
    './ui': ui, './illustrations': illustrations, '../theme/tokens': tokens, '../theme/typography': typography,
    '../lib/pantryPresentation': presentation,
  });
  const archived = { ...purchased, id: randomUUID(), archived: true };
  const calls = [];
  const props = {
    activeItems: [purchased], archivedItems: [archived], selectedIds: {}, preparingDraft: false,
    dataReady: true, loading: false, refreshing: false, loadError: null, actionError: null,
    onRefresh: () => calls.push('refresh'), onToggle: (id) => calls.push(id),
    onRestore: (item) => calls.push(item.id), onPrepare: (intent) => calls.push(intent),
    onArchive: (item) => calls.push(['archive', item.id]),
  };
  const list = (tree) => find(tree, (node) => node.type === 'FlatList');
  let tree = view.render(props);
  assert.deepEqual(list(tree).props.data, [purchased]);
  assert.match(content(list(tree).props.ListHeaderComponent), /1 nguyên liệu đang có/);
  let row = list(tree).props.renderItem({ item: purchased });
  find(row, (node) => node.props.accessibilityRole === 'checkbox').props.onPress();
  named(row, 'Lưu trữ ' + known.name_vi).props.onPress();
  props.selectedIds = { [purchased.id]: true };
  tree = view.render(props);
  assert.match(content(tree), /Đã chọn 1 nguyên liệu/);
  assert.equal(find(list(tree).props.renderItem({ item: purchased }), (node) =>
    node.props.accessibilityRole === 'checkbox').props.accessibilityState.checked, true);
  action(tree, 'Ghi bữa ăn').props.onPress();
  action(tree, 'Nấu Nồi').props.onPress();
  action(list(tree).props.ListHeaderComponent, 'Đã lưu trữ (1)').props.onPress();
  tree = view.render(props);
  assert.deepEqual(list(tree).props.data, [archived]);
  assert.doesNotMatch(content(tree), /Đã chọn/);
  row = list(tree).props.renderItem({ item: archived });
  assert.equal(nodes(row).some((node) => node.props.accessibilityRole === 'checkbox'), false);
  named(row, 'Khôi phục ' + known.name_vi).props.onPress();
  assert.deepEqual(calls, [purchased.id, ['archive', purchased.id], 'meal', 'cook', archived.id]);
});

test('Pantry and Receipt resolve a descriptive tomato as an ingredient and preserve the display name', () => {
  const name = 'Cà chua bi đỏ dùng cho món salad hoặc nấu canh rau củ';
  const food = candidate(name);
  const pantry = component('components/PantryContent.tsx', 'PantryContent', {
    './ui': ui, './illustrations': illustrations, '../theme/tokens': tokens, '../theme/typography': typography,
    '../lib/pantryPresentation': presentation,
  });
  const row = { ...purchased, food: { ...purchased.food, name_vi: name } };
  const view = pantry.render({ activeItems: [row], archivedItems: [], selectedIds: {}, dataReady: true });
  const list = find(view, (node) => node.type === 'FlatList');
  const pantryRow = list.props.renderItem({ item: row });
  const review = component('components/ReceiptConfirmCard.tsx', 'ReceiptConfirmCard', cardDependencies);
  const receiptRows = review.render({
    visible: true, saving: null, parseResult: { ...receipt, items: [{
      ...sampleItem, match: { food_id: food.food_id, candidates: [food] },
    }] },
  });
  for (const tree of [pantryRow, receiptRows]) {
    assert.ok(content(tree).includes(name));
    const image = find(tree, (node) => node.type === 'FoodIllustration');
    assert.equal(image.props.assetId, 'ing_tomato');
  }
  assert.equal(presentation.pantryIngredientAsset({ name, state: 'cooked' }), 'fallback_veg_basket');
  assert.equal(presentation.pantryIngredientAsset({ name: 'Rau lạ dùng cho canh rau củ' }), 'fallback_veg_basket');
  assert.equal(presentation.pantryIngredientAsset({ name: 'Canh rau củ' }), 'fallback_veg_basket');
});

test('Pantry cook and meal drafts retain candidate identity, weight and pantry boost', () => {
  for (const mode of ['meal', 'cook']) {
    const result = pantryDraft.buildDraftFromPantryItems({ mode, pantryItems: [purchased] });
    assert.equal(result.intent, mode);
    assert.equal(result.items[0].grams, 420.5);
    assert.equal(result.items[0].match.food_id, known.food_id);
    assert.equal(result.items[0].match.candidates[0].in_pantry, true);
  }
});

test('Receipt edits, candidate selection, validation and retry preserve raw label and per-line UUID', () => {
  const screen = component('components/ReceiptConfirmCard.tsx', 'ReceiptConfirmCard', cardDependencies);
  const saves = [];
  const cooks = [];
  const props = { visible: true, parseResult: receipt, saving: false, onCancel: noOp,
    onSaveToPantry: (data) => saves.push(data), onCookNow: (rows) => cooks.push(rows) };
  let tree = screen.render(props);
  assert.equal(saves.length, 0);
  action(tree, 'Lưu vào Tủ đồ').props.onPress();
  tree = screen.render(props);
  assert.equal(saves.length, 0);
  assert.match(content(tree), /dòng chưa khớp/);
  action(tree, 'Lưu 1 món đã khớp (bỏ qua 1 dòng)').props.onPress();
  assert.equal(saves[0].items.length, 1);
  assert.equal(saves[0].items[0].clientId, receiptId);
  action(tree, 'Bách Hóa Xanh').props.onPress();
  const raw = 'Khối lượng (g) · DAU HG';
  named(tree, raw).props.onChangeText('225,6');
  tree = screen.render(props);
  named(tree, 'Tăng 50 gam').props.onPress();
  tree = screen.render(props);
  assert.equal(named(tree, raw).props.value, '276');
  action(tree, replacement.name_vi).props.onPress();
  tree = screen.render(props);
  assert.match(content(tree), /Sẽ ghi nhớ viết tắt/);
  named(tree, raw).props.onChangeText('0');
  action(screen.render(props), 'Lưu vào Tủ đồ').props.onPress();
  tree = screen.render(props);
  assert.match(content(tree), /Nhập khối lượng > 0g/);
  assert.equal(saves.length, 1);
  named(tree, raw).props.onChangeText('138,5');
  named(tree, 'Xóa UC GA').props.onPress();
  tree = screen.render(props);
  action(tree, 'Lưu vào Tủ đồ').props.onPress();
  assert.deepEqual(saves[1], {
    store: 'bhx', items: [{
      clientId: '00000000-0000-4000-8000-000000008801', foodId: replacement.food_id,
      rawLabel: 'DAU HG', purchasedGrams: 138.5, learnReceiptAlias: true,
    }],
  });
  tree = screen.render({ ...props, saving: 'pantry' });
  assert.equal(action(tree, 'Lưu vào Tủ đồ').props.disabled, true);
  action(tree, 'Lưu vào Tủ đồ').props.onPress();
  assert.equal(saves.length, 2);
  tree = screen.render({ ...props, saveError: 'Lỗi mô phỏng' });
  assert.equal(named(tree, raw).props.value, '138,5');
  action(tree, 'Lưu vào Tủ đồ').props.onPress();
  assert.deepEqual(saves[2], saves[1]);
  action(tree, 'Nấu Nồi luôn').props.onPress();
  const cook = pantryDraft.buildCookDraftFromReceiptItems({ rows: cooks[0], defaultOilG: 10, oilFood: null });
  assert.equal(cook.items[0].raw_name, 'DAU HG');
  assert.equal(cook.items[0].grams, 138.5);
  assert.equal(cook.items[0].match.food_id, replacement.food_id);
  assert.doesNotMatch(content(tree), /Đưa vào bộ eval/);
});

test('Receipt shows loading only for the action in flight and locks both actions through a failure', () => {
  const screen = component('components/ReceiptConfirmCard.tsx', 'ReceiptConfirmCard', cardDependencies);
  const props = { visible: true, parseResult: { ...receipt, items: [sampleItem] } };
  for (const saving of ['pantry', 'cook']) {
    const tree = screen.render({ ...props, saving });
    const pantry = action(tree, 'Lưu vào Tủ đồ').props;
    const cook = action(tree, 'Nấu Nồi luôn').props;
    assert.equal(pantry.loading, saving === 'pantry');
    assert.equal(cook.loading, saving === 'cook');
    assert.equal(pantry.disabled, true);
    assert.equal(cook.disabled, true);
    assert.equal(tree.props.busy, true);
  }
  const failed = screen.render({ ...props, saving: null, saveError: 'Lỗi mô phỏng' });
  for (const label of ['Lưu vào Tủ đồ', 'Nấu Nồi luôn']) {
    assert.equal(action(failed, label).props.disabled, false);
    assert.equal(action(failed, label).props.loading, false);
  }
  assert.match(content(failed), /Lỗi mô phỏng/);
});

test('Receipt manual search uses the adapter and cannot apply an earlier response after clearing', async (t) => {
  const screen = component('components/ReceiptConfirmCard.tsx', 'ReceiptConfirmCard', cardDependencies);
  t.after(() => screen.dispose());
  let complete;
  let searched;
  const props = { visible: true, parseResult: receipt, saving: false,
    searchFoods: (query, limit) => {
      searched = [query, limit];
      return new Promise((resolve) => { complete = resolve; });
    },
  };
  let tree = screen.render(props);
  named(tree, 'Tìm thực phẩm thay thế').props.onChangeText('  cà  ');
  await delay(220);
  assert.deepEqual(searched, ['cà', 8]);
  tree = screen.render(props);
  named(tree, 'Tìm thực phẩm thay thế').props.onChangeText('');
  complete([tomato]);
  await delay(0);
  tree = screen.render(props);
  assert.doesNotMatch(content(tree), /Cà chua đỏ/);
  named(tree, 'Tìm thực phẩm thay thế').props.onChangeText('cà chua');
  await delay(220);
  complete([tomato]);
  await delay(0);
  tree = screen.render(props);
  action(tree, 'Cà chua đỏ · 80').props.onPress();
  assert.match(content(screen.render(props)), /Sẽ ghi nhớ viết tắt/);
});

test('Label preview and save use the chosen basis and preserve edits after a failed attempt', () => {
  const screen = component('components/LabelConfirmCard.tsx', 'LabelConfirmCard', cardDependencies);
  const saves = [];
  let closes = 0;
  const props = { visible: true, parseResult: labelDraft, saving: false,
    onSave: (food) => saves.push(food), onCancel: () => closes++ };
  let tree = screen.render(props);
  assert.equal(saves.length, 0);
  assert.match(content(tree), /480 kcal/);
  named(tree, 'Khối lượng khẩu phần (g)').props.onChangeText('');
  tree = screen.render(props);
  assert.equal(action(tree, 'Lưu món riêng').props.disabled, true);
  action(tree, 'Trên 100g').props.onPress();
  tree = screen.render(props);
  assert.match(content(tree), /120 kcal/);
  named(tree, 'Tên sản phẩm').props.onChangeText('Sữa đã sửa');
  named(tree, 'Năng lượng (kcal)').props.onChangeText('119,5');
  tree = screen.render(props);
  action(tree, 'Lưu món riêng').props.onPress();
  assert.equal(saves[0].name_vi, 'Sữa đã sửa');
  assert.equal(saves[0].kcal_per_100g, 119.5);
  assert.equal(saves[0].protein_per_100g, 10);
  assert.equal(saves[0].source, 'label');
  tree = screen.render({ ...props, saving: true });
  tree.props.onClose();
  assert.equal(closes, 0);
  assert.equal(named(tree, 'Năng lượng (kcal)').props.editable, false);
  tree = screen.render({ ...props, saveError: 'Lỗi mô phỏng' });
  assert.equal(find(tree, (node) => node.type === 'StatusBanner').props.message, 'Lỗi mô phỏng');
  action(tree, 'Lưu món riêng').props.onPress();
  assert.deepEqual(saves[1], saves[0]);
  tree.props.onClose();
  assert.equal(closes, 1);
  screen.render({ ...props, visible: false, parseResult: null });
  tree = screen.render({ ...props, parseResult: { ...labelDraft, label: { ...labelDraft.label, product_name: 'Phiên mới' } } });
  assert.equal(named(tree, 'Tên sản phẩm').props.value, 'Phiên mới');
});

test('Receipt and Label eval only submit on opt-in and block a duplicate tap', async () => {
  for (const [name, parseResult] of [['Receipt', receipt], ['Label', labelDraft]]) {
    const componentName = name + 'ConfirmCard';
    const screen = component('components/' + componentName + '.tsx', componentName, cardDependencies);
    const submissions = [];
    let finish;
    const props = { visible: true, parseResult, saving: false, onCancel: noOp,
      onSubmitEval: (data) => {
        submissions.push(data);
        return new Promise((resolve) => { finish = resolve; });
      },
    };
    let tree = screen.render(props);
    assert.equal(submissions.length, 0);
    const button = action(tree, 'Đưa vào bộ eval');
    button.props.onPress();
    button.props.onPress();
    assert.equal(submissions.length, 1);
    assert.equal(screen.render(props).props.busy, true);
    finish();
    await delay(0);
    tree = screen.render(props);
    const sent = action(tree, '✓ Đã gửi vào bộ eval');
    assert.equal(sent.props.disabled, true);
  }
});

test('Pending banner separates processing, queued, review and failed counts and calls each action', () => {
  const screen = component('components/PendingDraftsBanner.tsx', 'PendingDraftsBanner', {
    './ui': ui, './illustrations': illustrations, '../theme/tokens': tokens, '../theme/typography': typography,
  });
  const calls = [];
  const props = { needsReviewCount: 2, queuedCount: 3, processingCount: 1, failedCount: 4,
    onReviewNext: () => calls.push('review'), onRetrySync: () => calls.push('sync'),
    onRetryFailed: () => calls.push('retry'), onClearFailed: () => calls.push('clear') };
  const tree = screen.render(props);
  assert.match(content(tree), /2 bản nháp chờ xác nhận/);
  assert.match(content(tree), /Đang đồng bộ 1 mục/);
  assert.match(content(tree), /Đang chờ kết nối · 3 mục/);
  assert.match(content(tree), /Đồng bộ thất bại · 4 mục/);
  find(tree, (node) => node.type === 'Pressable').props.onPress();
  assert.equal(nodes(tree).some((node) => node.type === 'PrimaryButton'), false);
  action(screen.render({ ...props, needsReviewCount: 0, processingCount: 0 }), 'Đồng bộ').props.onPress();
  const failed = screen.render({ ...props, needsReviewCount: 0, processingCount: 0, queuedCount: 0 });
  action(failed, 'Thử lại').props.onPress();
  action(failed, 'Xóa').props.onPress();
  assert.deepEqual(calls, ['review', 'sync', 'retry', 'clear']);
});

test('Camera forwards selected mode once and transfers ownership of the captured URI', async (t) => {
  const captured = [];
  const deleted = [];
  const prepared = { uri: 'file:///fixture.jpg', base64: 'fixture', mime: 'image/jpeg' };
  const camera = component('screens/CameraCaptureModal.tsx', 'CameraCaptureModal', {
    'expo-camera': { CameraView: 'CameraView', useCameraPermissions: () => [permission, noOp] },
    'expo-status-bar': { StatusBar: 'StatusBar' }, '../components/illustrations': illustrations,
    '../theme/tokens': tokens, '../theme/typography': typography,
    '../lib/media': { captureAndCompressFromCamera: () => Promise.resolve(prepared), deleteTempImageFile: (uri) => deleted.push(uri) },
  });
  const permission = { granted: true, canAskAgain: true };
  t.after(() => camera.dispose());
  const props = { visible: true, initialMode: 'label', onClose: noOp, onCaptured: (result) => captured.push(result) };
  let frame = camera.render(props).props.children[0];
  frame.props.onModeChange('receipt');
  frame.props.camera.props.ref.current = {};
  frame.props.camera.props.onCameraReady();
  frame = camera.render(props).props.children[0];
  frame.props.onTakePicture();
  await delay(0);
  frame = camera.render(props).props.children[0];
  assert.equal(frame.props.mode, 'receipt');
  frame.props.onConfirmPhoto();
  frame.props.onConfirmPhoto();
  assert.deepEqual(captured, [{ ...prepared, hint: 'receipt' }]);
  camera.render({ ...props, visible: false });
  assert.deepEqual(deleted, []);
});

function pantryScreenFixture(overrides = {}) {
  return component('screens/PantryScreen.tsx', 'PantryScreen', {
    '../lib/api': { fetchPantryItems: () => Promise.resolve({ active: [purchased], archived: [] }), ...overrides.api },
    '../lib/media': { deleteTempImageFile: overrides.onDelete ?? noOp },
    '../lib/pantryDraft': pantryDraft, '../lib/useKeyboardHeight': { useKeyboardHeight: () => 0 },
    '../theme/tokens': tokens,
    '../components/ConfirmationCard': { ConfirmationCard: 'ConfirmationCard' },
    '../components/PantryContent': { PantryContent: 'PantryContent' },
    '../components/LabelConfirmCard': { LabelConfirmCard: 'LabelConfirmCard' },
    '../components/ReceiptConfirmCard': { ReceiptConfirmCard: 'ReceiptConfirmCard' },
    './CameraCaptureModal': { CameraCaptureModal: 'CameraCaptureModal' },
  });
}

const byType = (tree, type) => find(tree, (node) => node.type === type).props;

test('Pantry keeps one modal through Camera → Receipt → Confirmation, waits for dismiss, and uses edited rows', async (t) => {
  const locks = [];
  const deleted = [];
  const screen = pantryScreenFixture({
    api: { parseImageReceipt: () => Promise.resolve(receipt), fetchDefaultOilFood: () => Promise.resolve(null) },
    onDelete: (uri) => deleted.push(uri),
  });
  t.after(() => screen.dispose());
  const props = { userId: randomUUID(), refreshTick: 0, onModalChange: (open) => locks.push(open) };
  let tree = screen.render(props);
  await delay(0);
  byType(tree, 'PantryContent').onScan();
  tree = screen.render(props);
  assert.equal(byType(tree, 'CameraCaptureModal').initialMode, 'receipt');
  assert.equal(byType(tree, 'CameraCaptureModal').visible, true);
  byType(tree, 'CameraCaptureModal').onCaptured({ hint: 'receipt', uri: 'file:///receipt.png' });
  tree = screen.render(props);
  assert.equal(byType(tree, 'CameraCaptureModal').visible, false);
  assert.equal(byType(tree, 'ReceiptConfirmCard').loading, true);
  assert.equal(byType(tree, 'LabelConfirmCard').visible, false);
  await delay(0);
  tree = screen.render(props);
  const rows = pantryDraft.buildEditableReceiptItems(receipt.items, receiptId);
  rows[0] = pantryDraft.updateReceiptItemGrams(rows[0], '133,3');
  byType(tree, 'ReceiptConfirmCard').onCookNow(rows);
  await delay(0);
  tree = screen.render(props);
  assert.equal(byType(tree, 'ReceiptConfirmCard').visible, false);
  const confirmation = byType(tree, 'ConfirmationCard');
  assert.equal(confirmation.visible, true);
  assert.equal(confirmation.parseResult.intent, 'cook');
  assert.equal(confirmation.parseResult.items[0].grams, 133.3);
  assert.deepEqual(deleted, ['file:///receipt.png']);
  confirmation.onCancel();
  tree = screen.render(props);
  assert.equal(byType(tree, 'ConfirmationCard').visible, false);
  assert.deepEqual(locks, [false, true]);
  confirmation.onDismissed();
  tree = screen.render(props);
  assert.deepEqual(locks, [false, true, false]);
  byType(tree, 'PantryContent').onToggle(purchased.id);
  tree = screen.render(props);
  byType(tree, 'PantryContent').onPrepare('meal');
  tree = screen.render(props);
  assert.equal(byType(tree, 'ConfirmationCard').parseResult.items[0].grams, purchased.purchased_grams);
  assert.equal(byType(tree, 'ConfirmationCard').parseResult.intent, 'meal');
});

test('Pantry label confirmation retries with the original request ID and prevents a second in-flight save', async (t) => {
  const deleted = [];
  const commits = [];
  const screen = pantryScreenFixture({
    api: {
      parseImageLabel: () => Promise.resolve(labelDraft),
      commitCustomFoodRpc: (payload) => {
        commits.push(payload);
        return commits.length === 1 ? Promise.reject(new Error('Lỗi mô phỏng')) : Promise.resolve();
      },
    },
    onDelete: (uri) => deleted.push(uri),
  });
  t.after(() => screen.dispose());
  const props = { userId: randomUUID(), refreshTick: 0, onModalChange: noOp };
  let tree = screen.render(props);
  byType(tree, 'PantryContent').onScan();
  tree = screen.render(props);
  byType(tree, 'CameraCaptureModal').onCaptured({ hint: 'label', uri: 'file:///label.png' });
  await delay(0);
  tree = screen.render(props);
  assert.equal(byType(tree, 'CameraCaptureModal').visible, false);
  assert.equal(byType(tree, 'ReceiptConfirmCard').visible, false);
  assert.equal(byType(tree, 'LabelConfirmCard').parseResult, labelDraft);
  assert.equal(commits.length, 0);
  const food = { name_vi: 'Sữa' };
  byType(tree, 'LabelConfirmCard').onSave(food);
  byType(tree, 'LabelConfirmCard').onSave(food);
  await delay(0);
  tree = screen.render(props);
  assert.deepEqual(commits, [{ food, clientId: labelDraft.request_id }]);
  assert.equal(byType(tree, 'LabelConfirmCard').saveError, 'Lỗi mô phỏng');
  assert.deepEqual(deleted, []);
  byType(tree, 'LabelConfirmCard').onSave(food);
  await delay(0);
  tree = screen.render(props);
  assert.deepEqual(commits, [{ food, clientId: labelDraft.request_id }, { food, clientId: labelDraft.request_id }]);
  assert.equal(byType(tree, 'LabelConfirmCard').visible, false);
  assert.deepEqual(deleted, ['file:///label.png']);
});

test('A Pantry capture result arriving after session unmount is discarded', async () => {
  const deleted = [];
  let completeParse;
  const screen = pantryScreenFixture({
    api: { parseImageReceipt: () => new Promise((resolve) => { completeParse = resolve; }) },
    onDelete: (uri) => deleted.push(uri),
  });
  const props = { userId: randomUUID(), refreshTick: 0, onModalChange: noOp };
  const tree = screen.render(props);
  byType(tree, 'CameraCaptureModal').onCaptured({ hint: 'receipt', uri: 'file:///signed-out.png' });
  screen.dispose();
  completeParse(receipt);
  await delay(0);
  assert.deepEqual(deleted, ['file:///signed-out.png']);
  const fresh = pantryScreenFixture();
  assert.equal(byType(fresh.render({ ...props, userId: randomUUID() }), 'ReceiptConfirmCard').parseResult, null);
  fresh.dispose();
});

test('Photo review Back invokes the same cancel handler and the native handoff has no extra animation', () => {
  const screen = component('components/PhotoReviewModal.tsx', 'PhotoReviewModal', {
    'react-native': { ...rn, Modal: 'Modal', KeyboardAvoidingView: 'KeyboardAvoidingView',
      Keyboard: { isVisible: () => false }, TextInput: { State: { currentlyFocusedInput: () => null } } },
    '../lib/useKeyboardHeight': { useKeyboardHeight: () => 250 },
    '../theme/tokens': tokens, '../theme/typography': typography, './illustrations': illustrations,
  });
  let closed = 0;
  const tree = screen.render({ title: 'Xác nhận ảnh', onClose: () => closed++ });
  assert.equal(tree.type, 'Modal');
  assert.equal(tree.props.animationType, 'none');
  tree.props.onRequestClose();
  assert.equal(closed, 1);
  const keyboard = find(tree, (node) => node.type === 'KeyboardAvoidingView');
  assert.equal(keyboard.props.style[1].paddingBottom, 250);
});

test('Photo review gives Android Back to the IME, preserves busy lock, and allows explicit close', () => {
  let focused = {};
  let dismissed = 0;
  let closed = 0;
  const screen = component('components/PhotoReviewModal.tsx', 'PhotoReviewModal', {
    'react-native': { ...rn, Modal: 'Modal', Pressable: 'Pressable',
      Keyboard: { isVisible: () => false, dismiss: () => { dismissed++; focused = null; } },
      TextInput: { State: { currentlyFocusedInput: () => focused } } },
    '../lib/useKeyboardHeight': { useKeyboardHeight: () => 0 },
    '../theme/tokens': tokens, '../theme/typography': typography, './illustrations': illustrations,
  });
  const props = { title: 'Xác nhận ảnh', onClose: () => closed++ };
  let tree = screen.render({ ...props, busy: false });
  tree.props.onRequestClose();
  assert.equal(dismissed, 1);
  assert.equal(closed, 0);
  tree.props.onRequestClose();
  assert.equal(closed, 1);
  tree = screen.render({ ...props, busy: true });
  tree.props.onRequestClose();
  assert.equal(closed, 1);
  assert.equal(named(tree, 'Đóng thẻ xác nhận ảnh').props.disabled, true);
  focused = {};
  tree = screen.render({ ...props, busy: false });
  named(tree, 'Đóng thẻ xác nhận ảnh').props.onPress();
  assert.equal(closed, 2);
  assert.equal(dismissed, 1);
});

test('Both Camera modes and their previews offset the same header by the native top inset', () => {
  let closed = 0;
  const camera = component('screens/CameraCaptureModal.tsx', 'CameraCaptureView', {
    'react-native': { ...rn, SafeAreaView: 'SafeAreaView', StatusBar: { currentHeight: 34.5 } },
    'expo-camera': {}, 'expo-status-bar': { StatusBar: 'StatusBar' },
    '../components/illustrations': illustrations, '../theme/tokens': tokens, '../theme/typography': typography,
    '../lib/media': {},
  });
  for (const mode of ['label', 'receipt']) {
    for (const preview of [null, { width: 200, height: 300, sizeKb: 20 }]) {
      const frame = camera.render({ mode, preview, permission: { granted: true }, onClose: () => closed++ });
      const close = named(frame, 'Đóng máy ảnh');
      const header = find(frame, (node) => node.props.children.includes(close));
      assert.equal(header.props.style[1].marginTop, 34.5);
      assert.ok(close.props.style({})[0].width >= 44 && close.props.style({})[0].height >= 44);
      close.props.onPress();
    }
  }
  assert.equal(closed, 4);
});

test('Prototype Pantry reserves its own bottom clearance and the production list keeps its scroll and footer', () => {
  const screen = component('screens/PantryPreview.tsx', 'PantryPreview', {
    'react-native': { ...rn, BackHandler: { addEventListener: () => ({ remove: noOp }) } },
    '../components/ConfirmationCard': { ConfirmationCard: 'ConfirmationCard' },
    '../components/LabelConfirmCard': { LabelConfirmCard: 'LabelConfirmCard' },
    '../components/PantryContent': { PantryContent: 'PantryContent' },
    '../components/PendingDraftsBanner': { PendingDraftsBanner: 'PendingDraftsBanner' },
    '../components/ReceiptConfirmCard': { ReceiptConfirmCard: 'ReceiptConfirmCard' },
    '../components/ui': ui,
    '../lib/pantryDraft': pantryDraft,
    '../shared/units': units,
    '../theme/tokens': tokens,
    '../theme/typography': typography,
    './CameraCaptureModal': {},
  });
  const props = { onBack: noOp };
  let tree = screen.render(props);
  const viewport = tree.props.style[1];
  assert.equal(viewport.paddingBottom, tokens.SPACE.lg);
  assert.ok(find(tree, (node) => node.type === 'PantryContent'));
  action(tree, 'Giao diện hỗ trợ').props.onPress();
  tree = screen.render(props);
  assert.equal(tree.props.style[1], false);
  const production = file('screens/PantryScreen.tsx');
  assert.match(production, /<PantryContent/);
  assert.doesNotMatch(production, /pantryViewport/);
});

test('Home retains M7 review routing and App waits for the Pantry modal before switching tabs', () => {
  const home = file('screens/HomeScreen.tsx');
  const app = file('../App.tsx');
  const route = home.slice(home.indexOf('const handleReviewNextDraft'), home.indexOf('// Loại B:'));
  assert.match(route, /jobType === 'parse_label'[\s\S]*?setPendingLabelParse\(draft.parseResult\)/);
  assert.match(route, /jobType === 'parse_receipt'[\s\S]*?setPendingReceiptParse\(draft.parseResult\)/);
  assert.match(route, /setPendingParse\(draft.parseResult\)/);
  assert.doesNotMatch(route, /commit|upload/i);
  assert.match(home, /enqueueParseImageJob\(/);
  assert.match(app, /SessionShell key=\{session\?\.user.id/);
  assert.match(app, /if \(!notificationPending \|\| pantryModalOpen/);
});

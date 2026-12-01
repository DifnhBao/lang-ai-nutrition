import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AVAILABLE_ILLUSTRATION_IDS,
  normalizeViName,
  resolveCategoryIllustration,
  resolveFoodIllustration,
  resolvePotIllustration,
  SOURCE_REF_ASSET_MAP,
} from '../src/assets/illustrationResolver.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(MOBILE_ROOT, '..', '..');

test('assetRegistry.ts: every static require() file physically exists and has no duplicate keys', () => {
  const registryPath = path.join(MOBILE_ROOT, 'src', 'assets', 'assetRegistry.ts');
  const src = fs.readFileSync(registryPath, 'utf8');

  const reqRegex = /require\(['"]([^'"]+)['"]\)/g;
  const reqPaths = [];
  let match;
  while ((match = reqRegex.exec(src)) !== null) {
    reqPaths.push(match[1]);
  }

  // 14 illustrations + 5 editorial/deco/avatar + 2 wordmark variants + 21 UI icons = 42 files
  assert.equal(reqPaths.length, 42, `Expected 42 static require() calls, got ${reqPaths.length}`);

  const seenPaths = new Set();
  for (const rel of reqPaths) {
    assert.equal(seenPaths.has(rel), false, `Duplicate require() path: ${rel}`);
    seenPaths.add(rel);

    const abs = path.resolve(path.dirname(registryPath), rel);
    assert.equal(fs.existsSync(abs), true, `Missing asset file on disk: ${rel} (${abs})`);
    assert.equal(fs.statSync(abs).size > 0, true, `Empty asset file: ${rel}`);
  }

  // Verify every AvailableIllustrationId key appears in ILLUSTRATION_ASSETS
  const illuBlock = src.split('ILLUSTRATION_ASSETS')[1].split('};')[0];
  for (const id of AVAILABLE_ILLUSTRATION_IDS) {
    assert.equal(
      illuBlock.includes(`${id}:`),
      true,
      `Missing AvailableIllustrationId in ILLUSTRATION_ASSETS: ${id}`,
    );
  }
});

test('foods_v1.csv: source_ref is unique for all 80 rows and every row resolves safely', () => {
  const csvPath = path.join(REPO_ROOT, 'tools', 'data', 'foods_v1.csv');
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
  const headers = lines[0].split(',');
  const idxName = headers.indexOf('name_vi');
  const idxKind = headers.indexOf('kind');
  const idxState = headers.indexOf('state');
  const idxRef = headers.indexOf('source_ref');

  const dataRows = lines.slice(1);
  assert.equal(dataRows.length, 80);

  const seenRefs = new Set();
  let exactCnt = 0;
  let reprCnt = 0;
  let fbCnt = 0;

  for (const line of dataRows) {
    const cols = line.split(',');
    const name = cols[idxName];
    const kind = cols[idxKind];
    const state = cols[idxState];
    const sourceRef = cols[idxRef];

    assert.ok(sourceRef && sourceRef.trim().length > 0, `Empty source_ref for ${name}`);
    assert.equal(seenRefs.has(sourceRef), false, `Duplicate source_ref: ${sourceRef}`);
    seenRefs.add(sourceRef);
    assert.equal(
      Object.prototype.hasOwnProperty.call(SOURCE_REF_ASSET_MAP, sourceRef),
      true,
      `Missing SOURCE_REF_ASSET_MAP entry for ${sourceRef} (${name})`,
    );

    const res = resolveFoodIllustration({ name, kind, state, sourceRef });
    assert.equal(
      AVAILABLE_ILLUSTRATION_IDS.has(res.assetId),
      true,
      `Returned non-existent assetId ${res.assetId} for ${name}`,
    );
    if (res.matchLevel === 'exact') exactCnt++;
    else if (res.matchLevel === 'representative') reprCnt++;
    else fbCnt++;
  }

  // Phase 2D.1 actual DB coverage: 5 exact (uc ga song, trung ga, trung ga luoc, com trang, chuoi tieu),
  // 3 representative (long trang trung, trung vit, trung vit luoc), 72 safe fallbacks waiting for Batch 2-4B.
  assert.equal(exactCnt, 5);
  assert.equal(reprCnt, 3);
  assert.equal(fbCnt, 72);
});

test('Raw vs Cooked integrity: NEVER show raw chicken for cooked chicken or cooked rice for raw grain', () => {
  // Ức gà sống -> Exact raw chicken
  const rawChickenByRef = resolveFoodIllustration({
    name: 'Ức gà phi lê',
    sourceRef: 'FDC-171077',
    state: 'raw',
  });
  assert.equal(rawChickenByRef.assetId, 'ing_chicken_breast');
  assert.equal(rawChickenByRef.matchLevel, 'exact');

  // Ức gà luộc (by sourceRef and by name) -> MUST NOT return ing_chicken_breast
  const cookedChickenByRef = resolveFoodIllustration({
    name: 'Ức gà luộc',
    sourceRef: 'FDC-171477',
    state: 'cooked',
  });
  assert.notEqual(cookedChickenByRef.assetId, 'ing_chicken_breast');
  assert.equal(cookedChickenByRef.assetId, 'fallback_meal_bowl');
  assert.equal(cookedChickenByRef.isReadyInCurrentBuild, false);

  const cookedChickenByName = resolveFoodIllustration({
    name: 'Ức gà áp chảo',
    state: 'cooked',
  });
  assert.notEqual(cookedChickenByName.assetId, 'ing_chicken_breast');
  assert.equal(cookedChickenByName.assetId, 'fallback_meal_bowl');

  // Cơm trắng (cooked) -> Exact cooked rice bowl
  const cookedRice = resolveFoodIllustration({
    name: 'Cơm trắng',
    sourceRef: 'VN-C01C',
    state: 'cooked',
  });
  assert.equal(cookedRice.assetId, 'ing_white_rice');
  assert.equal(cookedRice.matchLevel, 'exact');

  // Gạo tẻ (raw) -> MUST NOT return ing_white_rice
  const rawGrainByRef = resolveFoodIllustration({
    name: 'Gạo tẻ',
    sourceRef: 'VN-C01',
    state: 'raw',
  });
  assert.notEqual(rawGrainByRef.assetId, 'ing_white_rice');
  assert.equal(rawGrainByRef.assetId, 'fallback_meal_bowl');

  const rawGrainByName = resolveFoodIllustration({ name: 'Gạo ST25', state: 'raw' });
  assert.notEqual(rawGrainByName.assetId, 'ing_white_rice');
  assert.equal(rawGrainByName.assetId, 'fallback_meal_bowl');

  // Trứng gà ốp la -> MUST NOT return whole/boiled egg
  const friedEgg = resolveFoodIllustration({ name: 'Trứng gà ốp la', state: 'cooked' });
  assert.notEqual(friedEgg.assetId, 'ing_eggs');
  assert.equal(friedEgg.assetId, 'fallback_meal_bowl');
});

test('Alias conflict protection: dishes never collide with ingredients or each other', () => {
  assert.equal(resolveFoodIllustration({ name: 'Cơm tấm sườn bì chả' }).assetId, 'dish_com_tam');
  assert.equal(resolveFoodIllustration({ name: 'Cơm gà xối mỡ' }).assetId, 'dish_com_ga');
  assert.equal(resolveFoodIllustration({ name: 'Bún bò Huế' }).assetId, 'dish_bun_bo_hue');
  assert.equal(resolveFoodIllustration({ name: 'Phở bò tái nạm' }).assetId, 'dish_pho_bo');
  assert.equal(resolveFoodIllustration({ name: 'Trà đá' }).assetId, 'dish_tra_da');

  // Bánh mì thịt vs bánh mì không / nguyên cám
  assert.equal(resolveFoodIllustration({ name: 'Bánh mì thịt' }).assetId, 'dish_banh_mi_thit');
  assert.notEqual(
    resolveFoodIllustration({ name: 'Bánh mì trắng Việt Nam', sourceRef: 'VN-C05' }).assetId,
    'dish_banh_mi_thit',
  );
  assert.equal(
    resolveFoodIllustration({
      name: 'Bánh mì nguyên cám',
      kind: 'packaged',
      sourceRef: 'FDC-172688',
    }).assetId,
    'fallback_packaged_item',
  );
});

test('Pots, labels, unknown foods, and empty/null inputs never crash and return valid fallback', () => {
  assert.equal(resolvePotIllustration('Thịt kho trứng').assetId, 'pot_thit_kho_trung');
  assert.equal(resolvePotIllustration('Cá kho tộ').assetId, 'fallback_meal_bowl');
  assert.equal(resolvePotIllustration('').assetId, 'fallback_meal_bowl');
  assert.equal(resolvePotIllustration(null).assetId, 'fallback_meal_bowl');

  assert.equal(
    resolveFoodIllustration({ name: 'Sữa hạt óc chó', source: 'label' }).assetId,
    'fallback_packaged_item',
  );
  assert.equal(resolveFoodIllustration({ name: 'Rau muống xào tỏi' }).assetId, 'fallback_veg_basket');
  assert.equal(resolveFoodIllustration({ name: 'Món ăn chưa từng có' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: '' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration(null).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration(undefined).assetId, 'fallback_meal_bowl');

  assert.equal(resolveCategoryIllustration('packaged'), 'fallback_packaged_item');
  assert.equal(resolveCategoryIllustration('produce'), 'fallback_veg_basket');
  assert.equal(resolveCategoryIllustration('meal'), 'fallback_meal_bowl');
  assert.equal(normalizeViName('  Đậu Phụ   Trắng!! '), 'dau phu trang');
});

test('source_ref conflict guard: state or food-name contradiction falls back safely to neutral asset', () => {
  // 1. source_ref đúng (ức gà sống FDC-171077) nhưng state mâu thuẫn (cooked) -> KHÔNG trả ức gà sống
  const rawRefCookedState = resolveFoodIllustration({
    name: 'Ức gà phi lê',
    sourceRef: 'FDC-171077',
    state: 'cooked',
  });
  assert.notEqual(rawRefCookedState.assetId, 'ing_chicken_breast');
  assert.equal(rawRefCookedState.assetId, 'fallback_meal_bowl');
  assert.equal(rawRefCookedState.matchLevel, 'fallback');

  // 2. source_ref (ức gà sống FDC-171077) nhưng tên nói rõ là chín -> KHÔNG trả ức gà sống
  const rawRefCookedName = resolveFoodIllustration({
    name: 'Ức gà luộc',
    sourceRef: 'FDC-171077',
  });
  assert.notEqual(rawRefCookedName.assetId, 'ing_chicken_breast');
  assert.equal(rawRefCookedName.assetId, 'fallback_meal_bowl');

  // 3. source_ref cơm trắng chín (VN-C01C) nhưng state='raw' -> KHÔNG trả cơm trắng chín
  const cookedRiceRefRawState = resolveFoodIllustration({
    name: 'Cơm trắng',
    sourceRef: 'VN-C01C',
    state: 'raw',
  });
  assert.notEqual(cookedRiceRefRawState.assetId, 'ing_white_rice');
  assert.equal(cookedRiceRefRawState.assetId, 'fallback_meal_bowl');

  // 4. source_ref cơm trắng chín (VN-C01C) nhưng tên là Gạo tẻ -> KHÔNG trả cơm trắng chín
  const cookedRiceRefRawName = resolveFoodIllustration({
    name: 'Gạo tẻ',
    sourceRef: 'VN-C01C',
  });
  assert.notEqual(cookedRiceRefRawName.assetId, 'ing_white_rice');
  assert.equal(cookedRiceRefRawName.assetId, 'fallback_meal_bowl');

  // 5. source_ref trứng nguyên/luộc (VN-E01) nhưng tên là Trứng gà ốp la -> KHÔNG trả trứng luộc
  const eggRefFriedName = resolveFoodIllustration({
    name: 'Trứng gà ốp la',
    sourceRef: 'VN-E01',
    state: 'cooked',
  });
  assert.notEqual(eggRefFriedName.assetId, 'ing_eggs');
  assert.equal(eggRefFriedName.assetId, 'fallback_meal_bowl');

  // 6. source_ref và tên thực phẩm hoàn toàn mâu thuẫn (sourceRef ức gà nhưng tên Chuối tiêu / Cơm trắng)
  const mismatchedChickenRef = resolveFoodIllustration({
    name: 'Chuối tiêu',
    sourceRef: 'FDC-171077',
    state: 'raw',
  });
  assert.notEqual(mismatchedChickenRef.assetId, 'ing_chicken_breast');
  assert.equal(mismatchedChickenRef.assetId, 'fallback_meal_bowl');

  const mismatchedBananaRef = resolveFoodIllustration({
    name: 'Thịt bò xào',
    sourceRef: 'VN-FR01',
    state: 'cooked',
  });
  assert.notEqual(mismatchedBananaRef.assetId, 'ing_banana');
  assert.equal(mismatchedBananaRef.assetId, 'fallback_meal_bowl');
});

test('Composite Dish Guard: complex dish names never misidentify a single ingredient as the whole dish', () => {
  // Salad ức gà -> KHÔNG trả ảnh ức gà sống
  const saladChicken = resolveFoodIllustration({ name: 'Salad ức gà' });
  assert.notEqual(saladChicken.assetId, 'ing_chicken_breast');
  assert.equal(saladChicken.assetId, 'fallback_meal_bowl');

  // Bánh chuối nướng & Sinh tố chuối -> KHÔNG trả ảnh quả chuối
  const bananaCake = resolveFoodIllustration({ name: 'Bánh chuối nướng' });
  assert.notEqual(bananaCake.assetId, 'ing_banana');
  assert.equal(bananaCake.assetId, 'fallback_meal_bowl');

  const bananaSmoothie = resolveFoodIllustration({ name: 'Sinh tố chuối' });
  assert.notEqual(bananaSmoothie.assetId, 'ing_banana');
  assert.equal(bananaSmoothie.assetId, 'fallback_meal_bowl');

  // Canh trứng gà cà chua -> KHÔNG trả ảnh trứng hay rổ rau
  const eggSoup = resolveFoodIllustration({ name: 'Canh trứng gà cà chua' });
  assert.notEqual(eggSoup.assetId, 'ing_eggs');
  assert.notEqual(eggSoup.assetId, 'fallback_veg_basket');
  assert.equal(eggSoup.assetId, 'fallback_meal_bowl');

  // Cơm trắng rang tỏi -> KHÔNG trả bát cơm trắng luộc
  const garlicFriedRice = resolveFoodIllustration({ name: 'Cơm trắng rang tỏi' });
  assert.notEqual(garlicFriedRice.assetId, 'ing_white_rice');
  assert.equal(garlicFriedRice.assetId, 'fallback_meal_bowl');

  // Rau câu dừa -> KHÔNG trả rổ rau xanh
  const coconutJelly = resolveFoodIllustration({ name: 'Rau câu dừa' });
  assert.notEqual(coconutJelly.assetId, 'fallback_veg_basket');
  assert.equal(coconutJelly.assetId, 'fallback_meal_bowl');

  // Gạo sống vs Cơm chín (theo tên)
  assert.equal(resolveFoodIllustration({ name: 'Gạo tẻ sống', state: 'raw' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Cơm trắng', state: 'cooked' }).assetId, 'ing_white_rice');
  assert.equal(resolveFoodIllustration({ name: 'Cơm trắng', state: 'raw' }).assetId, 'fallback_meal_bowl');

  // Món đã có hình chính xác KHÔNG bị Composite Dish Guard chặn nhầm
  assert.equal(resolveFoodIllustration({ name: 'Phở bò' }).assetId, 'dish_pho_bo');
  assert.equal(resolveFoodIllustration({ name: 'Bún bò Huế' }).assetId, 'dish_bun_bo_hue');
  assert.equal(resolveFoodIllustration({ name: 'Cơm tấm sườn bì chả' }).assetId, 'dish_com_tam');
  assert.equal(resolveFoodIllustration({ name: 'Cơm gà Hội An' }).assetId, 'dish_com_ga');
  assert.equal(resolveFoodIllustration({ name: 'Bánh mì thịt nướng' }).assetId, 'dish_banh_mi_thit');
  assert.equal(resolveFoodIllustration({ name: 'Trà đá' }).assetId, 'dish_tra_da');
  assert.equal(resolveFoodIllustration({ name: 'Thịt kho trứng' }).assetId, 'pot_thit_kho_trung');

  // Các biến thể hợp lý của Nồi thịt kho trứng (cả resolvePotIllustration và resolveFoodIllustration)
  for (const variant of [
    'Thịt kho trứng',
    'Thịt kho trứng vịt',
    'Thịt ba chỉ kho trứng',
    'Thịt ba chỉ kho trứng vịt',
  ]) {
    assert.equal(resolvePotIllustration(variant).assetId, 'pot_thit_kho_trung');
    assert.equal(resolveFoodIllustration({ name: variant }).assetId, 'pot_thit_kho_trung');
  }

  // Không nhận diện nhầm món kho không có trứng hoặc món khác thành pot_thit_kho_trung
  assert.notEqual(resolvePotIllustration('Thịt kho tiêu').assetId, 'pot_thit_kho_trung');
  assert.notEqual(resolveFoodIllustration({ name: 'Thịt ba chỉ kho tiêu' }).assetId, 'pot_thit_kho_trung');
});

import { createHash } from 'node:crypto';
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

test('assetRegistry.ts: all 82 static require() files exist, no duplicates, no dynamic/remote/P2 refs', () => {
  const registryPath = path.join(MOBILE_ROOT, 'src', 'assets', 'assetRegistry.ts');
  const src = fs.readFileSync(registryPath, 'utf8');

  const reqRegex = /require\(['"]([^'"]+)['"]\)/g;
  const reqPaths = [];
  let match;
  while ((match = reqRegex.exec(src)) !== null) {
    reqPaths.push(match[1]);
  }

  // 54 illustrations (6 dishes + 37 ingredients + 5 pots + 6 fallbacks) + 5 editorial/deco/avatar + 2 wordmark + 21 UI icons = 82
  assert.equal(reqPaths.length, 82, `Expected 82 static require() calls, got ${reqPaths.length}`);
  assert.equal(AVAILABLE_ILLUSTRATION_IDS.size, 54, `Expected 54 AvailableIllustrationId, got ${AVAILABLE_ILLUSTRATION_IDS.size}`);

  // Strip comments before checking for dynamic require() or remote URLs
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/require\(\s*[^'"]/.test(codeOnly), false, 'Dynamic require() detected in assetRegistry.ts');
  assert.equal(/https?:\/\//.test(codeOnly), false, 'Remote URL detected in assetRegistry.ts');
  assert.equal(/merchants\/|vn-|pro\//i.test(codeOnly), false, 'P2/M6 or vnlogos Pro asset path detected in assetRegistry.ts');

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

test('foods_v1.csv: all 80 rows resolve identically via source_ref and via name+state with honest D11 coverage', () => {
  const csvPath = path.join(REPO_ROOT, 'tools', 'data', 'foods_v1.csv');
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
  const headers = lines[0].split(',');
  const idxName = headers.indexOf('name_vi');
  const idxKind = headers.indexOf('kind');
  const idxState = headers.indexOf('state');
  const idxRef = headers.indexOf('source_ref');

  const allRows = lines.slice(1);
  assert.equal(allRows.length, 98);
  const dataRows = allRows.filter((line) => Object.hasOwn(SOURCE_REF_ASSET_MAP, line.split(',')[idxRef]));
  assert.equal(dataRows.length, 80);

  // Two audited alias updates in M6. Restore only those exact values before
  // comparing every field of the original 80 rows with the Phase 5 checkpoint.
  const originalRows = dataRows.map((line) => {
    const columns = line.split(',');
    if (columns[idxRef] === 'VN-V01') {
      assert.equal(columns[17], 'rau muống|rau muống cọng|rau muống hạt');
      columns[17] = 'rau muống|rau muống cọng';
      assert.equal(columns[18], 'RAU MUONG|RAU MUONG CONG|RAU MUONG HAT');
      columns[18] = 'RAU MUONG';
    }
    if (columns[idxRef] === 'VN-V02') {
      assert.equal(columns[18], 'CAI THIA|CAI CHIP|CAI THIA XANH');
      columns[18] = 'CAI THIA|CAI CHIP';
    }
    return columns.join(',');
  });
  const digest = createHash('sha256').update([lines[0], ...originalRows.sort()].join('\n')).digest('hex');
  assert.equal(digest, '9ba64cd291d935d512369e5f47176dd45bb29032bc759b31ef8c6cb59837bf02');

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

    const byRef = resolveFoodIllustration({ name, kind, state, sourceRef });
    const byName = resolveFoodIllustration({ name, kind, state });

    assert.equal(
      AVAILABLE_ILLUSTRATION_IDS.has(byRef.assetId),
      true,
      `Returned non-existent assetId ${byRef.assetId} for ${name}`,
    );
    assert.equal(
      AVAILABLE_ILLUSTRATION_IDS.has(byName.assetId),
      true,
      `Returned non-existent assetId ${byName.assetId} (by name) for ${name}`,
    );
    assert.equal(
      byName.assetId,
      byRef.assetId,
      `Name+state resolution mismatch for "${name}" (${state}, ${sourceRef}): byName=${byName.assetId} vs byRef=${byRef.assetId}`,
    );

    if (byRef.matchLevel === 'exact') exactCnt++;
    else if (byRef.matchLevel === 'representative') reprCnt++;
    else fbCnt++;
  }

  // Phase 2D.2 honest D11 coverage: 40 Exact / 33 Representative / 7 Intentional Safe Fallbacks
  // (Tôm thẻ tươi raw + 5 cooked fish + Đậu phụ chiên -> fallback_protein_group).
  assert.equal(exactCnt, 40);
  assert.equal(reprCnt, 33);
  assert.equal(fbCnt, 7);
});

test('M6 produce rows retain their identities and resolve to the produce category with or without a source ref', () => {
  const produce = new Map([
    ['FDC-169248', 'Xà lách'],
    ['FDC-169260', 'Đậu bắp'],
    ['VN-V06', 'Khổ qua'],
    ['VN-V07', 'Bầu'],
    ['VN-V08', 'Bí đao'],
    ['VN-V09', 'Bí đỏ'],
    ['FDC-170005', 'Hành lá'],
    ['FDC-169997', 'Ngò rí'],
    ['VN-V10', 'Ngò gai'],
    ['FDC-170393', 'Cà rốt'],
    ['FDC-170026', 'Khoai tây'],
    ['FDC-170497', 'Su su'],
    ['VN-V11', 'Mướp hương'],
    ['FDC-169961', 'Đậu que'],
    ['FDC-169960', 'Giá đỗ'],
    ['FDC-168436', 'Nấm kim châm'],
    ['FDC-168155', 'Chanh tươi'],
    ['FDC-170000', 'Hành tây'],
  ]);
  const [header, ...rows] = fs.readFileSync(path.join(REPO_ROOT, 'tools/data/foods_v1.csv'), 'utf8').trim().split(/\r?\n/);
  const refIndex = header.split(',').indexOf('source_ref');
  for (const row of rows) {
    const cols = row.split(',');
    const sourceRef = cols[refIndex];
    if (Object.hasOwn(SOURCE_REF_ASSET_MAP, sourceRef)) continue;
    const [name, kind, state] = cols;
    assert.equal(produce.get(sourceRef), name);
    assert.equal(state, 'raw');
    produce.delete(sourceRef);
    for (const ref of [sourceRef, undefined]) {
      const result = resolveFoodIllustration({ name, kind, state, sourceRef: ref });
      assert.ok(AVAILABLE_ILLUSTRATION_IDS.has(result.assetId));
      assert.equal(result.assetId, 'fallback_veg_basket', name);
      assert.equal(result.matchLevel, 'fallback');
    }
  }
  assert.equal(produce.size, 0);
});

test('Raw vs Cooked integrity (D11): strict visual separation across poultry, pork, beef, eggs, rice, greens, shrimp, fish, tofu', () => {
  // 1. Poultry (D11.1)
  assert.equal(
    resolveFoodIllustration({ name: 'Ức gà phi lê', sourceRef: 'FDC-171077', state: 'raw' }).assetId,
    'ing_chicken_breast',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Ức gà luộc', sourceRef: 'FDC-171477', state: 'cooked' }).assetId,
    'ing_chicken_breast_cooked',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Ức gà áp chảo', state: 'cooked' }).assetId,
    'ing_chicken_breast_cooked',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Cánh gà có xương', sourceRef: 'VN-P02', state: 'raw' }).assetId,
    'ing_chicken_drumstick',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Cánh gà nướng', sourceRef: 'FDC-172393', state: 'cooked' }).assetId,
    'ing_chicken_breast_cooked',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Cánh gà nướng', state: 'cooked' }).assetId,
    'ing_chicken_breast_cooked',
  );

  // 2. Pork & Beef
  assert.equal(resolveFoodIllustration({ name: 'Thịt ba chỉ', state: 'raw' }).assetId, 'ing_pork_belly');
  assert.equal(resolveFoodIllustration({ name: 'Thịt ba chỉ chín', state: 'cooked' }).assetId, 'ing_pork_cooked');
  assert.equal(resolveFoodIllustration({ name: 'Thịt thăn heo', state: 'raw' }).assetId, 'ing_pork_lean');
  assert.equal(resolveFoodIllustration({ name: 'Thịt bò thăn', state: 'raw' }).assetId, 'ing_beef');
  assert.equal(resolveFoodIllustration({ name: 'Thịt bò chín', state: 'cooked' }).assetId, 'ing_beef_cooked');

  // 3. Rice vs Raw grain
  assert.equal(
    resolveFoodIllustration({ name: 'Cơm trắng', sourceRef: 'VN-C01C', state: 'cooked' }).assetId,
    'ing_white_rice',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Gạo tẻ', sourceRef: 'VN-C01', state: 'raw' }).assetId,
    'ing_rice_grain',
  );
  assert.equal(resolveFoodIllustration({ name: 'Gạo ST25', state: 'raw' }).assetId, 'ing_rice_grain');

  // 4. Boiled egg vs Fried egg
  assert.equal(resolveFoodIllustration({ name: 'Trứng gà luộc', state: 'cooked' }).assetId, 'ing_eggs');
  assert.equal(resolveFoodIllustration({ name: 'Trứng gà ốp la', state: 'cooked' }).assetId, 'ing_egg_fried');

  // 5. Leafy greens raw vs boiled
  assert.equal(resolveFoodIllustration({ name: 'Rau muống sống', state: 'raw' }).assetId, 'ing_leafy_greens');
  assert.equal(resolveFoodIllustration({ name: 'Rau muống luộc', state: 'cooked' }).assetId, 'ing_leafy_greens_boiled');

  // 6. Shrimp (D11.2): cooked shrimp = ing_shrimp (exact), raw shrimp = fallback_protein_group (NEVER ing_shrimp)
  const cookedShrimp = resolveFoodIllustration({ name: 'Tôm luộc', sourceRef: 'FDC-175180', state: 'cooked' });
  assert.equal(cookedShrimp.assetId, 'ing_shrimp');
  assert.equal(cookedShrimp.matchLevel, 'exact');

  const rawShrimpByRef = resolveFoodIllustration({ name: 'Tôm thẻ tươi', sourceRef: 'VN-F05', state: 'raw' });
  assert.notEqual(rawShrimpByRef.assetId, 'ing_shrimp');
  assert.equal(rawShrimpByRef.assetId, 'fallback_protein_group');
  assert.equal(rawShrimpByRef.matchLevel, 'fallback');

  const rawShrimpByName = resolveFoodIllustration({ name: 'Tôm thẻ tươi', state: 'raw' });
  assert.notEqual(rawShrimpByName.assetId, 'ing_shrimp');
  assert.equal(rawShrimpByName.assetId, 'fallback_protein_group');

  // 7. Cooked fish & fried tofu (D11.3): NEVER use raw fish or raw white tofu images
  const intentionalFallbacks = [
    { name: 'Cá basa chín', sourceRef: 'VN-F01C', state: 'cooked', forbidden: 'ing_fish_white_fillet' },
    { name: 'Cá hồi áp chảo', sourceRef: 'FDC-175168', state: 'cooked', forbidden: 'ing_salmon' },
    { name: 'Cá nục chín', sourceRef: 'VN-F02C', state: 'cooked', forbidden: 'ing_fish_whole' },
    { name: 'Cá diêu hồng chín', sourceRef: 'FDC-175177', state: 'cooked', forbidden: 'ing_fish_whole' },
    { name: 'Cá chim chín', sourceRef: 'VN-F04C', state: 'cooked', forbidden: 'ing_fish_whole' },
    { name: 'Đậu phụ chiên', sourceRef: 'VN-D01C', state: 'cooked', forbidden: 'ing_tofu' },
  ];
  for (const tc of intentionalFallbacks) {
    const rRef = resolveFoodIllustration({ name: tc.name, sourceRef: tc.sourceRef, state: tc.state });
    const rName = resolveFoodIllustration({ name: tc.name, state: tc.state });
    assert.notEqual(rRef.assetId, tc.forbidden, `${tc.name} (by ref) must not use raw image ${tc.forbidden}`);
    assert.notEqual(rName.assetId, tc.forbidden, `${tc.name} (by name) must not use raw image ${tc.forbidden}`);
    assert.equal(rRef.assetId, 'fallback_protein_group');
    assert.equal(rName.assetId, 'fallback_protein_group');
    assert.equal(rRef.matchLevel, 'fallback');
  }
});

test('Alias conflict protection: dishes, plain bread, noodles, seasoning never collide', () => {
  assert.equal(resolveFoodIllustration({ name: 'Cơm tấm sườn bì chả' }).assetId, 'dish_com_tam');
  assert.equal(resolveFoodIllustration({ name: 'Cơm gà xối mỡ' }).assetId, 'dish_com_ga');
  assert.equal(resolveFoodIllustration({ name: 'Bún bò Huế' }).assetId, 'dish_bun_bo_hue');
  assert.equal(resolveFoodIllustration({ name: 'Phở bò tái nạm' }).assetId, 'dish_pho_bo');
  assert.equal(resolveFoodIllustration({ name: 'Trà đá' }).assetId, 'dish_tra_da');

  // Bánh mì thịt vs bánh mì không nhân / trắng / nguyên cám
  assert.equal(resolveFoodIllustration({ name: 'Bánh mì thịt' }).assetId, 'dish_banh_mi_thit');
  assert.equal(resolveFoodIllustration({ name: 'banh mi thit' }).assetId, 'dish_banh_mi_thit');
  assert.equal(
    resolveFoodIllustration({ name: 'Bánh mì trắng Việt Nam', sourceRef: 'VN-C05' }).assetId,
    'ing_bread',
  );
  assert.equal(resolveFoodIllustration({ name: 'Bánh mì không nhân' }).assetId, 'ing_bread');
  assert.equal(resolveFoodIllustration({ name: 'banh mi khong nhan' }).assetId, 'ing_bread');
  assert.equal(
    resolveFoodIllustration({
      name: 'Bánh mì nguyên cám',
      kind: 'packaged',
      sourceRef: 'FDC-172688',
    }).assetId,
    'ing_bread',
  );

  // Bún tươi & Bánh phở tươi (có dấu & không dấu)
  assert.equal(resolveFoodIllustration({ name: 'Bún tươi' }).assetId, 'ing_fresh_noodles');
  assert.equal(resolveFoodIllustration({ name: 'bun tuoi' }).assetId, 'ing_fresh_noodles');
  assert.equal(resolveFoodIllustration({ name: 'Bánh phở tươi' }).assetId, 'ing_fresh_noodles');
  assert.equal(resolveFoodIllustration({ name: 'banh pho tuoi' }).assetId, 'ing_fresh_noodles');

  // Mì chính vs Mì tôm (có dấu & không dấu)
  assert.equal(resolveFoodIllustration({ name: 'Mì chính' }).assetId, 'ing_seasoning');
  assert.equal(resolveFoodIllustration({ name: 'mi chinh' }).assetId, 'ing_seasoning');
  assert.equal(resolveFoodIllustration({ name: 'Mì tôm' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'mi tom' }).assetId, 'fallback_meal_bowl');
});

test('Pots, category fallbacks (D12), labels, unknown foods, and empty/null inputs never crash', () => {
  // All 5 pots + fallback_pot_clay
  assert.equal(resolvePotIllustration('Thịt kho trứng').assetId, 'pot_thit_kho_trung');
  assert.equal(resolvePotIllustration('Cá kho tộ').assetId, 'pot_ca_kho_to');
  assert.equal(resolvePotIllustration('Canh rau ngót thịt bằm').assetId, 'pot_canh_rau');
  assert.equal(resolvePotIllustration('Canh chua cá').assetId, 'pot_canh_chua');
  assert.equal(resolvePotIllustration('Thịt bò xào bông cải').assetId, 'pot_mon_xao');
  assert.equal(resolvePotIllustration('Thịt kho tiêu').assetId, 'fallback_pot_clay');
  assert.equal(resolvePotIllustration('').assetId, 'fallback_pot_clay');
  assert.equal(resolvePotIllustration(null).assetId, 'fallback_pot_clay');
  assert.equal(resolvePotIllustration(undefined).assetId, 'fallback_pot_clay');

  // Labels, cooked leafy greens, unknown/empty/null
  assert.equal(
    resolveFoodIllustration({ name: 'Sữa hạt óc chó', source: 'label' }).assetId,
    'fallback_packaged_item',
  );
  // Phase 2D.2 upgrade: Rau muống xào tỏi now resolves to cooked leafy greens (ing_leafy_greens_boiled)
  assert.equal(resolveFoodIllustration({ name: 'Rau muống xào tỏi' }).assetId, 'ing_leafy_greens_boiled');
  assert.equal(resolveFoodIllustration({ name: 'Món ăn chưa từng có' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: '' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration(null).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration(undefined).assetId, 'fallback_meal_bowl');

  // Category fallbacks (D12)
  assert.equal(resolveCategoryIllustration('packaged'), 'fallback_packaged_item');
  assert.equal(resolveCategoryIllustration('produce'), 'fallback_veg_basket');
  assert.equal(resolveCategoryIllustration('protein'), 'fallback_protein_group');
  assert.equal(resolveCategoryIllustration('carb'), 'fallback_carb_group');
  assert.equal(resolveCategoryIllustration('pot'), 'fallback_pot_clay');
  assert.equal(resolveCategoryIllustration('meal'), 'fallback_meal_bowl');
  assert.equal(resolveCategoryIllustration(null), 'fallback_meal_bowl');
  assert.equal(normalizeViName('  Đậu Phụ   Trắng!! '), 'dau phu trang');
});

test('source_ref conflict guard: state or food-name contradiction falls back safely to neutral asset', () => {
  // 1. Raw chicken ref + cooked state -> fallback
  const rawRefCookedState = resolveFoodIllustration({
    name: 'Ức gà phi lê',
    sourceRef: 'FDC-171077',
    state: 'cooked',
  });
  assert.notEqual(rawRefCookedState.assetId, 'ing_chicken_breast');
  assert.equal(rawRefCookedState.assetId, 'fallback_meal_bowl');
  assert.equal(rawRefCookedState.matchLevel, 'fallback');

  // 2. Raw chicken ref + cooked name -> fallback
  const rawRefCookedName = resolveFoodIllustration({
    name: 'Ức gà luộc',
    sourceRef: 'FDC-171077',
  });
  assert.notEqual(rawRefCookedName.assetId, 'ing_chicken_breast');
  assert.equal(rawRefCookedName.assetId, 'fallback_meal_bowl');

  // 3. Cooked rice ref + raw state -> fallback
  const cookedRiceRefRawState = resolveFoodIllustration({
    name: 'Cơm trắng',
    sourceRef: 'VN-C01C',
    state: 'raw',
  });
  assert.notEqual(cookedRiceRefRawState.assetId, 'ing_white_rice');
  assert.equal(cookedRiceRefRawState.assetId, 'fallback_meal_bowl');

  // 4. Cooked rice ref + raw grain name -> fallback
  const cookedRiceRefRawName = resolveFoodIllustration({
    name: 'Gạo tẻ',
    sourceRef: 'VN-C01C',
  });
  assert.notEqual(cookedRiceRefRawName.assetId, 'ing_white_rice');
  assert.equal(cookedRiceRefRawName.assetId, 'fallback_meal_bowl');

  // 5. Egg ref + fried egg name -> fallback
  const eggRefFriedName = resolveFoodIllustration({
    name: 'Trứng gà ốp la',
    sourceRef: 'VN-E01',
    state: 'cooked',
  });
  assert.notEqual(eggRefFriedName.assetId, 'ing_eggs');
  assert.equal(eggRefFriedName.assetId, 'fallback_meal_bowl');

  // 6. Completely mismatched source_ref vs food name
  assert.equal(
    resolveFoodIllustration({ name: 'Chuối tiêu', sourceRef: 'FDC-171077', state: 'raw' }).assetId,
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Thịt bò xào', sourceRef: 'VN-FR01', state: 'cooked' }).assetId,
    'fallback_meal_bowl',
  );

  // 7. New Phase 2D.2 raw/cooked source_ref contradictions
  assert.equal(
    resolveFoodIllustration({ name: 'Tôm luộc', sourceRef: 'FDC-175180', state: 'raw' }).assetId,
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Cá basa phi lê', sourceRef: 'VN-F01', state: 'cooked' }).assetId,
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Đậu phụ trắng', sourceRef: 'VN-D01', state: 'cooked' }).assetId,
    'fallback_meal_bowl',
  );
  assert.equal(
    resolveFoodIllustration({ name: 'Rau muống sống', sourceRef: 'VN-V01', state: 'cooked' }).assetId,
    'fallback_meal_bowl',
  );
});

test('Composite Dish Guard & diacritic-aware homograph disambiguation', () => {
  // Cánh gà vs Canh gà (diacritics + unaccented ambiguity)
  assert.equal(resolveFoodIllustration({ name: 'Cánh gà có xương', state: 'raw' }).assetId, 'ing_chicken_drumstick');
  assert.equal(resolveFoodIllustration({ name: 'canh ga co xuong', state: 'raw' }).assetId, 'ing_chicken_drumstick');
  assert.equal(resolveFoodIllustration({ name: 'Cánh gà nướng', state: 'cooked' }).assetId, 'ing_chicken_breast_cooked');
  assert.equal(resolveFoodIllustration({ name: 'canh ga nuong', state: 'cooked' }).assetId, 'ing_chicken_breast_cooked');
  assert.equal(resolveFoodIllustration({ name: 'Canh gà' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Canh gà hầm hạt sen' }).assetId, 'fallback_meal_bowl');
  // Unaccented bare "canh ga" without wing cue -> ambiguous -> safe fallback!
  assert.equal(resolveFoodIllustration({ name: 'canh ga' }).assetId, 'fallback_meal_bowl');

  // Áp chảo vs Cháo
  assert.equal(resolveFoodIllustration({ name: 'Cá hồi áp chảo', state: 'cooked' }).assetId, 'fallback_protein_group');
  assert.equal(resolveFoodIllustration({ name: 'ca hoi ap chao', state: 'cooked' }).assetId, 'fallback_protein_group');
  assert.equal(resolveFoodIllustration({ name: 'Cháo cá' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'chao ca' }).assetId, 'fallback_meal_bowl');

  // Existing composite dish guards preserved 100%
  assert.equal(resolveFoodIllustration({ name: 'Salad ức gà' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Bánh chuối nướng' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Sinh tố chuối' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Canh trứng gà cà chua' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Cơm trắng rang tỏi' }).assetId, 'fallback_meal_bowl');
  assert.equal(resolveFoodIllustration({ name: 'Rau câu dừa' }).assetId, 'fallback_meal_bowl');

  // Gạo sống vs Cơm chín (by name)
  assert.equal(resolveFoodIllustration({ name: 'Gạo tẻ sống', state: 'raw' }).assetId, 'ing_rice_grain');
  assert.equal(resolveFoodIllustration({ name: 'Cơm trắng', state: 'cooked' }).assetId, 'ing_white_rice');
  assert.equal(resolveFoodIllustration({ name: 'Cơm trắng', state: 'raw' }).assetId, 'ing_rice_grain');

  // Complete dishes & pots NOT blocked by Composite Dish Guard
  assert.equal(resolveFoodIllustration({ name: 'Phở bò' }).assetId, 'dish_pho_bo');
  assert.equal(resolveFoodIllustration({ name: 'Bún bò Huế' }).assetId, 'dish_bun_bo_hue');
  assert.equal(resolveFoodIllustration({ name: 'Cơm tấm sườn bì chả' }).assetId, 'dish_com_tam');
  assert.equal(resolveFoodIllustration({ name: 'Cơm gà Hội An' }).assetId, 'dish_com_ga');
  assert.equal(resolveFoodIllustration({ name: 'Bánh mì thịt nướng' }).assetId, 'dish_banh_mi_thit');
  assert.equal(resolveFoodIllustration({ name: 'Trà đá' }).assetId, 'dish_tra_da');
  assert.equal(resolveFoodIllustration({ name: 'Thịt kho trứng' }).assetId, 'pot_thit_kho_trung');

  for (const variant of [
    'Thịt kho trứng',
    'Thịt kho trứng vịt',
    'Thịt ba chỉ kho trứng',
    'Thịt ba chỉ kho trứng vịt',
  ]) {
    assert.equal(resolvePotIllustration(variant).assetId, 'pot_thit_kho_trung');
    assert.equal(resolveFoodIllustration({ name: variant }).assetId, 'pot_thit_kho_trung');
  }

  assert.notEqual(resolvePotIllustration('Thịt kho tiêu').assetId, 'pot_thit_kho_trung');
  assert.equal(resolvePotIllustration('Thịt kho tiêu').assetId, 'fallback_pot_clay');
  assert.notEqual(resolveFoodIllustration({ name: 'Thịt ba chỉ kho tiêu' }).assetId, 'pot_thit_kho_trung');
});

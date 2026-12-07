import { calcNutritionForGrams, round1 } from '../shared/nutrition';
import type { FoodState, PantryStore } from '../shared/schemas/domain';
import type {
  FoodCandidate,
  NutritionMacros,
  ParsedItem,
  ParseResponse,
} from '../shared/schemas/parse';
import { vnNorm } from '../shared/units';
import {
  createClientUuid,
  getVietnamDateKey,
  type CommitPantryItemDraft,
  type PantryFoodInfo,
  type PantryItemWithFood,
} from './api';

export interface EditableReceiptItem {
  localId: string;
  rawLabel: string;
  grams: number;
  gramsText: string;
  initialFoodId: string | null;
  selectedFoodId: string | null;
  selectedCandidate: FoodCandidate | null;
  candidates: FoodCandidate[];
  learnReceiptAlias: boolean;
  confidence: number;
  fallbackNutrition: NutritionMacros;
  state: FoodState;
}

const OIL_NAME_PATTERN =
  /\b(dau an|dau thuc vat|dau dau nanh|dau huong duong|dau cai|dau lac|dau oliu|dau o liu|dau me|dau gao|dau dua|dau cooking|mo heo|mo lon|mo ga|bo lat|bo nhat)\b/;

function isOilName(name: string): boolean {
  const norm = vnNorm(name);
  if (!norm) return false;
  if (norm.includes('dau phu') || norm.includes('dau hu') || norm.includes('dau hao')) {
    return false;
  }
  return OIL_NAME_PATTERN.test(norm);
}

export function getPantryStoreLabel(store: PantryStore | null | undefined): string {
  switch (store) {
    case 'bhx':
      return 'Bách Hóa Xanh';
    case 'maxidi':
      return 'Maxidi';
    case 'market':
    case 'other':
    default:
      return 'Siêu thị / Chợ';
  }
}

export function getPantryStoreShortLabel(store: PantryStore | null | undefined): string {
  switch (store) {
    case 'bhx':
      return 'BHX';
    case 'maxidi':
      return 'Maxidi';
    case 'market':
      return 'Chợ';
    case 'other':
    default:
      return 'Khác';
  }
}

export function formatPantryDate(isoString: string, now = new Date()): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';

  const itemKey = getVietnamDateKey(d);
  const todayKey = getVietnamDateKey(now);
  if (itemKey === todayKey) return 'Hôm nay';

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (itemKey === getVietnamDateKey(yesterday)) return 'Hôm qua';

  const [, mm, dd] = itemKey.split('-');
  return dd && mm ? `${dd}/${mm}` : itemKey;
}

export function buildEditableReceiptItems(
  parsedItems: ReadonlyArray<ParsedItem>,
  requestId: string,
): EditableReceiptItem[] {
  return parsedItems.map((item, idx) => {
    const initialFoodId = item.match.food_id ?? null;
    const candidates = item.match.candidates.slice(0, 3);
    const selectedCandidate =
      (initialFoodId
        ? candidates.find((c) => c.food_id === initialFoodId)
        : undefined) ?? null;
    const grams = round1(item.grams > 0 ? item.grams : 100);

    return {
      // Preserve the request UUID's version/variant and derive a stable per-line key.
      localId: requestId.slice(0, -8) +
        ((Number.parseInt(requestId.slice(-8), 16) + idx) >>> 0).toString(16).padStart(8, '0'),
      rawLabel: item.raw_name.trim(),
      grams,
      gramsText: String(grams),
      initialFoodId,
      selectedFoodId: selectedCandidate ? selectedCandidate.food_id : null,
      selectedCandidate,
      candidates,
      learnReceiptAlias: false,
      confidence: item.confidence,
      fallbackNutrition: { ...item.nutrition },
      state: item.state,
    };
  });
}

export function updateReceiptItemGrams(
  row: EditableReceiptItem,
  gramsText: string,
): EditableReceiptItem {
  const normalized = gramsText.replace(',', '.');
  const parsed = Number(normalized);
  const validGrams =
    normalized.trim() !== '' && Number.isFinite(parsed) && parsed >= 0
      ? round1(parsed)
      : 0;

  return {
    ...row,
    gramsText,
    grams: validGrams,
  };
}

export function selectReceiptItemCandidate(
  row: EditableReceiptItem,
  candidate: FoodCandidate,
): EditableReceiptItem {
  const exists = row.candidates.some((c) => c.food_id === candidate.food_id);
  const nextCandidates = exists
    ? row.candidates
    : [candidate, ...row.candidates].slice(0, 4);

  // Tự động đánh dấu học viết tắt hóa đơn khi người dùng đổi sang món khác lựa chọn ban đầu
  // (hoặc chọn món cho dòng trước đó chưa khớp được).
  const changedFromInitial =
    row.initialFoodId === null
      ? true
      : candidate.food_id !== row.initialFoodId;

  return {
    ...row,
    selectedFoodId: candidate.food_id,
    selectedCandidate: candidate,
    candidates: nextCandidates,
    learnReceiptAlias: changedFromInitial && row.rawLabel.trim().length > 0,
  };
}

export function toCommitPantryItems(
  rows: ReadonlyArray<EditableReceiptItem>,
): CommitPantryItemDraft[] {
  const drafts: CommitPantryItemDraft[] = [];
  for (const row of rows) {
    if (!row.selectedFoodId) continue;
    drafts.push({
      clientId: row.localId,
      foodId: row.selectedFoodId,
      rawLabel: row.rawLabel || null,
      purchasedGrams: row.grams > 0 ? round1(row.grams) : null,
      learnReceiptAlias: row.learnReceiptAlias && row.rawLabel.trim().length > 0,
    });
  }
  return drafts;
}

function foodInfoToCandidate(
  food: PantryFoodInfo,
  inPantry: boolean,
): FoodCandidate {
  return {
    food_id: food.id,
    name_vi: food.name_vi,
    state: food.state,
    source: food.source,
    score: 1,
    in_pantry: inPantry,
    is_custom: false,
    cooked_yield_factor: food.cooked_yield_factor,
    per_100g: {
      kcal: food.kcal_per_100g,
      protein_g: food.protein_per_100g,
      carb_g: food.carb_per_100g,
      fat_g: food.fat_per_100g,
      edible_ratio: food.edible_ratio,
      cooked_yield_factor: food.cooked_yield_factor,
    },
  };
}

function buildParsedItemFromCandidate(params: {
  rawName: string;
  grams: number;
  targetState: FoodState;
  candidate: FoodCandidate;
  confidence?: number;
  flags?: ParsedItem['flags'];
}): ParsedItem {
  const safeGrams = round1(Math.max(1, params.grams));
  const cookedYield =
    params.candidate.cooked_yield_factor ??
    params.candidate.per_100g.cooked_yield_factor ??
    null;

  const calc = calcNutritionForGrams(
    {
      state: params.candidate.state,
      kcal_per_100g: params.candidate.per_100g.kcal,
      protein_per_100g: params.candidate.per_100g.protein_g,
      carb_per_100g: params.candidate.per_100g.carb_g,
      fat_per_100g: params.candidate.per_100g.fat_g,
      edible_ratio: params.candidate.per_100g.edible_ratio,
      cooked_yield_factor: cookedYield,
    },
    safeGrams,
    { inputState: params.targetState },
  );

  return {
    raw_name: params.rawName,
    grams: safeGrams,
    state: params.targetState,
    confidence: params.confidence ?? 1,
    match: {
      food_id: params.candidate.food_id,
      candidates: [params.candidate],
    },
    nutrition: {
      kcal: calc.kcal,
      protein_g: calc.protein_g,
      carb_g: calc.carb_g,
      fat_g: calc.fat_g,
    },
    flags: params.flags ?? [],
  };
}

function buildAutoPotName(names: ReadonlyArray<string>): string {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  if (cleaned.length === 0) return 'Nồi mới';
  if (cleaned.length === 1) return `Nồi ${cleaned[0]}`;
  return `Nồi ${cleaned[0]}, ${cleaned[1]}`;
}

function createOilParsedItem(
  oilFood: PantryFoodInfo | null | undefined,
  oilGrams: number,
): ParsedItem | null {
  if (!oilFood || !Number.isFinite(oilGrams) || oilGrams <= 0) return null;
  const candidate = foodInfoToCandidate(oilFood, false);
  return buildParsedItemFromCandidate({
    rawName: oilFood.name_vi,
    grams: round1(oilGrams),
    targetState: 'na',
    candidate,
    confidence: 0.9,
    flags: ['oil_suggestion'],
  });
}

function buildSyntheticMeta(): ParseResponse['meta'] {
  return {
    model: 'local_draft',
    escalated: false,
    latency_ms: { llm: 0, embed: 0, match: 0, total: 0 },
  };
}

/**
 * Tạo ParseResponse chế độ `cook` từ các dòng hóa đơn đã xác nhận ("Nấu Nồi luôn"),
 * mặc định trạng thái `raw` và tự gợi ý dòng dầu ăn theo `defaultOilG`.
 */
export function buildCookDraftFromReceiptItems(params: {
  rows: ReadonlyArray<EditableReceiptItem>;
  defaultOilG: number;
  oilFood: PantryFoodInfo | null;
}): ParseResponse {
  const items: ParsedItem[] = [];
  const namesForTitle: string[] = [];

  for (const row of params.rows) {
    const safeGrams = round1(row.grams > 0 ? row.grams : 100);
    if (row.selectedCandidate) {
      const targetState: FoodState =
        row.selectedCandidate.state === 'na' ? 'na' : 'raw';
      namesForTitle.push(row.selectedCandidate.name_vi);
      items.push(
        buildParsedItemFromCandidate({
          rawName: row.rawLabel || row.selectedCandidate.name_vi,
          grams: safeGrams,
          targetState,
          candidate: row.selectedCandidate,
          confidence: row.confidence,
        }),
      );
    } else {
      namesForTitle.push(row.rawLabel);
      items.push({
        raw_name: row.rawLabel,
        grams: safeGrams,
        state: row.state === 'na' ? 'na' : 'raw',
        confidence: row.confidence,
        match: { candidates: row.candidates },
        nutrition: { ...row.fallbackNutrition },
        flags: ['ai_estimate'],
      });
    }
  }

  const alreadyHasOil = items.some((it) => {
    if (isOilName(it.raw_name)) return true;
    const cand = it.match.candidates.find((c) => c.food_id === it.match.food_id);
    return cand ? isOilName(cand.name_vi) : false;
  });

  if (!alreadyHasOil && params.defaultOilG > 0) {
    const oilItem = createOilParsedItem(params.oilFood, params.defaultOilG);
    if (oilItem) {
      items.push(oilItem);
    }
  }

  return {
    request_id: createClientUuid(),
    intent: 'cook',
    cooking_method: 'kho',
    pot_name: buildAutoPotName(namesForTitle),
    items,
    meta: buildSyntheticMeta(),
  };
}

/**
 * Tạo ParseResponse chế độ `cook` hoặc `meal` từ các nguyên liệu chọn trong Tủ đồ.
 */
export function buildDraftFromPantryItems(params: {
  mode: 'cook' | 'meal';
  pantryItems: ReadonlyArray<PantryItemWithFood>;
  defaultOilG?: number;
  oilFood?: PantryFoodInfo | null;
}): ParseResponse {
  const items: ParsedItem[] = [];
  const namesForTitle: string[] = [];

  for (const item of params.pantryItems) {
    if (!item.food) continue;
    const candidate = foodInfoToCandidate(item.food, true);
    const grams =
      item.purchased_grams && item.purchased_grams > 0
        ? round1(item.purchased_grams)
        : 150;
    const targetState: FoodState =
      params.mode === 'cook'
        ? item.food.state === 'na'
          ? 'na'
          : 'raw'
        : item.food.state;

    namesForTitle.push(item.food.name_vi);
    items.push(
      buildParsedItemFromCandidate({
        rawName: item.food.name_vi,
        grams,
        targetState,
        candidate,
        confidence: 1,
      }),
    );
  }

  if (params.mode === 'cook') {
    const alreadyHasOil = items.some((it) => isOilName(it.raw_name));
    const oilG = params.defaultOilG ?? 10;
    if (!alreadyHasOil && oilG > 0) {
      const oilItem = createOilParsedItem(params.oilFood, oilG);
      if (oilItem) {
        items.push(oilItem);
      }
    }

    return {
      request_id: createClientUuid(),
      intent: 'cook',
      cooking_method: 'kho',
      pot_name: buildAutoPotName(namesForTitle),
      items,
      meta: buildSyntheticMeta(),
    };
  }

  return {
    request_id: createClientUuid(),
    intent: 'meal',
    items,
    meta: buildSyntheticMeta(),
  };
}

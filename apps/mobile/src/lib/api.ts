import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';
import {
  ParseResponseSchema,
  type ParseHint,
  type ParseResponse,
} from '../shared/schemas/parse';
import type {
  ActivityLevel,
  CookingMethod,
  FoodSource,
  FoodState,
  GoalDirection,
  ItemFlag,
  MealInputKind,
  MealLog,
  MealLogItem,
  MealSlot,
  Pot,
  PotIngredient,
  PotStatus,
  Profile,
  Sex,
} from '../shared/schemas/domain';
import type {
  CommitCustomFoodInput,
  CommitCustomFoodPayload,
  CommitMealItemInput,
  CommitMealPayload,
  CommitPotIngredientInput,
  CommitPotPayload,
  CommitPotResult,
} from '../shared/schemas/rpc';
import { round1, sumNutrition } from '../shared/nutrition';

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

export interface TodayMealWithItems extends MealLog {
  meal_log_items: MealLogItem[];
}

export interface TodaySummaryData {
  dateKey: string;
  meals: TodayMealWithItems[];
  totals: {
    kcal: number;
    protein_g: number;
    carb_g: number;
    fat_g: number;
  };
}

export interface QuickRepeatItem {
  key: string;
  kind: 'custom' | 'recent' | 'starter';
  food_id: string | null;
  display_name: string;
  state: FoodState;
  grams: number;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  source: FoodSource;
  subtitle?: string;
}

export interface CommitMealResult {
  meal_log_id: string;
  deduplicated: boolean;
  total_kcal: number;
  total_protein_g: number;
  total_carb_g: number;
  total_fat_g: number;
  item_count?: number;
  missing_queued?: number;
}

export interface CommitCustomFoodResult {
  food_id: string;
  deduplicated: boolean;
  name_vi: string;
  state: FoodState;
  source: FoodSource;
}

export interface PotWithIngredients extends Pot {
  pot_ingredients: PotIngredient[];
}

export interface ProfileUpsertInput {
  display_name?: string | null;
  sex: Sex | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal_direction: GoalDirection;
  target_kcal: number;
  target_protein_g: number;
  target_carb_g: number;
  target_fat_g: number;
  target_overridden: boolean;
  portion_prefs: { bat_com_g: number; [key: string]: number };
  default_oil_g: number;
  tz?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Trả về ngày hiện tại dạng YYYY-MM-DD theo múi giờ Việt Nam (UTC+7).
 */
export function getVietnamDateKey(now = new Date()): string {
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const vn = new Date(vnMs);
  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}`;
}

/**
 * Trả về ISO 8601 có offset +07:00 cho thời điểm hiện tại.
 */
export function getVietnamIsoNow(now = new Date()): string {
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const vn = new Date(vnMs);
  return (
    `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}` +
    `T${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}:${pad2(vn.getUTCSeconds())}+07:00`
  );
}

export function getVietnamTodayRange(now = new Date()): {
  dateKey: string;
  startIso: string;
  endIso: string;
} {
  const dateKey = getVietnamDateKey(now);
  return {
    dateKey,
    startIso: `${dateKey}T00:00:00+07:00`,
    endIso: `${dateKey}T23:59:59.999+07:00`,
  };
}

export function guessMealSlot(now = new Date()): MealSlot {
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const hour = new Date(vnMs).getUTCHours();
  if (hour >= 5 && hour < 10) return 'breakfast';
  if (hour >= 10 && hour < 15) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snack';
}

export function formatVietnamTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}`;
}

export function createClientUuid(): string {
  return Crypto.randomUUID();
}

export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Không tải được hồ sơ: ${error.message}`);
  }
  if (!data) {
    return null;
  }

  const rawPrefs = (data.portion_prefs ?? { bat_com_g: 180 }) as Record<string, number>;
  return {
    user_id: data.user_id,
    display_name: data.display_name ?? null,
    sex: data.sex ?? null,
    birth_year: data.birth_year !== null ? Number(data.birth_year) : null,
    height_cm: data.height_cm !== null ? Number(data.height_cm) : null,
    weight_kg: data.weight_kg !== null ? Number(data.weight_kg) : null,
    activity_level: data.activity_level ?? null,
    goal_direction: (data.goal_direction ?? 'gain') as GoalDirection,
    target_kcal: Number(data.target_kcal ?? 2500),
    target_protein_g: Number(data.target_protein_g ?? 140),
    target_carb_g: Number(data.target_carb_g ?? 320),
    target_fat_g: Number(data.target_fat_g ?? 70),
    target_overridden: Boolean(data.target_overridden),
    portion_prefs: {
      ...rawPrefs,
      bat_com_g: Number(rawPrefs.bat_com_g ?? 180),
    },
    default_oil_g: Number(data.default_oil_g ?? 10),
    reminder_times: Array.isArray(data.reminder_times)
      ? data.reminder_times
      : ['07:30', '12:00', '18:30'],
    tz: data.tz ?? DEFAULT_TZ,
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export async function upsertUserProfile(
  userId: string,
  input: ProfileUpsertInput,
): Promise<Profile> {
  const row = {
    user_id: userId,
    display_name: input.display_name ?? null,
    sex: input.sex,
    birth_year: input.birth_year,
    height_cm: input.height_cm,
    weight_kg: input.weight_kg,
    activity_level: input.activity_level,
    goal_direction: input.goal_direction,
    target_kcal: Math.round(input.target_kcal),
    target_protein_g: Math.round(input.target_protein_g),
    target_carb_g: Math.round(input.target_carb_g),
    target_fat_g: Math.round(input.target_fat_g),
    target_overridden: input.target_overridden,
    portion_prefs: input.portion_prefs,
    default_oil_g: round1(input.default_oil_g),
    tz: input.tz ?? DEFAULT_TZ,
  };

  const { error } = await supabase
    .from('profiles')
    .upsert(row, { onConflict: 'user_id' });

  if (error) {
    throw new Error(`Lưu hồ sơ thất bại: ${error.message}`);
  }

  const saved = await fetchUserProfile(userId);
  if (!saved) {
    throw new Error('Đã lưu hồ sơ nhưng không đọc lại được bản ghi.');
  }
  return saved;
}

async function callParseEndpoint(
  input:
    | { kind: 'text'; text: string }
    | { kind: 'audio'; media_b64: string; mime: 'audio/mp4' | 'audio/m4a' }
    | { kind: 'image'; media_b64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp' },
  tz = DEFAULT_TZ,
  hint: ParseHint = 'auto',
): Promise<ParseResponse> {
  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionErr || !accessToken) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }

  const idempotencyKey = createClientUuid();
  const resp = await fetch(`${SUPABASE_URL}/functions/v1/parse`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      input,
      hint,
      client_time: getVietnamIsoNow(),
      tz,
    }),
  });

  const rawText = await resp.text();
  let json: unknown = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    json = null;
  }

  if (!resp.ok) {
    const errMsg =
      (json as { error?: { message?: string } } | null)?.error?.message ??
      `Máy chủ trả lỗi HTTP ${resp.status}`;
    throw new Error(errMsg);
  }

  const parsed = ParseResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error('Phản hồi từ AI không đúng định dạng hợp đồng.');
  }
  return parsed.data;
}

/**
 * Gọi Edge Function POST /functions/v1/parse cho nhánh text (gắn JWT + Idempotency-Key UUID).
 */
export async function parseTextMeal(
  text: string,
  tz = DEFAULT_TZ,
): Promise<ParseResponse> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập nội dung bữa ăn.');
  }
  return callParseEndpoint({ kind: 'text', text: trimmed }, tz, 'auto');
}

/**
 * Gọi Edge Function POST /functions/v1/parse cho nhánh giọng nói (1 lần gọi đa phương thức).
 */
export async function parseAudioMeal(
  mediaBase64: string,
  mime: 'audio/mp4' | 'audio/m4a' = 'audio/mp4',
  tz = DEFAULT_TZ,
): Promise<ParseResponse> {
  if (!mediaBase64) {
    throw new Error('Dữ liệu ghi âm trống.');
  }
  return callParseEndpoint({ kind: 'audio', media_b64: mediaBase64, mime }, tz, 'auto');
}

/**
 * Gọi Edge Function POST /functions/v1/parse cho ảnh nhãn dinh dưỡng (hint = 'label', kèm Idempotency-Key UUID).
 */
export async function parseImageLabel(
  mediaBase64: string,
  mime: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg',
  tz = DEFAULT_TZ,
): Promise<ParseResponse> {
  if (!mediaBase64) {
    throw new Error('Dữ liệu ảnh trống.');
  }
  return callParseEndpoint({ kind: 'image', media_b64: mediaBase64, mime }, tz, 'label');
}

/**
 * Gọi RPC commit_meal (atomic, chống trùng bằng p_client_id).
 */
export async function commitMealRpc(params: {
  inputKind: MealInputKind;
  transcript?: string | null;
  wasEdited: boolean;
  items: CommitMealItemInput[];
  mealSlot?: MealSlot | null;
  eatenAt?: string;
  clientId?: string;
}): Promise<CommitMealResult> {
  const payload: CommitMealPayload = {
    p_client_id: params.clientId ?? createClientUuid(),
    p_eaten_at: params.eatenAt ?? getVietnamIsoNow(),
    p_meal_slot: params.mealSlot ?? guessMealSlot(),
    p_input_kind: params.inputKind,
    p_transcript: params.transcript ?? null,
    p_was_edited: params.wasEdited,
    p_items: params.items,
  };

  const { data, error } = await supabase.rpc('commit_meal', payload);
  if (error) {
    throw new Error(`Lưu bữa ăn thất bại: ${error.message}`);
  }
  return data as CommitMealResult;
}

/**
 * Gọi RPC commit_pot (atomic, chống trùng bằng p_client_id, tự học profiles.default_oil_g).
 */
export async function commitPotRpc(params: {
  name: string;
  cookingMethod?: CookingMethod | null;
  totalCookedGrams?: number | null;
  plannedServings?: number | null;
  ingredients: CommitPotIngredientInput[];
  clientId?: string;
}): Promise<CommitPotResult> {
  const payload: CommitPotPayload = {
    p_client_id: params.clientId ?? createClientUuid(),
    p_name: params.name.trim(),
    p_cooking_method: params.cookingMethod ?? null,
    p_total_cooked_grams:
      params.totalCookedGrams !== undefined && params.totalCookedGrams !== null
        ? round1(params.totalCookedGrams)
        : null,
    p_planned_servings:
      params.plannedServings !== undefined && params.plannedServings !== null
        ? params.plannedServings
        : null,
    p_ingredients: params.ingredients,
  };

  const { data, error } = await supabase.rpc('commit_pot', payload);
  if (error) {
    throw new Error(`Lưu Nồi thất bại: ${error.message}`);
  }
  return data as CommitPotResult;
}

/**
 * Gọi RPC commit_custom_food (atomic, chống trùng bằng p_client_id).
 */
export async function commitCustomFoodRpc(params: {
  food: CommitCustomFoodInput;
  clientId?: string;
}): Promise<CommitCustomFoodResult> {
  const payload: CommitCustomFoodPayload = {
    p_client_id: params.clientId ?? createClientUuid(),
    p_food: params.food,
  };

  const { data, error } = await supabase.rpc('commit_custom_food', payload);
  if (error) {
    throw new Error(`Lưu món riêng thất bại: ${error.message}`);
  }
  return data as CommitCustomFoodResult;
}

function mapPotRow(row: Record<string, unknown>): PotWithIngredients {
  const rawIngredients = Array.isArray(row.pot_ingredients)
    ? (row.pot_ingredients as Array<Record<string, unknown>>)
    : [];

  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    cooking_method: (row.cooking_method ?? null) as CookingMethod | null,
    total_raw_grams: Number(row.total_raw_grams ?? 0),
    total_cooked_grams:
      row.total_cooked_grams !== null && row.total_cooked_grams !== undefined
        ? Number(row.total_cooked_grams)
        : null,
    planned_servings:
      row.planned_servings !== null && row.planned_servings !== undefined
        ? Number(row.planned_servings)
        : null,
    consumed_fraction: Number(row.consumed_fraction ?? 0),
    total_kcal: Number(row.total_kcal ?? 0),
    total_protein_g: Number(row.total_protein_g ?? 0),
    total_carb_g: Number(row.total_carb_g ?? 0),
    total_fat_g: Number(row.total_fat_g ?? 0),
    status: (row.status ?? 'active') as PotStatus,
    cooked_at: String(row.cooked_at),
    client_id: String(row.client_id),
    created_at: row.created_at ? String(row.created_at) : undefined,
    pot_ingredients: rawIngredients.map((ing) => ({
      id: String(ing.id),
      pot_id: String(ing.pot_id),
      food_id: ing.food_id ? String(ing.food_id) : null,
      display_name: String(ing.display_name),
      raw_grams: Number(ing.raw_grams ?? 0),
      edible_grams: Number(ing.edible_grams ?? 0),
      kcal: Number(ing.kcal ?? 0),
      protein_g: Number(ing.protein_g ?? 0),
      carb_g: Number(ing.carb_g ?? 0),
      fat_g: Number(ing.fat_g ?? 0),
      is_oil_suggestion: Boolean(ing.is_oil_suggestion),
      source: (ing.source ?? 'user') as FoodSource,
      confidence: Number(ing.confidence ?? 1),
    })),
  };
}

const POT_SELECT_FIELDS = `
  id, user_id, name, cooking_method, total_raw_grams, total_cooked_grams,
  planned_servings, consumed_fraction, total_kcal, total_protein_g,
  total_carb_g, total_fat_g, status, cooked_at, client_id, created_at,
  pot_ingredients (
    id, pot_id, food_id, display_name, raw_grams, edible_grams,
    kcal, protein_g, carb_g, fat_g, is_oil_suggestion, source, confidence
  )
`;

/**
 * Lấy danh sách các Nồi đang active của người dùng.
 */
export async function fetchActivePots(userId: string): Promise<PotWithIngredients[]> {
  const { data, error } = await supabase
    .from('pots')
    .select(POT_SELECT_FIELDS)
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('cooked_at', { ascending: false })
    .limit(20);

  if (error) {
    throw new Error(`Không tải được danh sách Nồi: ${error.message}`);
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map(mapPotRow);
}

/**
 * Lấy cả Nồi đang ăn (active) và Nồi đã ăn hết gần đây (finished).
 */
export async function fetchUserPots(userId: string): Promise<{
  active: PotWithIngredients[];
  finished: PotWithIngredients[];
}> {
  const [activeRes, finishedRes] = await Promise.all([
    supabase
      .from('pots')
      .select(POT_SELECT_FIELDS)
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('cooked_at', { ascending: false })
      .limit(20),
    supabase
      .from('pots')
      .select(POT_SELECT_FIELDS)
      .eq('user_id', userId)
      .eq('status', 'finished')
      .order('cooked_at', { ascending: false })
      .limit(10),
  ]);

  if (activeRes.error) {
    throw new Error(`Không tải được Nồi đang ăn: ${activeRes.error.message}`);
  }
  if (finishedRes.error) {
    throw new Error(`Không tải được lịch sử Nồi: ${finishedRes.error.message}`);
  }

  return {
    active: ((activeRes.data ?? []) as Array<Record<string, unknown>>).map(mapPotRow),
    finished: ((finishedRes.data ?? []) as Array<Record<string, unknown>>).map(mapPotRow),
  };
}

/**
 * Cập nhật khối lượng chín tổng (total_cooked_grams) cho một Nồi (RLS bảo vệ user_id).
 */
export async function updatePotCookedGrams(
  potId: string,
  totalCookedGrams: number | null,
): Promise<PotWithIngredients> {
  const value =
    totalCookedGrams !== null && Number.isFinite(totalCookedGrams) && totalCookedGrams > 0
      ? round1(totalCookedGrams)
      : null;

  const { data, error } = await supabase
    .from('pots')
    .update({ total_cooked_grams: value })
    .eq('id', potId)
    .select(POT_SELECT_FIELDS)
    .single();

  if (error) {
    throw new Error(`Cập nhật gram chín thất bại: ${error.message}`);
  }
  return mapPotRow(data as Record<string, unknown>);
}

/**
 * Đánh dấu Nồi đã ăn hết (hoặc mở lại thành active nếu cần).
 */
export async function markPotFinished(
  potId: string,
  status: PotStatus = 'finished',
): Promise<PotWithIngredients> {
  const { data, error } = await supabase
    .from('pots')
    .update({ status })
    .eq('id', potId)
    .select(POT_SELECT_FIELDS)
    .single();

  if (error) {
    throw new Error(`Cập nhật trạng thái Nồi thất bại: ${error.message}`);
  }
  return mapPotRow(data as Record<string, unknown>);
}

/**
 * Lấy danh sách bữa ăn và tổng dinh dưỡng của ngày hôm nay (theo giờ Việt Nam).
 */
export async function fetchTodayMeals(userId: string): Promise<TodaySummaryData> {
  const { dateKey, startIso, endIso } = getVietnamTodayRange();

  const { data, error } = await supabase
    .from('meal_logs')
    .select(
      `
      id, user_id, eaten_at, meal_slot, input_kind, transcript,
      total_kcal, total_protein_g, total_carb_g, total_fat_g,
      was_edited, client_id, created_at,
      meal_log_items (
        id, meal_log_id, food_id, pot_id, display_name, state,
        grams, portion_fraction, kcal, protein_g, carb_g, fat_g,
        source, confidence, flags
      )
    `,
    )
    .eq('user_id', userId)
    .gte('eaten_at', startIso)
    .lte('eaten_at', endIso)
    .order('eaten_at', { ascending: false });

  if (error) {
    throw new Error(`Không tải được nhật ký hôm nay: ${error.message}`);
  }

  const meals: TodayMealWithItems[] = (data ?? []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    eaten_at: row.eaten_at,
    meal_slot: (row.meal_slot ?? null) as MealSlot | null,
    input_kind: row.input_kind as MealInputKind,
    transcript: row.transcript ?? null,
    total_kcal: Number(row.total_kcal ?? 0),
    total_protein_g: Number(row.total_protein_g ?? 0),
    total_carb_g: Number(row.total_carb_g ?? 0),
    total_fat_g: Number(row.total_fat_g ?? 0),
    was_edited: Boolean(row.was_edited),
    client_id: row.client_id,
    created_at: row.created_at,
    meal_log_items: ((row.meal_log_items ?? []) as Array<Record<string, unknown>>).map(
      (it) => ({
        id: String(it.id),
        meal_log_id: String(it.meal_log_id),
        food_id: it.food_id ? String(it.food_id) : null,
        pot_id: it.pot_id ? String(it.pot_id) : null,
        display_name: String(it.display_name),
        state: (it.state ?? 'cooked') as FoodState,
        grams: it.grams !== null && it.grams !== undefined ? Number(it.grams) : null,
        portion_fraction:
          it.portion_fraction !== null && it.portion_fraction !== undefined
            ? Number(it.portion_fraction)
            : null,
        kcal: Number(it.kcal ?? 0),
        protein_g: Number(it.protein_g ?? 0),
        carb_g: Number(it.carb_g ?? 0),
        fat_g: Number(it.fat_g ?? 0),
        source: (it.source ?? 'user') as FoodSource,
        confidence: Number(it.confidence ?? 1),
        flags: Array.isArray(it.flags) ? (it.flags as ItemFlag[]) : [],
      }),
    ),
  }));

  const totals = sumNutrition(
    meals.map((m) => ({
      kcal: m.total_kcal,
      protein_g: m.total_protein_g,
      carb_g: m.total_carb_g,
      fat_g: m.total_fat_g,
    })),
  );

  return { dateKey, meals, totals };
}

function quickRepeatCacheKey(userId: string): string {
  return `lang_quick_repeat_v1_${userId}`;
}

export async function readCachedQuickRepeat(
  userId: string,
): Promise<QuickRepeatItem[]> {
  try {
    const raw = await AsyncStorage.getItem(quickRepeatCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuickRepeatItem[]) : [];
  } catch {
    return [];
  }
}

export async function writeCachedQuickRepeat(
  userId: string,
  items: QuickRepeatItem[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(quickRepeatCacheKey(userId), JSON.stringify(items));
  } catch {
    // Bỏ qua lỗi cache cục bộ
  }
}

const STARTER_FOOD_NAMES = [
  'Cơm trắng',
  'Ức gà luộc',
  'Trứng gà luộc',
  'Chuối tiêu',
  'Whey protein',
  'Sữa tươi không đường',
];

/**
 * Tải danh sách Ăn lại 1 chạm: ưu tiên món riêng (owner_id = user) + món gần đây từ meal_logs.
 * Nếu người dùng mới chưa có lịch sử, bổ sung vài món phổ biến để có thể thử 1 chạm ngay.
 */
export async function refreshQuickRepeatItems(
  userId: string,
): Promise<QuickRepeatItem[]> {
  const [customRes, recentMealsRes] = await Promise.all([
    supabase
      .from('foods')
      .select(
        'id, name_vi, state, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, serving_size_g, serving_label, source',
      )
      .eq('owner_id', userId)
      .order('updated_at', { ascending: false })
      .limit(8),
    supabase
      .from('meal_logs')
      .select(
        `
        eaten_at,
        meal_log_items (
          food_id, pot_id, display_name, state, grams, kcal, protein_g, carb_g, fat_g, source
        )
      `,
      )
      .eq('user_id', userId)
      .order('eaten_at', { ascending: false })
      .limit(15),
  ]);

  const results: QuickRepeatItem[] = [];
  const seen = new Set<string>();

  // 1. Món riêng của người dùng
  for (const f of customRes.data ?? []) {
    const grams = f.serving_size_g ? Number(f.serving_size_g) : 100;
    const factor = grams / 100;
    const key = `custom:${f.id}:${grams}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      key,
      kind: 'custom',
      food_id: f.id,
      display_name: f.name_vi,
      state: (f.state ?? 'na') as FoodState,
      grams: round1(grams),
      kcal: round1(Number(f.kcal_per_100g) * factor),
      protein_g: round1(Number(f.protein_per_100g) * factor),
      carb_g: round1(Number(f.carb_per_100g) * factor),
      fat_g: round1(Number(f.fat_per_100g) * factor),
      source: (f.source ?? 'user') as FoodSource,
      subtitle: f.serving_label ?? `${round1(grams)}g · Món riêng`,
    });
  }

  // 2. Món gần đây đã ghi
  for (const meal of recentMealsRes.data ?? []) {
    const items = (meal.meal_log_items ?? []) as Array<Record<string, unknown>>;
    for (const it of items) {
      if (it.pot_id) continue;
      const grams = Number(it.grams ?? 0);
      if (grams <= 0) continue;
      const foodId = it.food_id ? String(it.food_id) : null;
      const displayName = String(it.display_name ?? '').trim();
      const state = (it.state ?? 'cooked') as FoodState;
      if (!displayName) continue;

      const dedupKey = `recent:${foodId ?? displayName.toLowerCase()}:${round1(grams)}:${state}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      results.push({
        key: dedupKey,
        kind: 'recent',
        food_id: foodId,
        display_name: displayName,
        state,
        grams: round1(grams),
        kcal: round1(Number(it.kcal ?? 0)),
        protein_g: round1(Number(it.protein_g ?? 0)),
        carb_g: round1(Number(it.carb_g ?? 0)),
        fat_g: round1(Number(it.fat_g ?? 0)),
        source: (it.source ?? 'user') as FoodSource,
        subtitle: `${round1(grams)}g · Gần đây`,
      });

      if (results.length >= 12) break;
    }
    if (results.length >= 12) break;
  }

  // 3. Nếu chưa đủ 4 món (tài khoản mới), thêm vài món quen thuộc từ DB chung
  if (results.length < 4) {
    const { data: starters } = await supabase
      .from('foods')
      .select(
        'id, name_vi, state, kcal_per_100g, protein_per_100g, carb_per_100g, fat_per_100g, serving_size_g, serving_label, source',
      )
      .is('owner_id', null)
      .in('name_vi', STARTER_FOOD_NAMES)
      .limit(6);

    for (const f of starters ?? []) {
      const defaultGrams =
        f.serving_size_g
          ? Number(f.serving_size_g)
          : f.name_vi === 'Cơm trắng'
            ? 180
            : f.name_vi === 'Ức gà luộc'
              ? 150
              : 100;
      const factor = defaultGrams / 100;
      const key = `starter:${f.id}:${defaultGrams}`;
      if (seen.has(key)) continue;
      seen.add(key);

      results.push({
        key,
        kind: 'starter',
        food_id: f.id,
        display_name: f.name_vi,
        state: (f.state ?? 'cooked') as FoodState,
        grams: defaultGrams,
        kcal: round1(Number(f.kcal_per_100g) * factor),
        protein_g: round1(Number(f.protein_per_100g) * factor),
        carb_g: round1(Number(f.carb_per_100g) * factor),
        fat_g: round1(Number(f.fat_per_100g) * factor),
        source: (f.source ?? 'vn_fct') as FoodSource,
        subtitle: f.serving_label ?? `${defaultGrams}g · Gợi ý nhanh`,
      });
    }
  }

  await writeCachedQuickRepeat(userId, results);
  return results;
}

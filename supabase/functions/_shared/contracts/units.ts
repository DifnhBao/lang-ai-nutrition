// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
import type { PortionPrefs } from './schemas/domain.ts';

/**
 * Chuẩn hóa tiếng Việt phía client/Deno (tương đương public.vn_norm trong Postgres):
 * bỏ dấu, đưa về chữ thường, xử lý chắc chữ đ/Đ, gom khoảng trắng.
 */
export function vnNorm(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Đơn vị khối lượng chuẩn Việt Nam -> gram */
export const VIETNAMESE_WEIGHT_UNITS: Readonly<Record<string, number>> = {
  g: 1,
  gr: 1,
  gam: 1,
  gram: 1,
  mg: 0.001,
  lang: 100,
  can: 1000,
  kg: 1000,
  ki: 1000,
  ky: 1000,
  kilo: 1000,
  kilogram: 1000,
  ml: 1,
  l: 1000,
  lit: 1000,
};

/** Đơn vị khẩu phần ước lượng mặc định -> gram (có thể ghi đè bởi portion_units / portion_prefs) */
export const VIETNAMESE_PORTION_UNITS: Readonly<Record<string, number>> = {
  bat: 180,
  chen: 180,
  'bat com': 180,
  'chen com': 180,
  to: 350,
  dia: 200,
  thia: 10,
  muong: 10,
  'thia ca phe': 5,
  'muong ca phe': 5,
  'thia canh': 15,
  'muong canh': 15,
  'muong whey': 30,
  scoop: 30,
  qua: 60,
  trai: 60,
  hop: 100,
  lon: 330,
  ly: 250,
  coc: 250,
  lat: 30,
  mieng: 50,
  goi: 75,
  cu: 150,
  bo: 300,
};

const SPOKEN_DIGITS: Readonly<Record<string, number>> = {
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  tu: 4,
  nam: 5,
  lam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
  muoi: 10,
};

export interface ResolveUnitOptions {
  /** Bảng portion_units từ DB (đã lọc theo food_id hoặc chung), key có thể có dấu */
  customUnits?: Readonly<Record<string, number>>;
  /** Khẩu phần quen trong profiles.portion_prefs (ví dụ bat_com_g) */
  portionPrefs?: PortionPrefs;
  /** Gợi ý có phải món cơm không để ưu tiên portionPrefs.bat_com_g */
  isRice?: boolean;
}

export function resolveUnitToGrams(
  qty: number,
  unit: string,
  options: ResolveUnitOptions = {},
): number | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return null;
  }

  const norm = vnNorm(unit);
  if (!norm) {
    return null;
  }

  // 1. Ưu tiên đơn vị riêng của món / user trong customUnits
  if (options.customUnits) {
    for (const [key, gramsPerUnit] of Object.entries(options.customUnits)) {
      if (vnNorm(key) === norm && gramsPerUnit > 0) {
        return Math.round(qty * gramsPerUnit * 10) / 10;
      }
    }
  }

  // 2. Ưu tiên khẩu phần quen của người dùng (ví dụ bat_com_g cho bát/chén cơm)
  if (
    options.portionPrefs?.bat_com_g &&
    (norm === 'bat com' ||
      norm === 'chen com' ||
      ((norm === 'bat' || norm === 'chen') && options.isRice))
  ) {
    return Math.round(qty * options.portionPrefs.bat_com_g * 10) / 10;
  }

  // 3. Đơn vị khối lượng chính xác
  const weightG = VIETNAMESE_WEIGHT_UNITS[norm];
  if (weightG !== undefined) {
    return Math.round(qty * weightG * 10) / 10;
  }

  // 4. Đơn vị khẩu phần mặc định
  const portionG = VIETNAMESE_PORTION_UNITS[norm];
  if (portionG !== undefined) {
    return Math.round(qty * portionG * 10) / 10;
  }

  return null;
}

export interface ParsedVietnameseQuantity {
  qty: number;
  unit: string;
  grams: number | null;
}

function parseNumberToken(token: string): number | null {
  const clean = token.replace(',', '.');
  if (/^\d+(?:\.\d+)?$/.test(clean)) {
    return Number(clean);
  }
  const frac = clean.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : null;
  }
  return SPOKEN_DIGITS[token] ?? null;
}

/**
 * Phân tích các cụm số lượng khẩu ngữ tiếng Việt phổ biến:
 * - "lạng rưỡi" -> 1.5 lạng (150g)
 * - "2 lạng rưỡi" -> 2.5 lạng (250g)
 * - "nửa cân", "nửa kí", "nửa lạng" -> 0.5 cân (500g), 0.5 lạng (50g)
 * - "cân hai", "1 cân 2", "kí ba" -> 1.2 cân (1200g), 1.3 kí (1300g)
 * - "cân rưỡi", "1 cân rưỡi" -> 1.5 cân (1500g)
 * - "2 bát", "2 chén", "300g", "0.5kg", "1/3 nồi"
 */
export function parseVietnameseQuantity(
  phrase: string,
  options: ResolveUnitOptions = {},
): ParsedVietnameseQuantity | null {
  const norm = vnNorm(phrase);
  if (!norm) {
    return null;
  }

  // "nua <unit>" (nửa cân, nửa kí, nửa lạng, nửa bát...)
  const halfMatch = norm.match(/^nua\s+([a-z\s]+)$/);
  if (halfMatch) {
    const unit = halfMatch[1].trim();
    return {
      qty: 0.5,
      unit,
      grams: resolveUnitToGrams(0.5, unit, options),
    };
  }

  // "[<qty>] <unit> ruoi" (lạng rưỡi, 2 lạng rưỡi, cân rưỡi, bát rưỡi...)
  const ruoiMatch = norm.match(/^(?:(\d+(?:[.,]\d+)?|[a-z]+)\s+)?([a-z]+)\s+ruoi$/);
  if (ruoiMatch) {
    const baseToken = ruoiMatch[1];
    const unit = ruoiMatch[2];
    const base = baseToken ? parseNumberToken(baseToken) : 1;
    if (base !== null) {
      const qty = base + 0.5;
      return {
        qty,
        unit,
        grams: resolveUnitToGrams(qty, unit, options),
      };
    }
  }

  // "[<qty>] (can|ki|ky|kg|lang) <1-9|hai|ba|...>" (cân hai = 1.2 cân, 1 cân 2 = 1.2 cân, 2 lạng 5 = 2.5 lạng)
  const decimalSpokenMatch = norm.match(
    /^(?:(\d+|[a-z]+)\s+)?(can|ki|ky|kg|lang)\s+(\d|[a-z]+)$/,
  );
  if (decimalSpokenMatch) {
    const baseToken = decimalSpokenMatch[1];
    const unit = decimalSpokenMatch[2];
    const tenthToken = decimalSpokenMatch[3];
    const base = baseToken ? parseNumberToken(baseToken) : 1;
    const tenth = parseNumberToken(tenthToken);
    if (base !== null && tenth !== null && tenth >= 1 && tenth <= 9) {
      const qty = base + tenth / 10;
      return {
        qty,
        unit,
        grams: resolveUnitToGrams(qty, unit, options),
      };
    }
  }

  // "<number|fraction|word> <unit>" hoặc "<number><unit>" (300g, 0.5kg, 2 bát, 1/3 nồi)
  const standardMatch = norm.match(
    /^(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\s*([a-z][a-z\s]*)$/,
  );
  if (standardMatch) {
    const qty = parseNumberToken(standardMatch[1].trim());
    const unit = standardMatch[2].trim();
    if (qty !== null && unit) {
      return {
        qty,
        unit,
        grams: resolveUnitToGrams(qty, unit, options),
      };
    }
  }

  return null;
}

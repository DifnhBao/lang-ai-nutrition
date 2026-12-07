import type { commitMealRpc, PotWithIngredients } from './api';
import {
  calcPotPortionNutrition,
  calcPotRemainingFraction,
  round1,
  type PotPortionNutrition,
} from '../shared/nutrition';

export type PotLists = { active: PotWithIngredients[]; finished: PotWithIngredients[] };
export type PotTab = keyof PotLists;
export type PotSheetKind = 'portion' | 'weight';
export type PotSheet = { kind: PotSheetKind; pot: PotWithIngredients; visible: boolean };

export function requestPotSheet(
  sheet: PotSheet | null,
  next: Omit<PotSheet, 'visible'> | null,
): PotSheet | null {
  if (next) return sheet ?? { ...next, visible: true };
  return sheet?.visible ? { ...sheet, visible: false } : sheet;
}

export function getPotListView(
  lists: PotLists | null,
  tab: PotTab,
  loadError: string | null,
  loading = false,
) {
  const items = lists?.[tab] ?? [];
  const state = items.length > 0 ? 'list'
    : loadError ? 'error'
    : loading || !lists ? 'loading'
    : 'empty';
  return { items, activeCount: lists?.active.length, state };
}

export function applyPotUpdate(lists: PotLists, updated: PotWithIngredients): PotLists {
  const target = updated.status === 'finished' ? 'finished' : 'active';
  const other = target === 'active' ? 'finished' : 'active';
  const current = lists[target];
  const next = current.some((pot) => pot.id === updated.id)
    ? current.map((pot) => pot.id === updated.id ? updated : pot)
    : [updated, ...current];
  return { ...lists, [target]: next, [other]: lists[other].filter((pot) => pot.id !== updated.id) };
}

function positiveNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function getPotSummary(pot: PotWithIngredients) {
  const isFinished = pot.status === 'finished';
  const remainingFraction = isFinished ? 0 : calcPotRemainingFraction(pot.consumed_fraction);
  const plannedServings = positiveNumber(pot.planned_servings);
  const totalKcal = Number.isFinite(pot.total_kcal) && pot.total_kcal >= 0 ? pot.total_kcal : null;
  const kcalPerServing = plannedServings && totalKcal !== null ? totalKcal / plannedServings : null;
  return {
    isFinished,
    remainingFraction,
    remainingPct: Math.round(remainingFraction * 100),
    plannedServings,
    servingsRemaining: plannedServings === null ? null : plannedServings * remainingFraction,
    totalKcal,
    kcalPerServing: kcalPerServing !== null && Number.isFinite(kcalPerServing) ? kcalPerServing : null,
    cookedGrams: positiveNumber(pot.total_cooked_grams),
    rawGrams: positiveNumber(pot.total_raw_grams),
  };
}

export function parseCookedPotWeight(text: string): number | null | undefined {
  const normalized = text.trim().replace(',', '.');
  if (normalized === '') return null;
  return positiveNumber(Number(normalized)) ?? undefined;
}

export type PotPortionMode = 'fraction' | 'grams';

const QUICK_FRACTIONS = [
  { key: '1/2', label: '1/2 nồi', value: 0.5 },
  { key: '1/3', label: '1/3 nồi', value: 1 / 3 },
  { key: '1/4', label: '1/4 nồi', value: 0.25 },
  { key: '1/5', label: '1/5 nồi', value: 0.2 },
];

export function getPotPortionDefaults(cookedGrams: number | null, servings: number | null) {
  const mode: PotPortionMode = cookedGrams === null ? 'fraction' : 'grams';
  const fraction = servings === null ? 1 / 3 : 1 / servings;
  const label = servings === null ? '1/3 nồi' : `1 suất (1/${round1(servings)})`;
  const suggestedGrams = cookedGrams === null ? 250
    : servings === null ? Math.min(250, cookedGrams * 0.33)
    : cookedGrams / servings;
  return { mode, fraction, label, grams: Math.max(50, Math.round(suggestedGrams)) };
}

export function getPotFractionChoices(servings: number | null, remainingFraction: number) {
  const oneServing = servings === null ? [] : [{
    key: '1-serving',
    label: `1 suất (1/${round1(servings)})`,
    value: 1 / servings,
  }];
  const choices = [
    ...oneServing,
    ...QUICK_FRACTIONS.filter((item) => servings === null || Math.abs(1 / servings - item.value) >= 0.002),
  ];
  if (remainingFraction > 0.05 && remainingFraction < 0.98) {
    choices.push({
      key: 'remaining',
      label: `Còn lại (${Math.round(remainingFraction * 100)}%)`,
      value: remainingFraction,
    });
  }
  return choices;
}

export interface PotPortionSelection {
  pot: PotWithIngredients;
  portionFraction: number;
  cookedGrams: number | null;
  nutrition: PotPortionNutrition;
  label: string;
}

export function getPotPortionPreview(
  pot: PotWithIngredients,
  mode: PotPortionMode,
  parsedGrams: number,
  selectedFraction: number,
): PotPortionNutrition | null {
  const totals = {
    kcal: pot.total_kcal,
    protein_g: pot.total_protein_g,
    carb_g: pot.total_carb_g,
    fat_g: pot.total_fat_g,
  };
  try {
    if (mode === 'grams') {
      return calcPotPortionNutrition(totals, {
        cooked_grams: parsedGrams,
        total_cooked_grams: pot.total_cooked_grams,
      });
    }
    return calcPotPortionNutrition(totals, { fraction: selectedFraction });
  } catch {
    return null;
  }
}

export function getPotPortionSelection(
  pot: PotWithIngredients,
  mode: PotPortionMode,
  parsedGrams: number,
  selectedLabel: string,
  preview: PotPortionNutrition,
): PotPortionSelection {
  const cookedGrams = mode === 'grams'
    ? parsedGrams
    : pot.total_cooked_grams && pot.total_cooked_grams > 0
      ? round1(pot.total_cooked_grams * preview.fraction)
      : null;
  return {
    pot,
    portionFraction: preview.fraction,
    cookedGrams,
    nutrition: preview,
    label: mode === 'grams' && cookedGrams
      ? `${Math.round(cookedGrams)}g (${Math.round(preview.fraction * 100)}%)`
      : selectedLabel,
  };
}

export function buildPotMealInput(selection: PotPortionSelection): Parameters<typeof commitMealRpc>[0] {
  return {
    inputKind: 'pot',
    transcript: `${selection.pot.name} (${selection.label})`,
    wasEdited: false,
    items: [{
      food_id: null,
      pot_id: selection.pot.id,
      display_name: selection.pot.name,
      raw_name: selection.pot.name,
      state: 'cooked',
      grams: selection.cookedGrams,
      portion_fraction: selection.portionFraction,
      kcal: selection.nutrition.kcal,
      protein_g: selection.nutrition.protein_g,
      carb_g: selection.nutrition.carb_g,
      fat_g: selection.nutrition.fat_g,
      source: 'user',
      confidence: 1,
      flags: [],
    }],
  };
}

import { resolveFoodIllustration, type FoodIllustrationQuery } from '../assets/illustrationResolver';
import type { PantryItemWithFood } from './api';
import { formatPantryDate, getPantryStoreLabel } from './pantryDraft';
import { formatViDecimal, formatViNumber } from '../theme/formatters';

export function pantryIngredientAsset(food: Pick<FoodIllustrationQuery, 'name' | 'state' | 'source'>) {
  const name = food.name?.split(/\s+dùng cho\s+/iu, 1)[0];
  const { assetId } = resolveFoodIllustration({ ...food, name, kind: 'ingredient', category: 'produce' });
  if (assetId.startsWith('pot_') || (assetId === 'ing_tomato' && food.state === 'cooked')) {
    return 'fallback_veg_basket';
  }
  return assetId;
}

export function pantryRowDetails(item: PantryItemWithFood, now?: Date) {
  const date = formatPantryDate(item.purchased_at, now);
  const store = item.store ? getPantryStoreLabel(item.store) : null;
  const grams = item.purchased_grams;

  return {
    name: item.food?.name_vi ?? item.raw_label ?? 'Nguyên liệu',
    purchaseWeight: grams != null && grams > 0 ? `Đã mua ${Number.isInteger(grams) ? formatViNumber(grams) : formatViDecimal(grams)} g` : null,
    purchaseSource: [store, date].filter(Boolean).join(' · '),
  };
}

export function pantryListState({
  loading, dataReady, loadError, count,
}: { loading: boolean; dataReady: boolean; loadError: string | null; count: number }) {
  if (loading) return 'loading';
  if (loadError) return 'error';
  if (!dataReady) return 'loading';
  return count > 0 ? 'list' : 'empty';
}

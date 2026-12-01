import React from 'react';
import { FoodIllustration, type FoodIllustrationProps } from './FoodIllustration';

export type IngredientIllustrationProps = Omit<FoodIllustrationProps, 'kind' | 'isPot'>;

/**
 * Wrapper ngữ nghĩa cho hàng nguyên liệu (ConfirmationCard, Pot ingredients, Pantry).
 * Lưu ý: Hình minh họa KHÔNG thay thế badge [Sống / Chín].
 */
export function IngredientIllustration({
  size = 44,
  ...rest
}: IngredientIllustrationProps) {
  return <FoodIllustration {...rest} kind="ingredient" size={size} />;
}

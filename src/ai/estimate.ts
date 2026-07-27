// =============================================================================
// ai/estimate — Adapts an AiEstimate to the app's FoodItem shape
// =============================================================================
// The model estimates nutrition for the portion in the photo; FoodItem stores
// per-100g. Converting here means ConfirmFoodScreen's portion stepper, macro
// card, and micros grid all work on AI results with no special-casing.
//
// The synthetic food has an empty id: it is not in any catalog and must never
// be looked up or written to the diary's foodId column.

import { ZERO_NUTRITION, type Nutrition } from '../data/nutrients';
import type { FoodItem } from '../data/foods';
import type { AiEstimate } from './types';

export const AI_FOOD_CATEGORY = 'AI estimate';

const NUTRIENT_KEYS = Object.keys(ZERO_NUTRITION) as (keyof Nutrition)[];

export function estimateToFood(estimate: AiEstimate): FoodItem {
  const grams = Number.isFinite(estimate.grams) && estimate.grams > 0 ? estimate.grams : 100;
  const factor = 100 / grams;

  const per100g = { ...ZERO_NUTRITION };
  for (const key of NUTRIENT_KEYS) {
    per100g[key] = estimate.nutrition[key] * factor;
  }

  return {
    id: '',
    name: estimate.foodName,
    category: AI_FOOD_CATEGORY,
    aliases: [],
    servingGrams: grams,
    servingLabel: `AI estimate (${Math.round(grams)} g)`,
    per100g,
  };
}

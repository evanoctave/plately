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
import type { AiComponent, AiEstimate } from './types';

export const AI_FOOD_CATEGORY = 'AI estimate';

const NUTRIENT_KEYS = Object.keys(ZERO_NUTRITION) as (keyof Nutrition)[];

const GRAM_UNITS = new Set(['g', 'gram', 'grams', 'gramme', 'grammes']);

export interface ComponentScale {
  unit: string;
  gramsPerUnit: number;
  /** Stepper increment, in grams — kept in grams so callers never round twice. */
  stepGrams: number;
}

/**
 * Turns a component's amount/unit pair into a conversion factor. There is no
 * unit table: the model already told us what one cup of *this* food weighs, so
 * its own numbers define the scale. Anything unusable degrades to grams.
 */
export function componentScale(component: AiComponent): ComponentScale {
  const { amount, grams } = component;
  const unit = component.unit.trim();
  const usable =
    amount > 0 && grams > 0 && Number.isFinite(amount) && Number.isFinite(grams)
    && !GRAM_UNITS.has(unit.toLowerCase());

  if (!usable) return { unit: 'g', gramsPerUnit: 1, stepGrams: 10 };

  const gramsPerUnit = grams / amount;
  const perStep = amount >= 8 ? 1 : amount >= 2 ? 0.5 : 0.25;
  return { unit, gramsPerUnit, stepGrams: Math.max(1, gramsPerUnit * perStep) };
}

/**
 * Sums components after re-portioning each to `grams[i]`. Nutrition scales
 * linearly within a single food, which is what makes editing one portion
 * without re-querying the model defensible.
 */
export function totalNutrition(components: AiComponent[], grams: number[]): Nutrition {
  const total = { ...ZERO_NUTRITION };

  components.forEach((component, i) => {
    const target = grams[i] ?? component.grams;
    const factor = component.grams > 0 ? target / component.grams : 0;
    for (const key of NUTRIENT_KEYS) {
      total[key] += component.nutrition[key] * factor;
    }
  });
  return total;
}

/** Rebases portion nutrition onto the per-100g scale every FoodItem stores. */
export function perHundredGrams(nutrition: Nutrition, portionGrams: number): Nutrition {
  const grams = Number.isFinite(portionGrams) && portionGrams > 0 ? portionGrams : 100;
  const factor = 100 / grams;

  const per100g = { ...ZERO_NUTRITION };
  for (const key of NUTRIENT_KEYS) {
    per100g[key] = nutrition[key] * factor;
  }
  return per100g;
}

export function estimateToFood(estimate: AiEstimate): FoodItem {
  const grams = Number.isFinite(estimate.grams) && estimate.grams > 0 ? estimate.grams : 100;
  const per100g = perHundredGrams(estimate.nutrition, grams);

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

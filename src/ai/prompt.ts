// =============================================================================
// ai/prompt — System prompt and response parser for BYOK analysis
// =============================================================================
// Model output is not a contract we control, so `parseEstimate` is forgiving by
// design: markdown fences, prose wrappers, numeric strings, and missing
// nutrients all degrade to a usable estimate. It fails only when the two
// load-bearing fields — food_name and calories — are absent.

import { ZERO_NUTRITION, type Nutrition } from '../data/nutrients';
import { AiError } from './types';

const NUTRIENT_KEYS = Object.keys(ZERO_NUTRITION) as (keyof Nutrition)[];

export const SYSTEM_PROMPT = `You are a nutrition estimator. The user sends one photo of food.

Identify the food and estimate the nutrition of the portion VISIBLE IN THE PHOTO
(not a generic serving). Reply with ONLY a JSON object, no prose, no markdown.

Schema — every key required, numbers only, no units, no ranges:
{
  "food_name": string,
  "grams": number,
  "confidence": number,
  "nutrition": {
    "calories": number,
    "protein": number,
    "carbs": number,
    "fat": number,
    "fiber": number,
    "sugar": number,
    "sodium": number,
    "potassium": number,
    "calcium": number,
    "iron": number,
    "magnesium": number,
    "vitaminA": number,
    "vitaminC": number,
    "vitaminD": number,
    "water": number
  }
}

Units: calories kcal; protein/carbs/fat/fiber/sugar/water grams;
sodium/potassium/calcium/iron/magnesium/vitaminC milligrams;
vitaminA micrograms RAE; vitaminD micrograms.
confidence is 0-1. If the photo shows several foods, describe the plate as one
combined item and total the nutrition. Estimate every field — use your best
guess rather than 0 or null.`;

export const STRICT_REMINDER =
  'Your previous reply could not be parsed. Reply with ONLY the raw JSON object. No markdown fences, no explanation.';

/** Coerces numbers and numeric strings; anything else (or negative) becomes 0. */
function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return 0;
  return n;
}

/** Extracts the outermost JSON object from arbitrary model output. */
function extractJson(raw: string): Record<string, unknown> {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new AiError('bad_response', 'No JSON object in model response');
  }
  try {
    return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    throw new AiError('bad_response', 'Model response was not valid JSON');
  }
}

export interface ParsedEstimate {
  foodName: string;
  grams: number;
  confidence: number;
  nutrition: Nutrition;
}

export function parseEstimate(raw: string): ParsedEstimate {
  const obj = extractJson(raw);

  const foodName = typeof obj.food_name === 'string' ? obj.food_name.trim() : '';
  if (!foodName) throw new AiError('bad_response', 'Model response had no food_name');

  // Nested `nutrition` is the documented shape; flat keys are a common drift.
  const nested = (obj.nutrition ?? {}) as Record<string, unknown>;
  const source: Record<string, unknown> = { ...obj, ...nested };
  const alias: Record<string, string> = { protein: 'protein_g', carbs: 'carbs_g', fat: 'fat_g' };

  const nutrition = { ...ZERO_NUTRITION };
  for (const key of NUTRIENT_KEYS) {
    const aliased = alias[key];
    nutrition[key] = num(source[key] ?? (aliased ? source[aliased] : undefined));
  }
  if (nutrition.calories <= 0) {
    throw new AiError('bad_response', 'Model response had no calories');
  }

  const grams = num(obj.grams) || 100;
  // An explicit 0 means the model distrusts its own answer — don't inflate it to the default.
  const stated = obj.confidence ?? null;
  const confidence = stated === null ? 0.5 : Math.min(1, num(stated));

  return { foodName, grams, confidence, nutrition };
}

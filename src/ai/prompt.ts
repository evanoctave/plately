// =============================================================================
// ai/prompt — System prompt and response parser for BYOK analysis
// =============================================================================
// Model output is not a contract we control, so `parseEstimate` is forgiving by
// design: markdown fences, prose wrappers, numeric strings, and missing
// nutrients all degrade to a usable estimate. It fails only when the two
// load-bearing fields — food_name and calories — are absent.

import { ZERO_NUTRITION, type Nutrition } from '../data/nutrients';
import { totalNutrition } from './estimate';
import { AiError, type AiComponent, type AiEstimate } from './types';

const NUTRIENT_KEYS = Object.keys(ZERO_NUTRITION) as (keyof Nutrition)[];

export const SYSTEM_PROMPT = `You are a nutrition estimator. The user sends one photo of food.

Identify the food and estimate the nutrition of the portion VISIBLE IN THE PHOTO
(not a generic serving). Reply with ONLY a JSON object, no prose, no markdown.

Schema — every key required, numbers only, no units, no ranges:
{
  "food_name": string,
  "grams": number,
  "confidence": number,
  "nutrition": { ...all 15 nutrients below... },
  "components": [
    {
      "name": string,
      "grams": number,
      "unit": string,
      "amount": number,
      "nutrition": { ...all 15 nutrients below... }
    }
  ]
}

The 15 nutrients, in every "nutrition" object:
{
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

Units: calories kcal; protein/carbs/fat/fiber/sugar/water grams;
sodium/potassium/calcium/iron/magnesium/vitaminC milligrams;
vitaminA micrograms RAE; vitaminD micrograms.
confidence is 0-1. Estimate every field — use your best guess rather than 0 or null.

"components" lists each distinct food you can identify, one entry per food, with
its own weight and its own nutrition for that weight. "unit" is the unit a cook
would naturally use for that food — cup, tbsp, oz, slice, piece, fillet — and
"amount" is how many of that unit you see, so that amount x unit weighs grams.
Use "g" as the unit only when no natural unit fits.
"food_name" names the whole plate and "nutrition"/"grams" are the totals across
every component. A single-food photo still gets one component.`;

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

const ALIASES: Record<string, string> = { protein: 'protein_g', carbs: 'carbs_g', fat: 'fat_g' };

/** Reads nutrients from a nested `nutrition` object, tolerating flat drift. */
function readNutrition(obj: Record<string, unknown>): Nutrition {
  const nested = (obj.nutrition ?? {}) as Record<string, unknown>;
  const source: Record<string, unknown> = { ...obj, ...nested };

  const nutrition = { ...ZERO_NUTRITION };
  for (const key of NUTRIENT_KEYS) {
    const aliased = ALIASES[key];
    nutrition[key] = num(source[key] ?? (aliased ? source[aliased] : undefined));
  }
  return nutrition;
}

/** Skips anything the user could not sensibly re-portion: no name, no weight, no calories. */
function readComponents(value: unknown): AiComponent[] {
  if (!Array.isArray(value)) return [];

  const out: AiComponent[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const obj = entry as Record<string, unknown>;

    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const grams = num(obj.grams);
    if (!name || grams <= 0) continue;

    const nutrition = readNutrition(obj);
    if (nutrition.calories <= 0) continue;

    // A unit without an amount cannot be converted, so both degrade together.
    const amount = num(obj.amount);
    const unit = typeof obj.unit === 'string' ? obj.unit.trim() : '';
    const usable = unit.length > 0 && amount > 0;

    out.push({ name, grams, unit: usable ? unit : 'g', amount: usable ? amount : grams, nutrition });
  }
  return out;
}

export type ParsedEstimate = Omit<AiEstimate, 'provider' | 'model'>;

export function parseEstimate(raw: string): ParsedEstimate {
  const obj = extractJson(raw);

  const foodName = typeof obj.food_name === 'string' ? obj.food_name.trim() : '';
  if (!foodName) throw new AiError('bad_response', 'Model response had no food_name');

  // Components win over the model's own totals: the breakdown is what the user
  // edits, so the headline figures have to be the sum of exactly those parts.
  const components = readComponents(obj.components);
  const summed = totalNutrition(components, components.map((c) => c.grams));
  const useComponents = components.length > 0 && summed.calories > 0;

  const nutrition = useComponents ? summed : readNutrition(obj);
  if (nutrition.calories <= 0) {
    throw new AiError('bad_response', 'Model response had no calories');
  }

  const grams = useComponents
    ? components.reduce((sum, c) => sum + c.grams, 0)
    : num(obj.grams) || 100;

  // An explicit 0 means the model distrusts its own answer — don't inflate it to the default.
  const stated = obj.confidence ?? null;
  const confidence = stated === null ? 0.5 : Math.min(1, num(stated));

  return { foodName, grams, confidence, nutrition, components: useComponents ? components : [] };
}

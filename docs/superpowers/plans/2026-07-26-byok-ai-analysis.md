# BYOK AI Meal Analysis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user save their own OpenAI / Gemini / Anthropic API key so meal photos are analyzed by their paid model — returning food name, portion grams, and a full nutrition estimate — with the existing on-device TFLite classifier as the fallback on every failure.

**Architecture:** A new `src/ai/` module isolates everything AI-related, mirroring how `src/ml/` isolates on-device inference. Three provider adapters share one interface so `analyze.ts` treats them interchangeably; only those adapter files know any provider's wire format. The API key lives in the iOS Keychain via `expo-secure-store` and is read just-in-time for each request — it never enters Zustand, AsyncStorage, SQLite, or the Supabase sync set. The AI result is converted into a synthetic `FoodItem` (per-100 g derived from the estimated portion), which lets `ConfirmFoodScreen` reuse its entire existing body unchanged.

**Tech Stack:** TypeScript, React Native 0.76 / Expo 52, Zustand (persist middleware), `expo-secure-store`, `expo-image-manipulator`, Jest 29 with `babel-preset-expo`.

**Spec:** `docs/superpowers/specs/2026-07-26-byok-ai-analysis-design.md`

---

## File Structure

**Create:**

| File | Responsibility |
|---|---|
| `src/ai/types.ts` | `AiProvider`, `AiEstimate`, `AiErrorCode`, `AiError`, `ProviderRequest`, provider labels + default models |
| `src/ai/prompt.ts` | System prompt, JSON contract, `parseEstimate()` validator |
| `src/ai/keyStore.ts` | `saveKey` / `getKey` / `clearKey` / `clearAllKeys` / `maskKey` over `expo-secure-store` |
| `src/ai/estimate.ts` | `estimateToFood()` — converts an `AiEstimate` into a synthetic `FoodItem` |
| `src/ai/providers/openai.ts` | OpenAI adapter: `analyze` + `testKey` |
| `src/ai/providers/gemini.ts` | Gemini adapter: `analyze` + `testKey` |
| `src/ai/providers/anthropic.ts` | Anthropic adapter: `analyze` + `testKey` |
| `src/ai/providers/errors.ts` | Shared HTTP status → `AiErrorCode` mapping |
| `src/ai/analyze.ts` | Facade: config check, image encode, dispatch, timeout, one retry |
| `src/state/useAiProvider.ts` | Zustand: selected provider, model, `keyVerifiedAt` |
| `src/screens/AiProviderScreen.tsx` | Settings UI for provider + key |
| `src/ai/__tests__/*.test.ts` | Unit tests for every pure module above |

**Modify:**

| File | Change |
|---|---|
| `src/navigation/types.ts:56-61` | `ConfirmFood` param becomes a union; add `AiProvider` route |
| `src/navigation/RootNavigator.tsx:270` | Register `AiProvider` screen |
| `src/screens/AnalyzeScreen.tsx` | Try AI first when configured, fall back to `classifyImage` |
| `src/screens/ConfirmFoodScreen.tsx:26-74` | Resolve food from either branch; editable name; attribution; save-as-custom |
| `src/screens/SettingsScreen.tsx:356` | Add "AI analysis" link row |
| `src/auth/actions.ts` | Call `clearAllKeys()` on sign-out |
| `docs/PRIVACY_POLICY.md` + `src/screens/PrivacyPolicyScreen.tsx` | Disclose that photos leave the device when BYOK is on |
| `docs/MODEL.md` | Note the BYOK path alongside on-device |

---

## Task 1: Core types

**Files:**
- Create: `src/ai/types.ts`

No test — this file declares types and constants only, with no behavior to assert. Every later task depends on these names, so they must be exact.

- [ ] **Step 1: Create the types file**

```ts
// =============================================================================
// ai/types — Shared contracts for bring-your-own-key analysis
// =============================================================================
// The user supplies an API key for a provider they already pay for; the app
// sends the meal photo straight from the device to that provider. Nothing here
// knows any provider's wire format — see ai/providers/* for that.

import type { Nutrition } from '../data/nutrients';

export type AiProvider = 'openai' | 'gemini' | 'anthropic';

export const AI_PROVIDERS: AiProvider[] = ['openai', 'gemini', 'anthropic'];

export const PROVIDER_LABELS: Record<AiProvider, string> = {
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic',
};

// Cheapest vision-capable model in each family. User-overridable in settings.
export const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-haiku-4-5-20251001',
};

/** A single analyzed meal. `nutrition` is for the whole estimated portion, NOT per 100 g. */
export interface AiEstimate {
  foodName: string;
  grams: number;
  nutrition: Nutrition;
  /** Model's own 0–1 confidence. */
  confidence: number;
  provider: AiProvider;
  model: string;
}

export type AiErrorCode =
  | 'no_key'
  | 'invalid_key'
  | 'quota'
  | 'no_vision'
  | 'bad_response'
  | 'network';

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AiError';
    this.code = code;
  }
}

/** Everything an adapter needs. `strict` is set on the retry after a bad response. */
export interface ProviderRequest {
  base64: string;
  key: string;
  model: string;
  signal: AbortSignal;
  strict: boolean;
}

export interface ProviderAdapter {
  analyze(req: ProviderRequest): Promise<AiEstimate>;
  /** Resolves if the key works. Throws `AiError` otherwise. */
  testKey(key: string, model: string): Promise<void>;
}
```

- [ ] **Step 2: Verify it typechecks**

Run: `npm run typecheck`
Expected: no output, exit 0

- [ ] **Step 3: Commit**

```bash
git add src/ai/types.ts
git commit -m "feat(ai): add shared types for bring-your-own-key analysis"
```

---

## Task 2: Response parser

The model returns text we do not control, so the parser is deliberately forgiving: it strips markdown fences, coerces numeric strings, clamps negatives, and fills missing nutrients with 0. It fails only when `food_name` or `calories` is absent.

**Files:**
- Create: `src/ai/prompt.ts`
- Test: `src/ai/__tests__/prompt.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { parseEstimate, SYSTEM_PROMPT } from '../prompt';
import { AiError } from '../types';

const FULL = JSON.stringify({
  food_name: 'Grilled chicken salad',
  grams: 340,
  confidence: 0.82,
  nutrition: {
    calories: 450, protein: 35, carbs: 12, fat: 20, fiber: 4, sugar: 6,
    sodium: 780, potassium: 620, calcium: 90, iron: 2.1, magnesium: 55,
    vitaminA: 210, vitaminC: 18, vitaminD: 0.3, water: 210,
  },
});

describe('SYSTEM_PROMPT', () => {
  it('names every nutrient key the app stores', () => {
    for (const key of ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar',
      'sodium', 'potassium', 'calcium', 'iron', 'magnesium',
      'vitaminA', 'vitaminC', 'vitaminD', 'water']) {
      expect(SYSTEM_PROMPT).toContain(key);
    }
  });
});

describe('parseEstimate', () => {
  it('parses a well-formed response', () => {
    const e = parseEstimate(FULL);
    expect(e.foodName).toBe('Grilled chicken salad');
    expect(e.grams).toBe(340);
    expect(e.confidence).toBeCloseTo(0.82);
    expect(e.nutrition.calories).toBe(450);
    expect(e.nutrition.vitaminD).toBeCloseTo(0.3);
  });

  it('strips markdown fences', () => {
    expect(parseEstimate('```json\n' + FULL + '\n```').foodName).toBe('Grilled chicken salad');
  });

  it('ignores prose around the JSON object', () => {
    expect(parseEstimate(`Sure, here you go:\n${FULL}\nHope that helps!`).grams).toBe(340);
  });

  it('coerces numeric strings', () => {
    const raw = JSON.stringify({ food_name: 'Rice', grams: '150', nutrition: { calories: '200', protein: '4' } });
    const e = parseEstimate(raw);
    expect(e.grams).toBe(150);
    expect(e.nutrition.calories).toBe(200);
    expect(e.nutrition.protein).toBe(4);
  });

  it('fills missing nutrients with zero', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, nutrition: { calories: 200 } }));
    expect(e.nutrition.magnesium).toBe(0);
    expect(e.nutrition.water).toBe(0);
  });

  it('clamps negative values to zero', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, nutrition: { calories: 200, fat: -5 } }));
    expect(e.nutrition.fat).toBe(0);
  });

  it('defaults grams to 100 when missing or unusable', () => {
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', nutrition: { calories: 200 } })).grams).toBe(100);
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 0, nutrition: { calories: 200 } })).grams).toBe(100);
  });

  it('defaults and clamps confidence', () => {
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', nutrition: { calories: 200 } })).confidence).toBe(0.5);
    expect(parseEstimate(JSON.stringify({ food_name: 'Rice', confidence: 9, nutrition: { calories: 200 } })).confidence).toBe(1);
  });

  it('accepts flat macro keys as an alias for nested nutrition', () => {
    const e = parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 150, calories: 200, protein_g: 4, carbs_g: 44, fat_g: 1 }));
    expect(e.nutrition.calories).toBe(200);
    expect(e.nutrition.protein).toBe(4);
    expect(e.nutrition.carbs).toBe(44);
    expect(e.nutrition.fat).toBe(1);
  });

  it('throws bad_response when there is no JSON at all', () => {
    expect(() => parseEstimate('I cannot help with that.')).toThrow(AiError);
    try { parseEstimate('I cannot help with that.'); } catch (e) { expect((e as AiError).code).toBe('bad_response'); }
  });

  it('throws bad_response when food_name is missing', () => {
    expect(() => parseEstimate(JSON.stringify({ grams: 100, nutrition: { calories: 200 } }))).toThrow(AiError);
  });

  it('throws bad_response when calories is missing', () => {
    expect(() => parseEstimate(JSON.stringify({ food_name: 'Rice', grams: 100, nutrition: {} }))).toThrow(AiError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/prompt.test.ts`
Expected: FAIL — "Cannot find module '../prompt'"

- [ ] **Step 3: Write the implementation**

```ts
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
  const confidence = Math.min(1, num(obj.confidence) || 0.5);

  return { foodName, grams, confidence, nutrition };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/prompt.test.ts`
Expected: PASS, 13 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/prompt.ts src/ai/__tests__/prompt.test.ts
git commit -m "feat(ai): add system prompt and forgiving response parser"
```

---

## Task 3: Key storage

Keys are ~100–200 bytes, well under SecureStore's 2048-byte cap, so this uses plain `expo-secure-store` — no need for the AES-into-AsyncStorage workaround `LargeSecureStore` uses for Supabase sessions.

**Files:**
- Create: `src/ai/keyStore.ts`
- Test: `src/ai/__tests__/keyStore.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
const mockSecureStore = new Map<string, string>();
const mockAsyncStore = new Map<string, string>();
const setItemAsync = jest.fn(async (k: string, v: string) => void mockSecureStore.set(k, v));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async (k: string) => mockSecureStore.get(k) ?? null),
  setItemAsync: (...args: [string, string]) => setItemAsync(...args),
  deleteItemAsync: jest.fn(async (k: string) => void mockSecureStore.delete(k)),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockAsyncStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => void mockAsyncStore.set(k, v)),
  removeItem: jest.fn(async (k: string) => void mockAsyncStore.delete(k)),
}));

import { saveKey, getKey, clearKey, clearAllKeys, maskKey } from '../keyStore';

describe('keyStore', () => {
  beforeEach(() => {
    mockSecureStore.clear();
    mockAsyncStore.clear();
    setItemAsync.mockClear();
  });

  it('round-trips a key per provider', async () => {
    await saveKey('openai', 'sk-test-openai');
    await saveKey('anthropic', 'sk-ant-test');
    await expect(getKey('openai')).resolves.toBe('sk-test-openai');
    await expect(getKey('anthropic')).resolves.toBe('sk-ant-test');
  });

  it('returns null when no key is saved', async () => {
    await expect(getKey('gemini')).resolves.toBeNull();
  });

  it('never writes a key to AsyncStorage', async () => {
    await saveKey('openai', 'sk-super-secret');
    expect([...mockAsyncStore.values()].join('|')).not.toContain('sk-super-secret');
    expect(mockAsyncStore.size).toBe(0);
  });

  it('stores with device-only keychain accessibility', async () => {
    await saveKey('openai', 'sk-test');
    expect(setItemAsync).toHaveBeenCalledWith(
      expect.any(String),
      'sk-test',
      { keychainAccessible: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY' },
    );
  });

  it('trims surrounding whitespace on save', async () => {
    await saveKey('openai', '  sk-test  \n');
    await expect(getKey('openai')).resolves.toBe('sk-test');
  });

  it('clearKey removes only that provider', async () => {
    await saveKey('openai', 'a');
    await saveKey('gemini', 'b');
    await clearKey('openai');
    await expect(getKey('openai')).resolves.toBeNull();
    await expect(getKey('gemini')).resolves.toBe('b');
  });

  it('clearAllKeys removes every provider', async () => {
    await saveKey('openai', 'a');
    await saveKey('gemini', 'b');
    await saveKey('anthropic', 'c');
    await clearAllKeys();
    expect(mockSecureStore.size).toBe(0);
  });

  it('maskKey shows only the last four characters', () => {
    expect(maskKey('sk-proj-abcdef1234')).toBe('••••1234');
    expect(maskKey('abc')).toBe('••••');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/keyStore.test.ts`
Expected: FAIL — "Cannot find module '../keyStore'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/keyStore — Keychain storage for user-supplied provider API keys
// =============================================================================
// Keys are short (~100-200 bytes), so plain SecureStore works — no need for the
// AES-into-AsyncStorage workaround auth/secureStorage uses for large sessions.
//
// WHEN_UNLOCKED_THIS_DEVICE_ONLY keeps the key out of iCloud Keychain and out
// of a backup restored onto a different device. Keys are read just-in-time for
// a request and never held in app state.

import * as SecureStore from 'expo-secure-store';

import type { AiProvider } from './types';

const PREFIX = 'evoeat.ai.key.';

function slot(provider: AiProvider): string {
  return `${PREFIX}${provider}`;
}

export async function saveKey(provider: AiProvider, key: string): Promise<void> {
  await SecureStore.setItemAsync(slot(provider), key.trim(), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getKey(provider: AiProvider): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(slot(provider));
  } catch {
    return null;
  }
}

export async function clearKey(provider: AiProvider): Promise<void> {
  await SecureStore.deleteItemAsync(slot(provider));
}

export async function clearAllKeys(): Promise<void> {
  await Promise.all(
    (['openai', 'gemini', 'anthropic'] as AiProvider[]).map((p) => clearKey(p)),
  );
}

/** Display form. There is deliberately no way to reveal the full key. */
export function maskKey(key: string): string {
  return `••••${key.length >= 4 ? key.slice(-4) : ''}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/keyStore.test.ts`
Expected: PASS, 8 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/keyStore.ts src/ai/__tests__/keyStore.test.ts
git commit -m "feat(ai): store provider API keys in the device keychain"
```

---

## Task 4: Estimate-to-food conversion

This is the hinge that keeps `ConfirmFoodScreen` almost unchanged. The AI returns nutrition for the whole portion; the app's `FoodItem` model stores per-100 g. Converting once here means `nutritionForGrams` and the entire existing portion UI work on AI results with no special-casing.

**Files:**
- Create: `src/ai/estimate.ts`
- Test: `src/ai/__tests__/estimate.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { estimateToFood, AI_FOOD_CATEGORY } from '../estimate';
import { ZERO_NUTRITION } from '../../data/nutrients';
import { nutritionForGrams } from '../../utils/nutrition';
import type { AiEstimate } from '../types';

function makeEstimate(over: Partial<AiEstimate> = {}): AiEstimate {
  return {
    foodName: 'Grilled chicken salad',
    grams: 200,
    confidence: 0.8,
    provider: 'openai',
    model: 'gpt-4o-mini',
    nutrition: { ...ZERO_NUTRITION, calories: 400, protein: 30, sodium: 600 },
    ...over,
  };
}

describe('estimateToFood', () => {
  it('derives per-100g values from the estimated portion', () => {
    const food = estimateToFood(makeEstimate());
    expect(food.per100g.calories).toBe(200);
    expect(food.per100g.protein).toBe(15);
    expect(food.per100g.sodium).toBe(300);
  });

  it('round-trips back to the original portion nutrition', () => {
    const e = makeEstimate();
    const n = nutritionForGrams(estimateToFood(e), e.grams);
    expect(n.calories).toBeCloseTo(400, 1);
    expect(n.protein).toBeCloseTo(30, 1);
  });

  it('uses the estimated grams as the serving size', () => {
    const food = estimateToFood(makeEstimate({ grams: 340 }));
    expect(food.servingGrams).toBe(340);
    expect(food.servingLabel).toBe('AI estimate (340 g)');
  });

  it('carries the food name and marks the category', () => {
    const food = estimateToFood(makeEstimate());
    expect(food.name).toBe('Grilled chicken salad');
    expect(food.category).toBe(AI_FOOD_CATEGORY);
  });

  it('has an empty id so callers cannot mistake it for a catalog food', () => {
    expect(estimateToFood(makeEstimate()).id).toBe('');
  });

  it('falls back to 100 g rather than dividing by zero', () => {
    const food = estimateToFood(makeEstimate({ grams: 0 }));
    expect(food.servingGrams).toBe(100);
    expect(Number.isFinite(food.per100g.calories)).toBe(true);
    expect(food.per100g.calories).toBe(400);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/estimate.test.ts`
Expected: FAIL — "Cannot find module '../estimate'"

- [ ] **Step 3: Write the implementation**

```ts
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
  const grams = estimate.grams > 0 ? estimate.grams : 100;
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/estimate.test.ts`
Expected: PASS, 6 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/estimate.ts src/ai/__tests__/estimate.test.ts
git commit -m "feat(ai): convert AI portion estimates into per-100g FoodItems"
```

---

## Task 5: Shared HTTP error mapping

All three providers signal the same failure classes with different status codes and body text. Mapping them once keeps each adapter thin and makes the error taxonomy testable in isolation.

**Files:**
- Create: `src/ai/providers/errors.ts`
- Test: `src/ai/__tests__/errors.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { httpError } from '../providers/errors';

describe('httpError', () => {
  it('maps 401 and 403 to invalid_key', () => {
    expect(httpError(401, '').code).toBe('invalid_key');
    expect(httpError(403, '').code).toBe('invalid_key');
  });

  it('maps 429 to quota', () => {
    expect(httpError(429, '').code).toBe('quota');
  });

  it('maps insufficient_quota in the body to quota regardless of status', () => {
    expect(httpError(400, '{"error":{"code":"insufficient_quota"}}').code).toBe('quota');
  });

  it('maps billing and credit-balance messages to quota', () => {
    expect(httpError(400, 'Your credit balance is too low').code).toBe('quota');
    expect(httpError(402, 'billing hard limit reached').code).toBe('quota');
  });

  it('maps image-capability complaints to no_vision', () => {
    expect(httpError(400, 'This model does not support image input').code).toBe('no_vision');
    expect(httpError(400, 'Invalid content type image_url for this model').code).toBe('no_vision');
    expect(httpError(404, 'model not found: gpt-3.5-turbo').code).toBe('no_vision');
  });

  it('maps anything else to bad_response', () => {
    expect(httpError(500, 'internal server error').code).toBe('bad_response');
    expect(httpError(400, 'something odd').code).toBe('bad_response');
  });

  it('includes a trimmed body excerpt in the message for debugging', () => {
    expect(httpError(500, 'x'.repeat(500)).message.length).toBeLessThan(300);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/errors.test.ts`
Expected: FAIL — "Cannot find module '../providers/errors'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/providers/errors — HTTP status + body to AiErrorCode
// =============================================================================
// The three providers report the same failure classes differently, so the
// mapping lives here once. Body sniffing runs before status mapping because a
// quota failure sometimes arrives as a plain 400.

import { AiError, type AiErrorCode } from '../types';

const QUOTA_HINTS = [
  'insufficient_quota',
  'credit balance',
  'billing',
  'exceeded your current quota',
  'rate_limit_exceeded',
];

const VISION_HINTS = [
  'image input',
  'image_url',
  'does not support image',
  'not support vision',
  'multimodal',
  'model not found',
  'does not exist',
];

function classify(status: number, body: string): AiErrorCode {
  const text = body.toLowerCase();
  if (QUOTA_HINTS.some((h) => text.includes(h))) return 'quota';
  if (VISION_HINTS.some((h) => text.includes(h))) return 'no_vision';
  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 429) return 'quota';
  return 'bad_response';
}

/** Builds the AiError for a non-2xx provider response. */
export function httpError(status: number, body: string): AiError {
  return new AiError(classify(status, body), `HTTP ${status}: ${body.slice(0, 200)}`);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/errors.test.ts`
Expected: PASS, 7 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/providers/errors.ts src/ai/__tests__/errors.test.ts
git commit -m "feat(ai): map provider HTTP failures to typed error codes"
```

---

> **Convention for the three adapter tests (Tasks 6–8).** They all spy on `global.fetch`. Jest runs in `testEnvironment: 'node'`, where `fetch` exists on Node 18+ but is not guaranteed. Add this line at the top of each of the three test files, above the `describe` blocks, so `jest.spyOn` always has something to replace:
>
> ```ts
> // jest.spyOn needs an existing property; Node's global fetch is not guaranteed.
> if (!global.fetch) (global as { fetch?: unknown }).fetch = () => Promise.reject(new Error('no fetch'));
> ```
>
> Each adapter test asserts its endpoint as an exact `https://` string. That is what pins transport security — there is no runtime scheme check in `analyze.ts`, because the endpoints are compile-time constants inside the adapters and a user-supplied string can never reach them.

## Task 6: OpenAI adapter

**Files:**
- Create: `src/ai/providers/openai.ts`
- Test: `src/ai/__tests__/openai.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { openai } from '../providers/openai';
import { ZERO_NUTRITION } from '../../data/nutrients';
import type { AiError } from '../types';

const CONTENT = JSON.stringify({
  food_name: 'Pad thai',
  grams: 380,
  confidence: 0.7,
  nutrition: { ...ZERO_NUTRITION, calories: 720, protein: 24, carbs: 90, fat: 28 },
});

function ok(content: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
  };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'AAAA',
  key: 'sk-test',
  model: 'gpt-4o-mini',
  signal: new AbortController().signal,
  strict: false,
};

describe('openai.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts to the chat completions endpoint with a bearer token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
  });

  it('sends the image as a base64 data URL', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.model).toBe('gpt-4o-mini');
    const parts = body.messages[1].content;
    expect(parts.find((p: { type: string }) => p.type === 'image_url').image_url.url)
      .toBe('data:image/jpeg;base64,AAAA');
  });

  it('returns a fully populated estimate', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await openai.analyze(req);
    expect(e.foodName).toBe('Pad thai');
    expect(e.grams).toBe(380);
    expect(e.nutrition.calories).toBe(720);
    expect(e.provider).toBe('openai');
    expect(e.model).toBe('gpt-4o-mini');
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze({ ...req, strict: true });

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.messages[0].content).toContain('could not be parsed');
  });

  it('maps a 401 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'bad key') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps an exhausted quota to quota', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(fail(429, '{"error":{"code":"insufficient_quota"}}') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'quota' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when the envelope has no content', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"choices":[]}' } as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('openai.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a minimal text-only request', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await openai.testKey('sk-test', 'gpt-4o-mini');

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.max_tokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('image');
  });

  it('rejects with invalid_key on 401', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'nope') as never);
    await expect(openai.testKey('bad', 'gpt-4o-mini')).rejects.toMatchObject({ code: 'invalid_key' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/openai.test.ts`
Expected: FAIL — "Cannot find module '../providers/openai'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/providers/openai — Chat Completions vision adapter
// =============================================================================
// Called directly from the device with the user's own key. The key is passed in
// per request and never cached here.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

function headers(key: string): Record<string, string> {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
}

/** Wraps fetch so transport failures surface as `network`, not an untyped throw. */
async function post(body: unknown, key: string, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AiError('network', 'Could not reach OpenAI');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) return content;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'OpenAI returned no message content');
}

export const openai: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      {
        model: req.model,
        max_tokens: 700,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyze this meal.' },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${req.base64}` } },
            ],
          },
        ],
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'openai', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    // Text-only and capped at one token, so verification costs ~nothing.
    await post({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }, key);
  },
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/openai.test.ts`
Expected: PASS, 10 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/providers/openai.ts src/ai/__tests__/openai.test.ts
git commit -m "feat(ai): add OpenAI vision adapter"
```

---

## Task 7: Gemini adapter

Gemini differs from OpenAI in three ways: the model id goes in the URL path, the key goes in an `x-goog-api-key` header, and the image is `inline_data` rather than a data URL.

**Files:**
- Create: `src/ai/providers/gemini.ts`
- Test: `src/ai/__tests__/gemini.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { gemini } from '../providers/gemini';
import { ZERO_NUTRITION } from '../../data/nutrients';

const CONTENT = JSON.stringify({
  food_name: 'Pho',
  grams: 500,
  confidence: 0.6,
  nutrition: { ...ZERO_NUTRITION, calories: 480, protein: 30, carbs: 60, fat: 12 },
});

function ok(text: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
  };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'BBBB',
  key: 'AIza-test',
  model: 'gemini-2.0-flash',
  signal: new AbortController().signal,
  strict: false,
};

describe('gemini.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('puts the model in the URL path and the key in a header', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
    );
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-test');
  });

  it('never puts the key in the URL', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[0]).not.toContain('AIza-test');
  });

  it('sends the image as inline_data and requests JSON output', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    const part = body.contents[0].parts.find((p: Record<string, unknown>) => 'inline_data' in p);
    expect(part.inline_data).toEqual({ mime_type: 'image/jpeg', data: 'BBBB' });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0].text).toContain('nutrition estimator');
  });

  it('returns a populated estimate tagged with the provider', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await gemini.analyze(req);
    expect(e.foodName).toBe('Pho');
    expect(e.grams).toBe(500);
    expect(e.provider).toBe('gemini');
    expect(e.model).toBe('gemini-2.0-flash');
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze({ ...req, strict: true });

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.systemInstruction.parts[0].text).toContain('could not be parsed');
  });

  it('maps a 403 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(403, 'API key not valid') as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when there are no candidates', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"candidates":[]}' } as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('gemini.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a text-only request with a tiny output budget', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await gemini.testKey('AIza-test', 'gemini-2.0-flash');

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.generationConfig.maxOutputTokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('inline_data');
  });

  it('rejects with invalid_key on 400 with an API-key message', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(403, 'API key not valid') as never);
    await expect(gemini.testKey('bad', 'gemini-2.0-flash')).rejects.toMatchObject({ code: 'invalid_key' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/gemini.test.ts`
Expected: FAIL — "Cannot find module '../providers/gemini'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/providers/gemini — generateContent vision adapter
// =============================================================================
// The key goes in the x-goog-api-key header rather than the documented ?key=
// query param, so it never lands in a URL that could be logged by a proxy.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

function endpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}

async function post(
  model: string,
  body: unknown,
  key: string,
  signal?: AbortSignal,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(endpoint(model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AiError('network', 'Could not reach Google Gemini');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text === 'string' && text.trim()) return text;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'Gemini returned no candidate text');
}

export const gemini: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      req.model,
      {
        systemInstruction: {
          parts: [{ text: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              { text: 'Analyze this meal.' },
              { inline_data: { mime_type: 'image/jpeg', data: req.base64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 700 },
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'gemini', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    await post(
      model,
      {
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
        generationConfig: { maxOutputTokens: 1 },
      },
      key,
    );
  },
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/gemini.test.ts`
Expected: PASS, 10 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/providers/gemini.ts src/ai/__tests__/gemini.test.ts
git commit -m "feat(ai): add Google Gemini vision adapter"
```

---

## Task 8: Anthropic adapter

Anthropic requires two headers a server-side caller would not need: `anthropic-version`, and `anthropic-dangerous-direct-browser-access: true` which permits calls that do not originate from a server. It has no structured-output mode, so the forgiving parser carries more weight here.

**Files:**
- Create: `src/ai/providers/anthropic.ts`
- Test: `src/ai/__tests__/anthropic.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { anthropic } from '../providers/anthropic';
import { ZERO_NUTRITION } from '../../data/nutrients';

const CONTENT = JSON.stringify({
  food_name: 'Burrito bowl',
  grams: 450,
  confidence: 0.75,
  nutrition: { ...ZERO_NUTRITION, calories: 810, protein: 42, carbs: 88, fat: 32 },
});

function ok(text: string) {
  return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: 'text', text }] }) };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'CCCC',
  key: 'sk-ant-test',
  model: 'claude-haiku-4-5-20251001',
  signal: new AbortController().signal,
  strict: false,
};

describe('anthropic.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts to the messages endpoint with the required headers', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const h = init.headers as Record<string, string>;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(h['x-api-key']).toBe('sk-ant-test');
    expect(h['anthropic-version']).toBe('2023-06-01');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('does not send an Authorization header', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);
    const h = (fetchMock.mock.calls[0] as [string, RequestInit])[1].headers as Record<string, string>;
    expect(h.Authorization).toBeUndefined();
  });

  it('sends the image as a base64 source block', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    const image = body.messages[0].content.find((c: { type: string }) => c.type === 'image');
    expect(image.source).toEqual({ type: 'base64', media_type: 'image/jpeg', data: 'CCCC' });
    expect(body.system).toContain('nutrition estimator');
  });

  it('returns a populated estimate tagged with the provider', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await anthropic.analyze(req);
    expect(e.foodName).toBe('Burrito bowl');
    expect(e.nutrition.calories).toBe(810);
    expect(e.provider).toBe('anthropic');
    expect(e.model).toBe('claude-haiku-4-5-20251001');
  });

  it('parses a response wrapped in markdown fences', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(ok('```json\n' + CONTENT + '\n```') as never);
    await expect(anthropic.analyze(req)).resolves.toMatchObject({ foodName: 'Burrito bowl' });
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze({ ...req, strict: true });
    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.system).toContain('could not be parsed');
  });

  it('maps a 401 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'authentication_error') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps a low credit balance to quota', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(fail(400, 'Your credit balance is too low') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'quota' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when the content array is empty', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"content":[]}' } as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('anthropic.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a text-only request capped at one token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await anthropic.testKey('sk-ant-test', 'claude-haiku-4-5-20251001');

    const body = JSON.parse(((fetchMock.mock.calls[0] as [string, RequestInit])[1].body) as string);
    expect(body.max_tokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('image');
  });

  it('rejects with invalid_key on 401', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'nope') as never);
    await expect(anthropic.testKey('bad', 'claude-haiku-4-5-20251001'))
      .rejects.toMatchObject({ code: 'invalid_key' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/anthropic.test.ts`
Expected: FAIL — "Cannot find module '../providers/anthropic'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/providers/anthropic — Messages API vision adapter
// =============================================================================
// anthropic-dangerous-direct-browser-access permits calls that don't originate
// from a server, which is exactly our case: the user's own key, sent from their
// own device, to their own account. No structured-output mode exists here, so
// parseEstimate's tolerance for fenced JSON matters more for this provider.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';

function headers(key: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

async function post(body: unknown, key: string, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AiError('network', 'Could not reach Anthropic');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as { content?: { type?: string; text?: string }[] };
    const text = json.content?.find((c) => c.type === 'text')?.text;
    if (typeof text === 'string' && text.trim()) return text;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'Anthropic returned no text content');
}

export const anthropic: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      {
        model: req.model,
        max_tokens: 700,
        system: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: req.base64 },
              },
              { type: 'text', text: 'Analyze this meal.' },
            ],
          },
        ],
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'anthropic', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    await post({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }, key);
  },
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/anthropic.test.ts`
Expected: PASS, 12 tests

- [ ] **Step 5: Commit**

```bash
git add src/ai/providers/anthropic.ts src/ai/__tests__/anthropic.test.ts
git commit -m "feat(ai): add Anthropic vision adapter"
```

---

## Task 9: Provider selection store

Holds which provider is selected, the model id, and when the key was last verified — everything the Settings row renders. The key itself is deliberately absent: it lives only in the Keychain.

**Files:**
- Create: `src/state/useAiProvider.ts`
- Test: `src/ai/__tests__/useAiProvider.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
const mockAsyncStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockAsyncStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => void mockAsyncStore.set(k, v)),
  removeItem: jest.fn(async (k: string) => void mockAsyncStore.delete(k)),
}));

import { useAiProvider } from '../../state/useAiProvider';

describe('useAiProvider', () => {
  beforeEach(() => {
    mockAsyncStore.clear();
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
  });

  it('starts unconfigured', () => {
    const s = useAiProvider.getState();
    expect(s.provider).toBeNull();
    expect(s.isConfigured()).toBe(false);
  });

  it('setConfigured records provider, model, and verification time', () => {
    useAiProvider.getState().setConfigured('openai', 'gpt-4o-mini');
    const s = useAiProvider.getState();
    expect(s.provider).toBe('openai');
    expect(s.model).toBe('gpt-4o-mini');
    expect(s.keyVerifiedAt).toBeGreaterThan(0);
    expect(s.isConfigured()).toBe(true);
  });

  it('falls back to the provider default when no model is given', () => {
    useAiProvider.getState().setConfigured('anthropic', '');
    expect(useAiProvider.getState().model).toBe('claude-haiku-4-5-20251001');
  });

  it('clear resets every field', () => {
    useAiProvider.getState().setConfigured('gemini', 'gemini-2.0-flash');
    useAiProvider.getState().clear();
    const s = useAiProvider.getState();
    expect(s.provider).toBeNull();
    expect(s.model).toBeNull();
    expect(s.keyVerifiedAt).toBeNull();
    expect(s.isConfigured()).toBe(false);
  });

  it('never holds an api key field', () => {
    useAiProvider.getState().setConfigured('openai', 'gpt-4o-mini');
    expect(JSON.stringify(useAiProvider.getState())).not.toMatch(/apiKey|"key"/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/useAiProvider.test.ts`
Expected: FAIL — "Cannot find module '../../state/useAiProvider'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// useAiProvider — Which AI provider the user configured (Zustand store)
// =============================================================================
// Persisted to AsyncStorage like the other stores. It holds only what the
// Settings row needs to render: provider, model id, and when the key last
// verified. The API key itself lives in the Keychain (ai/keyStore) and is read
// just-in-time per request — it must never appear in this store.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_MODELS, type AiProvider } from '../ai/types';

interface AiProviderState {
  provider: AiProvider | null;
  model: string | null;
  keyVerifiedAt: number | null;
  isConfigured: () => boolean;
  setConfigured: (provider: AiProvider, model: string) => void;
  clear: () => void;
}

export const useAiProvider = create<AiProviderState>()(
  persist(
    (set, get) => ({
      provider: null,
      model: null,
      keyVerifiedAt: null,

      isConfigured: () => get().provider !== null,

      setConfigured: (provider, model) =>
        set({
          provider,
          model: model.trim() || DEFAULT_MODELS[provider],
          keyVerifiedAt: Date.now(),
        }),

      clear: () => set({ provider: null, model: null, keyVerifiedAt: null }),
    }),
    {
      name: 'evoeat.ai.provider',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        provider: s.provider,
        model: s.model,
        keyVerifiedAt: s.keyVerifiedAt,
      }),
    },
  ),
);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/useAiProvider.test.ts`
Expected: PASS, 5 tests

- [ ] **Step 5: Commit**

```bash
git add src/state/useAiProvider.ts src/ai/__tests__/useAiProvider.test.ts
git commit -m "feat(ai): persist selected AI provider and model"
```

---

## Task 10: Analyze facade

The single entry point the UI calls. It owns provider dispatch, image encoding, the 30 s timeout, and the one retry on an unparseable response. Everything it throws is an `AiError` with a code the UI can branch on.

**Files:**
- Create: `src/ai/analyze.ts`
- Test: `src/ai/__tests__/analyze.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
const mockManipulate = jest.fn(async () => ({ uri: 'file:///tmp/resized.jpg', base64: 'ENCODED' }));
const mockDelete = jest.fn(async () => undefined);

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: (...args: unknown[]) => mockManipulate(...(args as [])),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system', () => ({
  deleteAsync: (...args: unknown[]) => mockDelete(...(args as [])),
}));

const mockGetKey = jest.fn<Promise<string | null>, [string]>(async () => 'sk-test');
jest.mock('../keyStore', () => ({ getKey: (p: string) => mockGetKey(p) }));

const mockAnalyze = jest.fn();
jest.mock('../providers/openai', () => ({ openai: { analyze: (r: unknown) => mockAnalyze(r), testKey: jest.fn() } }));
jest.mock('../providers/gemini', () => ({ gemini: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/anthropic', () => ({ anthropic: { analyze: jest.fn(), testKey: jest.fn() } }));

import { analyzeMeal } from '../analyze';
import { useAiProvider } from '../../state/useAiProvider';
import { AiError, type AiEstimate } from '../types';
import { ZERO_NUTRITION } from '../../data/nutrients';

const ESTIMATE: AiEstimate = {
  foodName: 'Pad thai',
  grams: 380,
  confidence: 0.7,
  provider: 'openai',
  model: 'gpt-4o-mini',
  nutrition: { ...ZERO_NUTRITION, calories: 720 },
};

describe('analyzeMeal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetKey.mockResolvedValue('sk-test');
    mockManipulate.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: 'ENCODED' });
    useAiProvider.setState({ provider: 'openai', model: 'gpt-4o-mini', keyVerifiedAt: Date.now() });
  });

  it('throws no_key when no provider is configured', async () => {
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'no_key' });
    expect(mockAnalyze).not.toHaveBeenCalled();
  });

  it('throws no_key when the keychain has no key for the provider', async () => {
    mockGetKey.mockResolvedValue(null);
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'no_key' });
  });

  it('encodes the photo before dispatching', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg');

    expect(mockManipulate).toHaveBeenCalledWith(
      'file:///photo.jpg',
      [{ resize: { width: 768 } }],
      expect.objectContaining({ base64: true, compress: 0.7 }),
    );
    expect(mockAnalyze).toHaveBeenCalledWith(expect.objectContaining({ base64: 'ENCODED', key: 'sk-test' }));
  });

  it('deletes the temp resized file', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg', { idempotent: true });
  });

  it('returns the estimate on success', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await expect(analyzeMeal('file:///photo.jpg')).resolves.toEqual(ESTIMATE);
  });

  it('retries once with strict mode after a bad_response', async () => {
    mockAnalyze
      .mockRejectedValueOnce(new AiError('bad_response'))
      .mockResolvedValueOnce(ESTIMATE);

    await expect(analyzeMeal('file:///photo.jpg')).resolves.toEqual(ESTIMATE);
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
    expect(mockAnalyze.mock.calls[0][0]).toMatchObject({ strict: false });
    expect(mockAnalyze.mock.calls[1][0]).toMatchObject({ strict: true });
  });

  it('gives up after one retry', async () => {
    mockAnalyze.mockRejectedValue(new AiError('bad_response'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'bad_response' });
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
  });

  it('does not retry an invalid key', async () => {
    mockAnalyze.mockRejectedValue(new AiError('invalid_key'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'invalid_key' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('does not retry an exhausted quota', async () => {
    mockAnalyze.mockRejectedValue(new AiError('quota'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'quota' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('maps an encoding failure to bad_response', async () => {
    mockManipulate.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: undefined as never });
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('wraps an unexpected throw as bad_response rather than leaking it', async () => {
    mockAnalyze.mockRejectedValue(new Error('kaboom'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toBeInstanceOf(AiError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/ai/__tests__/analyze.test.ts`
Expected: FAIL — "Cannot find module '../analyze'"

- [ ] **Step 3: Write the implementation**

```ts
// =============================================================================
// ai/analyze — Facade over the provider adapters
// =============================================================================
// The only entry point the UI calls. Owns provider dispatch, image encoding,
// the request timeout, and the single retry on an unparseable response.
//
// Everything thrown from here is an AiError with a code the UI branches on, so
// no caller ever has to inspect a raw network or parse failure.

import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

import { useAiProvider } from '../state/useAiProvider';
import { getKey } from './keyStore';
import { anthropic } from './providers/anthropic';
import { gemini } from './providers/gemini';
import { openai } from './providers/openai';
import {
  AiError,
  DEFAULT_MODELS,
  type AiEstimate,
  type AiProvider,
  type ProviderAdapter,
} from './types';

const ADAPTERS: Record<AiProvider, ProviderAdapter> = { openai, gemini, anthropic };

// Large enough for the model to read the plate, small enough to keep the
// upload quick and the token cost low on every provider.
const MAX_WIDTH = 768;
const TIMEOUT_MS = 30_000;

export function adapterFor(provider: AiProvider): ProviderAdapter {
  return ADAPTERS[provider];
}

/** True when a provider is selected AND its key is present in the keychain. */
export async function isAiConfigured(): Promise<boolean> {
  const { provider } = useAiProvider.getState();
  if (!provider) return false;
  return (await getKey(provider)) !== null;
}

async function encodePhoto(uri: string): Promise<string> {
  const resized = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: MAX_WIDTH } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  // Temp resized files pile up in the cache dir otherwise.
  void FileSystem.deleteAsync(resized.uri, { idempotent: true }).catch(() => undefined);

  if (!resized.base64) throw new AiError('bad_response', 'Could not encode the photo');
  return resized.base64;
}

function asAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Error && error.name === 'AbortError') {
    return new AiError('network', 'The request timed out');
  }
  return new AiError('bad_response', error instanceof Error ? error.message : 'Unknown failure');
}

/**
 * Analyzes a meal photo with the user's configured provider.
 * Throws `AiError`; callers fall back to the on-device classifier.
 */
export async function analyzeMeal(photoUri: string): Promise<AiEstimate> {
  const { provider, model } = useAiProvider.getState();
  if (!provider) throw new AiError('no_key', 'No AI provider configured');

  const key = await getKey(provider);
  if (!key) throw new AiError('no_key', 'No API key saved for this provider');

  const base64 = await encodePhoto(photoUri).catch((e: unknown) => {
    throw asAiError(e);
  });

  const adapter = adapterFor(provider);
  const resolvedModel = model ?? DEFAULT_MODELS[provider];

  const attempt = async (strict: boolean): Promise<AiEstimate> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await adapter.analyze({
        base64,
        key,
        model: resolvedModel,
        signal: controller.signal,
        strict,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt(false);
  } catch (first) {
    const error = asAiError(first);
    // Only an unparseable reply is worth a second request — a bad key or an
    // empty balance will fail identically and cost the user another call.
    if (error.code !== 'bad_response') throw error;
    try {
      return await attempt(true);
    } catch (second) {
      throw asAiError(second);
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/ai/__tests__/analyze.test.ts`
Expected: PASS, 11 tests

- [ ] **Step 5: Run the whole suite and typecheck**

Run: `npm test && npm run typecheck`
Expected: all suites pass, typecheck exits 0

- [ ] **Step 6: Commit**

```bash
git add src/ai/analyze.ts src/ai/__tests__/analyze.test.ts
git commit -m "feat(ai): add analyze facade with timeout, retry, and typed errors"
```

---

> **Note on the remaining tasks:** the repo has no React Native component-test setup — Jest's `testMatch` is `**/__tests__/**/*.test.ts` (no `.tsx`) and there is no `@testing-library/react-native` dependency. Adding one is out of scope. Screen tasks are therefore verified by `npm run typecheck`, `npm run lint`, and the manual device checks in Task 16. Do not add component tests; do not widen `testMatch`.

## Task 11: Navigation types

**Files:**
- Modify: `src/navigation/types.ts:39-61`

- [ ] **Step 1: Add the AiEstimate import**

At the top of `src/navigation/types.ts`, alongside the existing imports, add:

```ts
import type { AiEstimate } from '../ai/types';
```

- [ ] **Step 2: Replace the ConfirmFood param with a union**

Find lines 56-61:

```ts
  ConfirmFood: {
    foodId: string;
    photoUri?: string;
    source: EntrySource;
    suggestedGrams?: number;
  };
```

Replace with:

```ts
  // Either a catalog food by id, or a one-off AI estimate with no catalog entry.
  ConfirmFood:
    | { foodId: string; photoUri?: string; source: EntrySource; suggestedGrams?: number }
    | { aiEstimate: AiEstimate; photoUri?: string; source: EntrySource };
```

- [ ] **Step 3: Add the AiProvider route**

Directly after the `Appearance: undefined;` line, add:

```ts
  AiProvider: undefined;
```

- [ ] **Step 4: Document the new screen in the header comment**

In the comment block, after the line `*   ConfirmFood        — adjust grams + add to diary`, add:

```
 *   AiProvider         — bring-your-own-key setup for AI meal analysis
```

- [ ] **Step 5: Verify it typechecks**

Run: `npm run typecheck`
Expected: FAIL — errors in `ConfirmFoodScreen.tsx` and `AnalyzeScreen.tsx` about `foodId` not existing on the union, plus a missing `AiProvider` screen component. These are fixed in Tasks 12–14. Do not commit yet.

---

## Task 12: ConfirmFoodScreen accepts an AI estimate

`estimateToFood` already converted the estimate into a `FoodItem`, so the portion stepper, macro card, and micros grid work unchanged. This task only changes how `food` is resolved and adds three AI-only affordances: an editable name, a provider attribution row, and save-as-custom-food.

**Files:**
- Modify: `src/screens/ConfirmFoodScreen.tsx`

- [ ] **Step 1: Update the imports**

Change the `react-native` import on line 2 to include `TextInput`:

```tsx
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
```

Add these imports after the existing `import { getFood } from '../data/catalog';` line:

```tsx
import { addCustomFood } from '../db/customFoods';
import { estimateToFood, AI_FOOD_CATEGORY } from '../ai/estimate';
import { PROVIDER_LABELS } from '../ai/types';
```

- [ ] **Step 2: Replace the component's state setup**

Replace lines 26-47 (from `const { foodId, photoUri, source, suggestedGrams } = route.params;` through the `nutrition` useMemo) with:

```tsx
  const params = route.params;
  const { photoUri, source } = params;
  const estimate = 'aiEstimate' in params ? params.aiEstimate : undefined;
  const catalogId = 'foodId' in params ? params.foodId : null;

  const catalogFood = catalogId ? getFood(catalogId) : undefined;
  const aiFood = useMemo(() => (estimate ? estimateToFood(estimate) : undefined), [estimate]);
  const food = aiFood ?? catalogFood;

  const suggestedGrams = 'suggestedGrams' in params ? params.suggestedGrams : undefined;
  const [grams, setGrams] = useState(suggestedGrams ?? food?.servingGrams ?? 100);
  const [name, setName] = useState(food?.name ?? '');
  const [favorite, setFavorite] = useState(false);
  const [savedAsCustom, setSavedAsCustom] = useState(false);

  useEffect(() => {
    if (!catalogId) return;
    let active = true;
    void isFavorite(catalogId).then((v) => active && setFavorite(v));
    return () => {
      active = false;
    };
  }, [catalogId]);

  const onToggleFavorite = async () => {
    if (!catalogId) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFavorite(await toggleFavorite(catalogId));
  };

  const nutrition = useMemo(
    () => (food ? nutritionForGrams(food, grams) : null),
    [food, grams],
  );
```

- [ ] **Step 3: Replace the save handler**

Replace lines 63-74 (the existing `save` function) with:

```tsx
  const resolvedName = () => name.trim() || food?.name || 'Meal';

  const save = () => {
    if (!nutrition) return;
    void logEntry({
      day: dayKey(),
      foodId: catalogId,
      name: estimate ? resolvedName() : (food?.name ?? ''),
      grams,
      photoUri: photoUri ?? null,
      source,
      nutrition,
    });
    navigation.navigate('Tabs');
  };

  const saveAsCustom = async () => {
    if (!food) return;
    await addCustomFood({
      name: resolvedName(),
      category: AI_FOOD_CATEGORY,
      servingGrams: grams,
      servingLabel: `${fmtInt(grams)} g`,
      per100g: food.per100g,
    });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSavedAsCustom(true);
  };
```

- [ ] **Step 4: Make the title row AI-aware**

Replace the `<View style={styles.titleRow}>` block (lines 82-99 in the original) with:

```tsx
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          {estimate ? (
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.nameInput}
              placeholder="Name this meal"
              placeholderTextColor={p.textFaint}
              accessibilityLabel="Food name"
              returnKeyType="done"
            />
          ) : (
            <Text style={styles.name}>{food.name}</Text>
          )}
          <Text style={styles.category}>
            {estimate
              ? `AI estimate · ${PROVIDER_LABELS[estimate.provider]} · ${Math.round(estimate.confidence * 100)}% confidence`
              : food.category}
          </Text>
        </View>
        {!estimate && (
          <Pressable
            onPress={() => void onToggleFavorite()}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
            style={({ pressed }) => [styles.starBtn, pressed && { opacity: 0.6 }]}
          >
            <Ionicons
              name={favorite ? 'star' : 'star-outline'}
              size={24}
              color={favorite ? p.amber : p.textMuted}
            />
          </Pressable>
        )}
      </View>
```

- [ ] **Step 5: Add the micros caveat and save-as-custom action**

Replace the closing block (the `<SectionTitle>Micronutrients</SectionTitle>` through the `Add to diary` button) with:

```tsx
      <SectionTitle>Micronutrients</SectionTitle>
      <MicrosGrid nutrition={nutrition} />
      {estimate && (
        <Text style={styles.aiCaveat}>
          Micronutrients are model estimates, not measured values. Macros are usually closer than micros.
        </Text>
      )}

      <Button label="Add to diary" onPress={save} style={styles.saveBtn} />
      {estimate && (
        <Button
          label={savedAsCustom ? 'Saved to My Foods' : 'Save as custom food'}
          variant="secondary"
          disabled={savedAsCustom}
          onPress={() => void saveAsCustom()}
        />
      )}
```

- [ ] **Step 6: Add the two new styles**

In `makeStyles`, after the `category` entry, add:

```tsx
    nameInput: {
      color: p.text,
      fontSize: font.size.xxl,
      fontFamily: font.family.uiBold,
      padding: 0,
    },
    aiCaveat: {
      color: p.textFaint,
      fontSize: font.size.xs,
      lineHeight: 16,
      marginTop: spacing.xs,
    },
```

Both `spacing.xs` (4) and `Button`'s `disabled` prop already exist — no changes needed to `src/theme/index.ts` or `src/components/Button.tsx`.

- [ ] **Step 7: Verify it typechecks and lints**

Run: `npm run typecheck && npm run lint`
Expected: typecheck still fails on `AnalyzeScreen.tsx` (fixed in Task 13) and on the missing `AiProvider` screen (Task 14), but reports no errors inside `ConfirmFoodScreen.tsx`. Lint reports no new errors.

---

## Task 13: AnalyzeScreen tries the AI first

When a key is configured the screen calls `analyzeMeal` and, on success, goes straight to `ConfirmFood` with a name, a portion, and nutrition already filled in. Every failure falls through to today's exact behavior, with a banner only for the errors the user can act on.

**Files:**
- Modify: `src/screens/AnalyzeScreen.tsx`

- [ ] **Step 1: Replace the whole file**

```tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { classifyImage, getModelStatus, loadModel, type Prediction } from '../ml/recognizer';
import { analyzeMeal } from '../ai/analyze';
import { AiError, PROVIDER_LABELS, type AiErrorCode } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';
import type { RootStackScreenProps } from '../navigation/types';

// Only the codes the user can act on get a banner. Network blips and
// unparseable replies fall back silently rather than interrupting the log.
function bannerFor(code: AiErrorCode, provider: string): string | null {
  switch (code) {
    case 'invalid_key':
      return `${provider} rejected your API key. Check it in Settings.`;
    case 'quota':
      return `Your ${provider} quota is exhausted. Using the on-device model.`;
    case 'no_vision':
      return `That ${provider} model can't read images. Pick a vision model in Settings.`;
    default:
      return null;
  }
}

export function AnalyzeScreen({ route, navigation }: RootStackScreenProps<'Analyze'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { photoUri } = route.params;
  const provider = useAiProvider((s) => s.provider);
  const providerLabel = provider ? PROVIDER_LABELS[provider] : '';

  const [loading, setLoading] = useState(true);
  const [usingAi, setUsingAi] = useState(provider !== null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [modelMissing, setModelMissing] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const runOnDevice = useCallback(async () => {
    const results = await classifyImage(photoUri, 3);
    setPredictions(results);
    setModelMissing(results.length === 0 && getModelStatus() !== 'ready');
    setLoading(false);
  }, [photoUri]);

  const downloadAndRetry = useCallback(async () => {
    setModelMissing(false);
    setDownloadPct(0);
    await loadModel((f) => setDownloadPct(Math.round(f * 100)));
    setDownloadPct(null);
    setLoading(true);
    await runOnDevice();
  }, [runOnDevice]);

  useEffect(() => {
    let active = true;

    (async () => {
      if (provider) {
        try {
          const estimate = await analyzeMeal(photoUri);
          if (!active) return;
          navigation.replace('ConfirmFood', { aiEstimate: estimate, photoUri, source: 'photo' });
          return;
        } catch (error) {
          if (!active) return;
          const code = error instanceof AiError ? error.code : 'bad_response';
          setBanner(bannerFor(code, PROVIDER_LABELS[provider]));
        }
      }
      if (!active) return;
      setUsingAi(false);
      await runOnDevice();
    })();

    return () => {
      active = false;
    };
  }, [photoUri, provider, navigation, runOnDevice]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" transition={150} />

      {banner && (
        <View style={styles.banner}>
          <Ionicons name="alert-circle-outline" size={18} color={theme.amber} />
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      )}

      {downloadPct !== null ? (
        <Card style={styles.loadingCard}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.loadingText}>Downloading model… {downloadPct}%</Text>
          <Text style={styles.noticeBody}>One-time download. Then it works fully offline.</Text>
        </Card>
      ) : loading ? (
        <Card style={styles.loadingCard}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.loadingText}>
            {usingAi ? `Analyzing with ${providerLabel}…` : 'Analyzing on your device…'}
          </Text>
        </Card>
      ) : modelMissing ? (
        <Card style={styles.notice}>
          <Ionicons name="cloud-download-outline" size={28} color={theme.amber} />
          <Text style={styles.noticeTitle}>On-device model not ready</Text>
          <Text style={styles.noticeBody}>
            The recognition model fetches once over the network, then works offline and private.
            Download it now to identify this meal, or add it by searching.
          </Text>
          <Button label="Download model & retry" onPress={() => void downloadAndRetry()} />
          <Button
            label="Search instead"
            variant="secondary"
            onPress={() => navigation.replace('Search')}
          />
        </Card>
      ) : predictions.length === 0 ? (
        <Card style={styles.notice}>
          <Ionicons name="help-circle-outline" size={28} color={theme.textMuted} />
          <Text style={styles.noticeTitle}>Couldn’t identify the food</Text>
          <Text style={styles.noticeBody}>No confident match. Try searching for it instead.</Text>
          <Button label="Search for this food" onPress={() => navigation.replace('Search')} />
        </Card>
      ) : (
        <View style={styles.results}>
          <Text style={styles.heading}>Is this your meal?</Text>
          {predictions.map((p) => (
            <Pressable
              key={p.label}
              onPress={() => {
                if (p.food) {
                  navigation.replace('ConfirmFood', {
                    foodId: p.food.id,
                    photoUri,
                    source: 'photo',
                    suggestedGrams: p.food.servingGrams,
                  });
                } else {
                  navigation.replace('Search');
                }
              }}
              style={({ pressed }) => [styles.prediction, pressed && styles.pressed]}
            >
              <View style={styles.predLeft}>
                <Text style={styles.predName}>{p.food?.name ?? p.displayName}</Text>
                <Text style={styles.predMeta}>
                  {Math.round(p.confidence * 100)}% match
                  {p.food ? '' : ' · tap to search'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.textFaint} />
            </Pressable>
          ))}
          <Button
            label="None of these — search"
            variant="secondary"
            onPress={() => navigation.replace('Search')}
          />
        </View>
      )}

      <Text style={styles.disclaimer}>
        Estimates are approximate. Adjust the portion on the next screen for accuracy.
      </Text>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.lg },
    photo: { width: '100%', height: 240, borderRadius: radius.lg, backgroundColor: theme.surfaceAlt },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    bannerText: { flex: 1, color: theme.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    loadingCard: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
    loadingText: { color: theme.textMuted, fontSize: font.size.md },
    notice: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
    noticeTitle: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    noticeBody: { color: theme.textMuted, fontSize: font.size.md, textAlign: 'center', lineHeight: 20 },
    results: { gap: spacing.md },
    heading: { color: theme.text, fontSize: font.size.xl, fontFamily: font.family.uiBold },
    prediction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    pressed: { opacity: 0.7 },
    predLeft: { gap: 2 },
    predName: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    predMeta: { color: theme.textMuted, fontSize: font.size.sm },
    disclaimer: { color: theme.textFaint, fontSize: font.size.xs, textAlign: 'center', lineHeight: 16 },
  });
}
```

- [ ] **Step 2: Verify it typechecks**

Run: `npm run typecheck`
Expected: only the missing `AiProvider` screen component error remains (fixed in Task 14). No errors inside `AnalyzeScreen.tsx`.

---

## Task 14: Settings screen for the key

**Files:**
- Create: `src/screens/AiProviderScreen.tsx`
- Modify: `src/navigation/RootNavigator.tsx`
- Modify: `src/screens/SettingsScreen.tsx:356`

- [ ] **Step 1: Create the screen**

```tsx
// =============================================================================
// AiProviderScreen — Bring-your-own-key setup
// =============================================================================
// The user pastes an API key for a provider they already pay for. "Test" sends
// a 1-token text-only request so verification costs effectively nothing, and
// Save only unlocks after that succeeds — a key that cannot be verified is a
// key that will fail silently at the worst moment.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '../components/Button';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font, radius } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { adapterFor } from '../ai/analyze';
import { clearKey, getKey, maskKey, saveKey } from '../ai/keyStore';
import { AI_PROVIDERS, AiError, DEFAULT_MODELS, PROVIDER_LABELS, type AiProvider } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';

const KEY_HELP: Record<AiProvider, string> = {
  openai: 'Create a key at platform.openai.com under API keys. Needs a model that reads images.',
  gemini: 'Create a key in Google AI Studio. The free tier includes vision models.',
  anthropic: 'Create a key at console.anthropic.com under API keys. Requires prepaid credit.',
};

function messageFor(error: unknown): string {
  if (!(error instanceof AiError)) return 'Could not verify the key. Try again.';
  switch (error.code) {
    case 'invalid_key': return 'That key was rejected. Check for a typo or an expired key.';
    case 'quota': return 'The key works, but the account has no remaining quota or credit.';
    case 'no_vision': return 'That model id was not found. Check the spelling.';
    case 'network': return 'Could not reach the provider. Check your connection.';
    default: return 'Could not verify the key. Try again.';
  }
}

export function AiProviderScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const saved = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);
  const verifiedAt = useAiProvider((s) => s.keyVerifiedAt);
  const setConfigured = useAiProvider((s) => s.setConfigured);
  const clearConfigured = useAiProvider((s) => s.clear);

  const [provider, setProvider] = useState<AiProvider>(saved ?? 'openai');
  const [model, setModel] = useState(savedModel ?? DEFAULT_MODELS[saved ?? 'openai']);
  const [apiKey, setApiKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [maskedSaved, setMaskedSaved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!saved) { setMaskedSaved(null); return; }
    void getKey(saved).then((k) => active && setMaskedSaved(k ? maskKey(k) : null));
    return () => { active = false; };
  }, [saved, verifiedAt]);

  // Switching provider invalidates any pending verification.
  const pickProvider = (next: AiProvider) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
    setApiKey('');
    setVerified(false);
    setError(null);
  };

  const test = async () => {
    setTesting(true);
    setError(null);
    try {
      await adapterFor(provider).testKey(apiKey.trim(), model.trim() || DEFAULT_MODELS[provider]);
      setVerified(true);
    } catch (e) {
      setVerified(false);
      setError(messageFor(e));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    await saveKey(provider, apiKey);
    setConfigured(provider, model);
    setApiKey('');
    setVerified(false);
  };

  const remove = async () => {
    if (saved) await clearKey(saved);
    clearConfigured();
    setApiKey('');
    setVerified(false);
    setError(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        Use an AI model you already pay for to analyze meal photos. It estimates the food, the
        portion, and full nutrition — usually far more accurate than the on-device model, and it
        handles restaurant plates and mixed meals. Your key stays on this device and is sent only
        to the provider you choose. Without a key, the app keeps using the free on-device model.
      </Text>

      {saved && (
        <Card style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Ionicons name="checkmark-circle" size={20} color={p.green} />
            <Text style={styles.statusText}>
              {PROVIDER_LABELS[saved]} · {maskedSaved ?? 'key missing'}
            </Text>
          </View>
          <Text style={styles.statusMeta}>
            {savedModel}
            {verifiedAt ? ` · verified ${new Date(verifiedAt).toLocaleDateString()}` : ''}
          </Text>
          <Button label="Remove key" variant="secondary" onPress={() => void remove()} />
        </Card>
      )}

      <SectionTitle>{saved ? 'Replace key' : 'Add a key'}</SectionTitle>

      <View style={styles.providerRow}>
        {AI_PROVIDERS.map((option) => {
          const active = option === provider;
          return (
            <Pressable
              key={option}
              onPress={() => pickProvider(option)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {PROVIDER_LABELS[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.formCard}>
        <Text style={styles.label}>API key</Text>
        <TextInput
          value={apiKey}
          onChangeText={(t) => { setApiKey(t); setVerified(false); setError(null); }}
          style={styles.input}
          placeholder="Paste your key"
          placeholderTextColor={p.textFaint}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="API key"
        />

        <Text style={styles.label}>Model</Text>
        <TextInput
          value={model}
          onChangeText={(t) => { setModel(t); setVerified(false); }}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Model id"
        />

        <Text style={styles.help}>{KEY_HELP[provider]}</Text>

        {error && <Text style={styles.error}>{error}</Text>}
        {verified && <Text style={styles.ok}>Key verified. Save it to start using it.</Text>}

        <Button
          label="Test connection"
          variant="secondary"
          loading={testing}
          onPress={() => void test()}
          disabled={apiKey.trim().length === 0}
        />

        <Button label="Save key" onPress={() => void save()} disabled={!verified} />
      </Card>

      <Text style={styles.footnote}>
        With a key saved, meal photos are sent to your chosen provider and handled under that
        provider&apos;s terms, not ours. Nutrition values are model estimates, not lab measurements.
      </Text>
    </ScrollView>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    intro: { color: p.textMuted, fontSize: font.size.md, lineHeight: 21 },
    statusCard: { gap: spacing.sm },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    statusText: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    statusMeta: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    providerRow: { flexDirection: 'row', gap: spacing.sm },
    chip: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
    },
    chipActive: { backgroundColor: p.green },
    chipText: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    chipTextActive: { color: p.black },
    formCard: { gap: spacing.sm },
    label: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    input: {
      color: p.text,
      fontSize: font.size.md,
      fontFamily: font.family.mono,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    help: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
    error: { color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    ok: { color: p.green, fontSize: font.size.sm, lineHeight: 18 },
    footnote: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
  });
}
```

Every theme token used here (`spacing.xxl`, `radius.md`, `font.family.mono`, and the palette keys `green`, `red`, `black`, `surfaceAlt`, `textFaint`) already exists — they are used the same way in `ConfirmFoodScreen.tsx`.

- [ ] **Step 2: Register the screen**

In `src/navigation/RootNavigator.tsx`, add the import alongside the other screen imports:

```tsx
import { AiProviderScreen } from '../screens/AiProviderScreen';
```

Then after the `Analyze` screen registration (line 270), add:

```tsx
        <Stack.Screen name="AiProvider" component={AiProviderScreen} options={{ title: 'AI analysis' }} />
```

- [ ] **Step 3: Link it from Settings**

In `src/screens/SettingsScreen.tsx`, after the "My custom foods" `Pressable` that ends on line 356, insert:

```tsx
          <View style={styles.divider} />
          <Pressable style={styles.linkRow} onPress={() => navigation.navigate('AiProvider')}>
            <Ionicons name="sparkles-outline" size={20} color={p.text} />
            <Text style={styles.linkText}>AI analysis (your own key)</Text>
            <Ionicons name="chevron-forward" size={18} color={p.textFaint} />
          </Pressable>
```

- [ ] **Step 4: Verify the whole project**

Run: `npm run typecheck && npm run lint && npm test`
Expected: typecheck exits 0, lint reports no new errors, all Jest suites pass.

- [ ] **Step 5: Commit the UI work**

```bash
git add src/navigation/types.ts src/navigation/RootNavigator.tsx \
        src/screens/AiProviderScreen.tsx src/screens/AnalyzeScreen.tsx \
        src/screens/ConfirmFoodScreen.tsx src/screens/SettingsScreen.tsx
git commit -m "feat(ai): wire BYOK analysis into camera, confirm, and settings flows"
```

---

## Task 15: Clear keys on sign-out and account deletion

A key left in the Keychain after sign-out would be silently used by whoever signs in next on that device.

**Files:**
- Modify: `src/auth/actions.ts:118` and `src/auth/actions.ts:125-132`

- [ ] **Step 1: Add the imports**

At the top of `src/auth/actions.ts`, alongside the existing imports:

```ts
import { clearAllKeys } from '../ai/keyStore';
import { useAiProvider } from '../state/useAiProvider';
```

- [ ] **Step 2: Add a shared teardown helper**

Above the `signOut` function, add:

```ts
// A key left behind would be silently spent by whoever signs in next on this
// device, so both sign-out and account deletion clear it.
async function clearAiCredentials(): Promise<void> {
  await clearAllKeys();
  useAiProvider.getState().clear();
}
```

- [ ] **Step 3: Call it from signOut**

Replace the body of `signOut` (lines 125-132) with:

```ts
export async function signOut(): Promise<AuthResult> {
  try {
    const { error } = await requireSupabase().auth.signOut();
    await clearAiCredentials();
    return { error: error ? error.message : null };
  } catch (err) {
    return { error: message(err, 'Could not sign you out.') };
  }
}
```

- [ ] **Step 4: Call it from account deletion**

In the account-deletion function, immediately after the existing `await supabase.auth.signOut();` on line 118, add:

```ts
    await clearAiCredentials();
```

- [ ] **Step 5: Verify**

Run: `npm run typecheck && npm test`
Expected: typecheck exits 0, all suites pass.

- [ ] **Step 6: Commit**

```bash
git add src/auth/actions.ts
git commit -m "fix(ai): clear stored API keys on sign-out and account deletion"
```

---

## Task 16: Privacy disclosure

The current policy states photos **never** leave the device. With BYOK that is no longer unconditionally true, so this is a correctness fix, not just a documentation nicety. Ship it in the same release as the feature.

**Files:**
- Modify: `docs/PRIVACY_POLICY.md:10-11`, `:20-25`, `:31`, `:38-43`
- Modify: `src/screens/PrivacyPolicyScreen.tsx:27`, `:36-42`

- [ ] **Step 1: Fix the "short version" bullet in the doc**

Replace lines 10-11 of `docs/PRIVACY_POLICY.md`:

```markdown
- **Your photos never leave your device.** Food recognition runs entirely
  on-device, always.
```

with:

```markdown
- **Your photos stay on your device unless you turn on AI analysis.** Food
  recognition runs on-device by default. If you add your own AI provider API
  key in Settings, the meal photo is sent to that provider — and only to that
  provider — for analysis.
```

- [ ] **Step 2: Add BYOK to the network-requests list in the doc**

In the numbered list at lines 20-25, add a fourth item after the RevenueCat entry:

```markdown
  4. If you add your own **AI provider API key**, the meal photo you analyze is
     sent directly from your device to that provider (OpenAI, Google, or
     Anthropic). This is off unless you add a key.
```

- [ ] **Step 3: Update the data table in the doc**

Replace the meal-photos row on line 31:

```markdown
| Meal photos you capture | On-device only | **No — never** |
```

with these two rows:

```markdown
| Meal photos you capture | On-device only | No, unless AI analysis is on |
| Your AI provider API key | iOS Keychain on this device only | Only as the credential on your own requests to that provider |
```

- [ ] **Step 4: Update the camera section in the doc**

Append this paragraph after line 43:

```markdown
If you enable AI analysis by adding your own API key, the photo you choose to
analyze is uploaded to the provider you selected, over an encrypted connection,
using your key and your account. It is handled under **that provider's** privacy
policy and terms, not ours — we never receive the photo, and we never receive or
store your key. Your key is held in the iOS Keychain on this device, is never
shown again after you save it, and is deleted when you remove it or sign out.
```

- [ ] **Step 5: Mirror the changes in the in-app screen**

In `src/screens/PrivacyPolicyScreen.tsx`, replace the bullet on line 27:

```tsx
        <Bullet styles={styles}>Your photos never leave your device. Food recognition runs entirely on-device.</Bullet>
```

with:

```tsx
        <Bullet styles={styles}>
          Your photos stay on your device unless you turn on AI analysis. Recognition runs
          on-device by default; if you add your own AI provider key, the photo goes to that
          provider and nowhere else.
        </Bullet>
```

Then append this `Body` inside the existing "Camera &amp; photo library" section, after the current paragraph on line 41:

```tsx
        <Body styles={styles}>
          If you add your own AI provider API key in Settings, the photo you analyze is sent
          from this device to the provider you chose, using your key and your account, and is
          handled under that provider&apos;s terms. We never receive the photo or the key. Your
          key is stored in the iOS Keychain, never shown again after you save it, and deleted
          when you remove it or sign out.
        </Body>
```

- [ ] **Step 6: Note the hosted copy**

The public privacy policy is served from a separate repo (`evanoctave/evanoctave.github.io`). Do not edit it from here — instead, flag to the user that the hosted page needs the same three changes before the release ships, since the App Store listing links to it.

- [ ] **Step 7: Verify and commit**

Run: `npm run typecheck && npm run lint`
Expected: exits 0, no new lint errors.

```bash
git add docs/PRIVACY_POLICY.md src/screens/PrivacyPolicyScreen.tsx
git commit -m "docs: disclose that meal photos leave the device when BYOK is enabled"
```

---

## Task 17: Developer docs and manual verification

**Files:**
- Modify: `docs/MODEL.md:1-6`

- [ ] **Step 1: Note the BYOK path in MODEL.md**

After the opening paragraph (lines 3-6), insert:

```markdown
This is the **default and the fallback**. A user can additionally supply their
own OpenAI / Gemini / Anthropic API key (see `src/ai/`), in which case meal
photos are analyzed by that provider instead — returning a portion estimate and
full nutrition rather than a bare label. Every AI failure falls back to the
on-device classifier described here, so this model is never optional.
```

- [ ] **Step 2: Run the full check**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all suites pass, typecheck exits 0, lint reports only the 7 pre-existing warnings.

- [ ] **Step 3: Manual device verification**

Build to a device (`npm run ios`) and confirm each of these. There is no automated coverage for any of them.

- [ ] No key configured: photo → on-device predictions exactly as before, no banner, no behavior change.
- [ ] OpenAI key: Test connection succeeds; Save enabled only after the test; analysis returns a named food with a sensible gram estimate; ConfirmFood prefills and the name is editable.
- [ ] Gemini key: same flow end to end.
- [ ] Anthropic key: same flow end to end — this is the one most likely to return fenced JSON, so confirm the parser handles it.
- [ ] Deliberately wrong key: banner reads "rejected your API key", and the on-device predictions still appear below it.
- [ ] Airplane mode mid-analysis: silent fallback to on-device, no error banner, no hang.
- [ ] A key on an account with no credit: banner reads "quota is exhausted", on-device results still shown.
- [ ] Log an AI meal, then check History and the Home rings: totals include it and the entry has no orphan food link.
- [ ] "Save as custom food" writes one row to My Foods with correct per-100 g values (log 200 g of a 400 kcal estimate; My Foods should read 200 kcal per 100 g).
- [ ] Remove key: analysis reverts to on-device immediately, and the Settings status row disappears.
- [ ] Sign out: reopen the AI screen and confirm no saved key remains.

- [ ] **Step 4: Commit**

```bash
git add docs/MODEL.md
git commit -m "docs: note the BYOK analysis path alongside the on-device model"
```

---

## Done

The feature is complete when every checkbox above is checked, `npm test && npm run typecheck && npm run lint` is clean, and the manual list in Task 17 passes on a real device with at least one real provider key.

Two follow-ups deliberately left out of scope, to raise only if the user asks:

- The hosted privacy policy at `evanoctave/evanoctave.github.io` needs the Task 16 wording before release.
- The App Store privacy questionnaire needs a data-collection answer covering photos sent to a third-party provider when BYOK is enabled.

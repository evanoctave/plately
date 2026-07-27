# Bring-Your-Own-Key AI Meal Analysis — Design

Date: 2026-07-26
Status: Approved, ready for implementation planning

## Problem

Meal photos are analyzed by an on-device Food-101 TFLite classifier
(`src/ml/recognizer.ts`). It returns a label from a fixed 101-class space, maps
it to a curated `FoodItem`, and hands the user off to `ConfirmFood` to guess the
portion size by hand.

Two limits follow from that design:

1. **Coverage.** Anything outside the 101 classes — a restaurant plate, a mixed
   bowl, a plate holding three different foods — has no correct answer
   available.
2. **Portion.** The model says *what*, never *how much*. The user supplies the
   grams, and that guess dominates the error in the logged entry.

Many users already pay for an AI provider with a vision-capable API. Letting
them point that model at their own meal photos removes both limits at no cost to
us and no new cost to them.

## Goals

- A user can save an OpenAI, Google Gemini, or Anthropic API key in Settings and
  verify it works before saving.
- With a key saved, meal analysis runs on their provider and returns a food
  name, an estimated portion in grams, and a full `Nutrition` estimate.
- The key is stored in the iOS Keychain, never leaves the device except in the
  request to the provider the user chose, and is never displayed after entry.
- Every failure path lands on a usable screen. The on-device model is the floor:
  BYOK can only improve the experience, never degrade it.

## Non-goals

- No proxying through our infrastructure. We never hold, transit, or log another
  person's API key.
- No custom base URLs or self-hosted endpoints in v1. Endpoints are compile-time
  constants.
- No subscription gate. BYOK is free to every user.
- No Meta support. Meta ships no first-party consumer vision API key.
- No persistence of AI-estimated foods into the catalog unless the user
  explicitly saves one.

## Decisions

| Decision | Choice | Reasoning |
|---|---|---|
| What the AI returns | Full nutrition estimate, not just a label | Portion estimation is the weak spot; a label alone doesn't fix it |
| How the estimate reaches the diary | Ad-hoc entry, no persistence | Avoids polluting My Foods and the Supabase sync set with one-off rows |
| Providers | OpenAI, Gemini, Anthropic | Covers effectively everyone who already pays for API access |
| Request origin | Direct from device | No key custody liability, no egress cost, no server to operate |
| Availability | Free, opt-in, AI-first when configured | Sidesteps App Store 3.1.1 risk from selling access to an external paid service |

## Architecture

A new `src/ai/` module, isolated the same way `src/ml/` isolates on-device
inference. Nothing outside `src/ai/providers/` knows any provider's wire format.

| File | Responsibility |
|---|---|
| `src/ai/types.ts` | `AiProvider`, `AiEstimate`, `AiErrorCode`, `AiError` |
| `src/ai/keyStore.ts` | `saveKey` / `getKey` / `clearKey` over `expo-secure-store` |
| `src/ai/prompt.ts` | System prompt, JSON contract, `parseEstimate()` validator |
| `src/ai/estimate.ts` | `estimateToFood()` — adapts an estimate to the app's per-100 g `FoodItem` |
| `src/ai/providers/errors.ts` | Shared HTTP status + body to `AiErrorCode` mapping |
| `src/ai/providers/openai.ts` | `analyze(base64, key)`, `testKey(key)` |
| `src/ai/providers/gemini.ts` | same interface |
| `src/ai/providers/anthropic.ts` | same interface |
| `src/ai/analyze.ts` | Facade: select provider, encode image, dispatch, validate, map errors, fall back |
| `src/state/useAiProvider.ts` | Zustand: selected provider, `keyVerifiedAt`, model override |
| `src/screens/AiProviderScreen.tsx` | Settings UI for the above |

`useAiProvider` persists to AsyncStorage like the other Zustand stores. **The API
key is not part of that store** — only the provider selection and a
`keyVerifiedAt` timestamp, which is what the Settings row renders.

### Types

```ts
export type AiProvider = 'openai' | 'gemini' | 'anthropic';

export interface AiEstimate {
  foodName: string;
  grams: number;
  /** Nutrition for the estimated portion, NOT per 100 g. */
  nutrition: Nutrition;
  /** Model's own 0–1 confidence, surfaced in ConfirmFood. */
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
```

`AiEstimate.nutrition` holds absolute values for the estimated portion, not
per-100 g. `ConfirmFood` divides when the user adjusts the grams.

### Provider interface

Each adapter exports exactly two functions, so `analyze.ts` treats them
interchangeably:

```ts
analyze(imageBase64: string, key: string, model: string): Promise<AiEstimate>;
testKey(key: string): Promise<void>;  // throws AiError on failure
```

Default models: `gpt-4o-mini` (OpenAI), `gemini-2.0-flash` (Gemini),
`claude-haiku-4-5-20251001` (Anthropic). Each is the cheapest vision-capable
model in its family. Users can override the model id in Settings.

Anthropic requires the `anthropic-dangerous-direct-browser-access: true` header
for non-server callers; this is documented and supported.

## Data flow

```
Camera
  └─> Analyze
        ├─ key configured?
        │    ├─ yes ─> resize 768px, JPEG q0.7, base64
        │    │          └─> provider.analyze()
        │    │                ├─ success ─> ConfirmFood { aiEstimate }
        │    │                └─ failure ─> on-device fallback + reason banner
        │    └─ no  ─> classifyImage()  (today's behavior, unchanged)
        └─> ConfirmFood ─> diary entry
```

### Navigation change

`ConfirmFood` currently requires `foodId: string`. It becomes a union so an
AI estimate can flow through without a catalog id:

```ts
ConfirmFood:
  | { foodId: string; photoUri?: string; source: EntrySource; suggestedGrams?: number }
  | { aiEstimate: AiEstimate; photoUri?: string; source: EntrySource }
```

`ConfirmFoodScreen` branches once at the top to resolve its nutrition source.
The rest of the screen — grams stepper, macro preview, add button — is unchanged,
because both branches produce the same `(nutrition, grams)` pair.

On the AI branch the screen additionally shows:

- The food name as editable text, since the model may misname a dish.
- An "AI estimate · <provider>" attribution row.
- A "Save as custom food" action writing to `db/customFoods` — opt-in only.
- A note that micronutrient values are model estimates, not USDA measurements.

### Prompt contract

The prompt requests the complete `Nutrition` shape — all six macros, all eight
micros, and water — for the portion visible in the photo:

```json
{
  "food_name": "Grilled chicken salad",
  "grams": 340,
  "confidence": 0.82,
  "nutrition": {
    "calories": 450, "protein": 35, "carbs": 12, "fat": 20,
    "fiber": 4, "sugar": 6,
    "sodium": 780, "potassium": 620, "calcium": 90, "iron": 2.1,
    "magnesium": 55, "vitaminA": 210, "vitaminC": 18, "vitaminD": 0.3,
    "water": 210
  }
}
```

`parseEstimate()` is deliberately forgiving, because model output is not a
contract we control. It strips markdown fences, coerces numeric strings, clamps
negatives to 0, and fills any missing nutrient with 0. It fails only when
`food_name` or `calories` is absent — everything else degrades to a partial but
usable estimate.

Where a provider supports structured output (OpenAI `response_format`, Gemini
`responseSchema`), the adapter uses it. The parser stays forgiving regardless,
since Anthropic has no equivalent and structured output still occasionally
drifts.

## Security

- **Storage:** `SecureStore.setItemAsync` with
  `keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY`. The key lives in the iOS
  Keychain, does not sync to iCloud, and does not survive a backup restored to a
  different device.
- **Never written to:** Zustand / AsyncStorage, the SQLite diary, the Supabase
  sync registry, logs, or crash reports. The key is read at call time and
  dropped when the request settles.
- **Never displayed:** after save the UI shows the last 4 characters only
  (`sk-…4f2a`). There is no reveal affordance.
- **Transport:** every endpoint is a compile-time `https://` constant inside its
  adapter, and each adapter's unit test asserts the exact URL string. There is
  no runtime scheme check, because no user-supplied string ever reaches the URL
  — unlike `MODEL_URL`, which is a configurable constant and so does get one.
- **No SSRF surface:** for the same reason. A user cannot redirect a key to an
  attacker-controlled host, since they never supply a host.
- **Teardown:** `clearKey()` runs on sign-out alongside the existing session
  teardown.
- **Disclosure:** the privacy policy gains a paragraph stating that with BYOK
  enabled, meal photos leave the device and are processed by the user's chosen
  provider under that provider's terms. This is also an App Store privacy
  nutrition-label item.

## Error handling

`analyze.ts` enforces a 30 s timeout via `AbortController` and retries exactly
once on `bad_response`, appending a stricter format reminder. Every path
terminates on a usable screen.

| Code | Trigger | User-facing behavior |
|---|---|---|
| `no_key` | No key saved | Normal on-device path, no message |
| `invalid_key` | 401 / 403 | "Key rejected by <provider>" + link to Settings, then on-device fallback |
| `quota` | 429, `insufficient_quota` | "Your <provider> quota is exhausted" + on-device fallback |
| `no_vision` | Model rejects image input | "This model can't read images" + suggested model id |
| `bad_response` | Unparseable after one retry | Silent on-device fallback |
| `network` | Timeout / offline | Silent on-device fallback |

Errors that the user can act on are surfaced. Errors they cannot act on fall back
quietly rather than interrupting the log-a-meal flow.

## Settings screen

`AiProviderScreen`, reachable from `SettingsScreen`:

1. Provider picker — OpenAI / Gemini / Anthropic.
2. Masked key input, `secureTextEntry`, no autocorrect, no autocapitalize.
3. Optional model-id override, prefilled with the provider default.
4. **Test connection** — a minimal 1-token *text* request, not an image, so
   verification costs approximately nothing. Reports the specific failure on
   error.
5. Save is enabled only after a successful test.
6. Status row once saved: provider, masked key, verification date.
7. Remove key.

## Testing

Pure logic is unit tested under the existing `__tests__` convention. Live network
calls are not tested.

- `src/ai/__tests__/prompt.test.ts` — parser against realistic payloads from each
  provider, plus markdown-fenced JSON, missing nutrients, string-typed numbers,
  negative values, and prose-wrapped output.
- `src/ai/__tests__/openai.test.ts`, `gemini.test.ts`, `anthropic.test.ts` —
  request-body construction and error-code mapping with `fetch` mocked.
- `src/ai/__tests__/keyStore.test.ts` — save/get/clear round-trip with
  `expo-secure-store` mocked, plus an explicit assertion that no key string ever
  reaches AsyncStorage.
- `src/ai/__tests__/analyze.test.ts` — fallback behavior: each `AiErrorCode`
  produces the expected outcome and never throws past the facade.

Manual device verification: real key per provider, one successful analysis each,
one deliberately revoked key, and airplane mode mid-request.

## Risks

| Risk | Mitigation |
|---|---|
| Users blame the app for wrong AI numbers | Attribution row names the provider; values are editable before logging |
| Photos leaving the device surprises a user | Opt-in only, stated at key entry and in the privacy policy |
| Provider API shapes change | Isolated to one adapter file each; parser is forgiving by design |
| App Store review questions BYOK | Free feature, no IAP linkage, no external purchase flow in-app |
| A user pastes a key with broad account scope | Documented in-screen: use a scoped or limited key where the provider supports it |

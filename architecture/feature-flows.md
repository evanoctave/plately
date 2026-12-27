# Feature and data flows

## One logging contract

Every meal path produces a `FoodItem` or an AI estimate, then reaches
`ConfirmFoodScreen`. User can adjust portion, inspect nutrients, optionally
favorite or save food, then `logEntry()` writes an `entries` record to SQLite
and increments diary revision.

```text
input route → food / estimate → ConfirmFoodScreen → nutritionForGrams
           → SQLite entries insert → useDiary revision bump
           → home/history/insights re-query local database
           → later optional cloud sync
```

## Photo: on-device classifier

```text
CameraScreen
  → expo-camera capture OR expo-image-picker library URI
  → AnalyzeScreen
  → recognizer.classifyImage(photoUri, 3)
  → local TFLite Food-101 predictions
  → user selects catalog match
  → ConfirmFoodScreen
  → SQLite entry { source: "photo", photoUri }
```

`src/ml/recognizer.ts` initializes `react-native-fast-tflite` model. It
downloads model once if not cached and loads image bytes for inference. App uses
Core ML delegate where available. Prediction labels are mapped to catalog
foods; unknown label sends user to search.

Model absence is not error state for diary. Screen offers one-time download or
manual search. Photos do not leave device on this path.

## Photo: bring your own AI key

```text
AiProviderScreen / onboarding
  → key form tests selected provider + model
  → key saved in SecureStore; provider/model saved in Zustand

AnalyzeScreen
  → analyzeMeal(photoUri)
  → reads key just-in-time
  → JPEG encodes image as base64
  → direct HTTPS call to OpenAI, Gemini, or Anthropic
  → validated structured meal estimate
  → ConfirmFoodScreen with per-food components
  → SQLite entry or entries
```

Provider adapters live in `src/ai/providers/`. They normalize response into
`AiEstimate`: name, grams, confidence, nutrition, and optional components.
`ConfirmFoodScreen` can re-portion components independently and sums scaled
nutrition. BYOK image goes directly from device to provider user chose; EvoEat
does not proxy it and cannot recover stored key.

If provider request rejects key, lacks quota, uses non-vision model, or fails
parsing/network, app falls back to local TFLite flow. Keys clear on account
sign-out or deletion to stop next device user spending prior user's key.

## Manual search, custom food, recipe

```text
SearchScreen → searchCatalog(query)
             → bundled matches + loaded custom-food matches
             → ConfirmFoodScreen → SQLite entry

AddCustomFoodScreen → custom_foods table → catalog refresh
RecipeBuilderScreen → recipe nutrition aggregation → custom_foods table
```

Custom-food and recipe definitions retain nutrition per 100 g. Logged entries
always take current portion snapshot, so later editing custom food does not
rewrite historic nutrition.

## Barcode

```text
BarcodeScanScreen → scanned UPC/EAN
                  → Open Food Facts GET
                  → map product nutrients to FoodItem per 100 g
                  → register transient catalog item
                  → ConfirmFoodScreen → SQLite entry
```

Barcode requests enforce numeric 6–14 digit input and use eight-second abort
timer. Unknown, malformed, or network-failed response stays in screen fallback
instead of breaking app. Scanned item need not persist in catalog because
entry stores nutrition snapshot.

## Water, goals, history, insights

- Water quick-add writes regular `entries` row with `source="water"` and water
  nutrient value.
- Goal calculator converts onboarding/body inputs into target calorie and macro
  preferences in `useSettings`.
- Home and day detail use `useDayLog(day)` to sum SQLite entry snapshots.
- Insights uses aggregate SQL in `src/db/stats.ts`, pure streak/stat helpers,
  and optional weight history.
- History queries distinct logged days, then per-day totals. CSV export reads
  complete diary via `src/utils/export.ts` and native share sheet.

## Plus features

`usePlus()` reads `plusActive` from settings. `PlusLock` prevents entry to
fasting, goal phases, coach, and meal planner without entitlement. Feature
tables remain local SQLite tables and flow through same optional sync engine.

## Account and sync

```text
email / Apple / Google auth
  → Supabase session restored or created
  → useAuth mirrors account info in useSettings
  → runSync()
  → local dirty rows + tombstones push
  → remote newer rows pull and merge
```

Sign-in does not replace normal logging. Local logging runs immediately before,
during, and after sync; background conflict handling resolves final row value.

# Data, state, and synchronization

## Storage tiers

| Tier | Contents | Durability | Owner |
| --- | --- | --- | --- |
| SQLite `plately.db` | diary, custom foods, favorites, weight, Plus feature data | device persistent | `src/db/` |
| AsyncStorage | settings, profile, visual preferences, account mirror, sync cursors | device persistent | `src/state/`, `src/sync/engine.ts` |
| SecureStore + encrypted AsyncStorage | Supabase session | device persistent | `src/auth/secureStorage.ts` |
| SecureStore | BYOK provider API keys | device-only, unavailable to iCloud backup | `src/ai/keyStore.ts` |
| Supabase Postgres | signed-in user's synced rows and tombstones | optional cloud copy | `src/sync/` |

## SQLite model

All feature modules open same `plately.db`; each lazily creates its own table.
Database uses WAL for diary table. No centralized migration runner exists;
schema additions are applied by `CREATE TABLE IF NOT EXISTS` and sync's
additive bookkeeping columns.

| Table | Primary key | Data purpose |
| --- | --- | --- |
| `entries` | `id` | food, water, photo/manual/search source, grams, photo URI, nutrition snapshot |
| `custom_foods` | `id` | user food definition and per-100 g nutrition |
| `favorites` | `foodId` | pinned food catalog ids |
| `weights` | `day` | daily weight in canonical kilograms |
| `fasting_sessions` | `id` | fast start/end, target hours |
| `plan_items` | `id` | future meal plan and nutrition snapshot |
| `goal_phases` | `id` | cut/maintain/bulk goal presets |

`entries` has calories, macros, fiber, sugar, water, and micronutrients on
every row. Entry stores snapshot at log time. `foodId` may be bundled-food,
custom-food, barcode product, or null for freeform/BYOK result.

## Catalog and nutrition representation

`src/data/foods.json` supplies bundled food records. `src/data/catalog.ts`
builds lookup index from bundled food and SQLite custom foods.

`FoodItem` nutrition is per 100 g. `src/utils/nutrition.ts` scales it into
portion nutrition before diary insert. This normalized input lets search,
barcode, on-device prediction, recipes, and AI estimates share one confirmation
and logging path.

## Zustand state

`useSettings` is persistent configuration source:

- goals, display units, accent, dark mode, alternate icon;
- onboarding answers and completion;
- account display mirror and Plus entitlement mirror;
- local reminder preferences.

Values store canonically in metric: kilogram for weight and milliliter for
water. Unit helpers convert only at UI boundary.

`useAiProvider` persists provider/model/verification timestamp but never key
material. `useDiaryRevision` is transient invalidation counter. `useFasting`
holds loaded fasting UI state. `useQuickAdd` derives favorites and recents from
SQLite whenever revision changes.

## Cloud sync contract

Sync is generic over seven tables: entries, weights, custom foods, favorites,
fasting sessions, plan items, and goal phases. `src/sync/registry.ts` defines
primary key and data columns once for each.

`initLocal()` adds `updated_at` and `dirty` columns, plus three SQLite
triggers per table:

```text
insert/update → stamp current epoch-ms timestamp + dirty=1
delete        → record { table_name, primary key, deleted_at } tombstone
remote apply  → applying guard prevents trigger echo
```

`runSync()` does this per table, only when Supabase client and signed-in user
exist:

1. Read dirty local rows; upsert them to Supabase with `user_id`,
   `updated_at`, and `deleted=false`.
2. Clear dirty flag only if row timestamp still matches pushed version.
3. Push local delete tombstones as `deleted=true`; remove local tombstone only
   after successful push.
4. Pull remote rows newer than per-user/per-table AsyncStorage cursor.
5. Apply rows under Last-Write-Wins; higher `updated_at` wins, remote wins an
   exact tie. Advance cursor to greatest received timestamp.

Sync starts after sign-in and whenever app foregrounds. A concurrent sync call
is ignored. Network errors fail current cycle without changing local diary;
later trigger retries.

## Identity boundary

Sync remote calls always scope by authenticated Supabase user id. Supabase
tables use `user_id` and Row Level Security. Sign-out clears account mirror
and all local sync cursors so next account begins with full pull rather than
another user's cursor.

Guest entries are local. First sync setup marks already-existing local rows
dirty, allowing them to upload when user signs in. A `photoUri` string can be
replicated with entry record, but image file itself remains device-local.

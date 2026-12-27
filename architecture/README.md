# EvoEat architecture

Code-backed guide to EvoEat runtime, modules, data, external services, and
failure paths. It describes current source, not product intent.

## System map

```text
                         ┌──────────────────────────────┐
                         │        React Native UI        │
                         │ screens, components, navigator│
                         └──────────────┬───────────────┘
                                        │
              ┌─────────────────────────┼─────────────────────────┐
              │                         │                         │
              v                         v                         v
     ┌──────────────────┐      ┌──────────────────┐      ┌──────────────────┐
     │ Zustand +         │      │ Domain modules   │      │ Device services  │
     │ AsyncStorage      │      │ data, ML, utils  │      │ camera, keychain │
     └─────────┬────────┘      └─────────┬────────┘      └──────────────────┘
               │                         │
               └────────────┬────────────┘
                            v
                   ┌──────────────────┐
                   │ SQLite           │
                   │ local source     │
                   │ of truth         │
                   └───────┬──────────┘
                           │ signed in + online only
             ┌─────────────┼────────────────┐
             v             v                v
       Supabase Auth   Supabase Postgres  RevenueCat
       session + OAuth  optional LWW sync  EvoEat+ status

          Optional direct calls from device
          ├─ Open Food Facts: barcode lookup
          ├─ GitHub release: one-time TFLite model download
          └─ OpenAI / Gemini / Anthropic: user-selected BYOK photo analysis
```

No custom application server exists. EvoEat works as local-only guest app when
Supabase and RevenueCat values are absent.

## Stack

| Concern | Technology | Primary location |
| --- | --- | --- |
| Runtime | Expo SDK 52, React Native 0.76, TypeScript | `App.tsx`, `app.json` |
| Navigation | React Navigation native stack + bottom tabs | `src/navigation/` |
| UI | React Native, Expo Image, Reanimated, SVG, Ionicons | `src/screens/`, `src/components/`, `src/theme/` |
| Client state | Zustand, persisted through AsyncStorage | `src/state/` |
| Local data | `expo-sqlite` / SQLite | `src/db/` |
| Food data | Bundled USDA-derived catalog + custom foods | `src/data/` |
| On-device recognition | TensorFlow Lite via `react-native-fast-tflite` | `src/ml/` |
| Optional AI | Direct provider adapters; user API key | `src/ai/` |
| Auth and cloud sync | Supabase Auth, Postgres, Edge Function | `src/auth/`, `src/sync/`, `supabase/` |
| Subscriptions | RevenueCat / StoreKit | `src/iap/` |
| Reminders | `expo-notifications`, local schedules only | `src/notifications/` |
| Credentials | Expo SecureStore; encrypted AsyncStorage for auth session | `src/auth/secureStorage.ts`, `src/ai/keyStore.ts` |

## Directory guide

```text
App.tsx                   app root; startup gates and service bootstrap
src/bootstrap.ts          auth, purchases, reminders, foreground sync
src/screens/              route-level user interfaces
src/components/           reusable visual controls and charts
src/navigation/           root stack, tabs, typed route parameters
src/state/                persisted preferences and small UI stores
src/db/                   SQLite tables and query helpers
src/data/                 nutrition models, food catalog, barcode mapper
src/ml/                   local Food-101 classification
src/ai/                   BYOK vision providers and key configuration
src/auth/                 Supabase client, actions, encrypted session store
src/sync/                 generic SQLite ↔ Supabase replication
src/iap/                  RevenueCat entitlement and purchase actions
src/notifications/        local permission and schedule logic
src/utils/                pure nutrition, goals, date, export, stats helpers
supabase/                 database migration; RLS and account deletion setup
```

## Reading order

1. [App lifecycle](app-lifecycle.md) — cold start, navigation, UI boundaries.
2. [Data and state](data-and-state.md) — durable data, in-memory state,
   synchronization contract.
3. [Feature flows](feature-flows.md) — how user actions become diary data.
4. [Services and security](services-and-security.md) — third parties,
   credentials, privacy, offline behavior.

## Core rules

- SQLite accepts user data first. Network failure never blocks logging.
- Diary rows store nutrition snapshot. Later catalog changes do not rewrite
  history.
- Supabase, RevenueCat, and reminders degrade to no-op when unconfigured.
- AI keys remain on device. BYOK photos go directly to chosen provider.
- Sync replicates rows and local `photoUri` strings; it does not upload image
  files.

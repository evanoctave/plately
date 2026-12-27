# Services, configuration, and security

## Configuration boundary

`.env` holds deployment values and must not enter Git. `app.config.js` loads it
at build time and writes values into `expo.extra`; `src/config/env.ts` reads
them at runtime.

| Value | Enables | Missing value behavior |
| --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | account auth and cloud sync | Supabase client is `null`; guest/local mode remains usable |
| `REVENUECAT_IOS_KEY` | real EvoEat+ offerings and purchases | purchases setup is no-op; Plus unavailable in build |

App configuration remains named EvoEat. Historical `plately` slug, bundle id,
URL scheme, local database filename, and persistence keys remain stable
technical identifiers to avoid breaking existing installs and OAuth setup.

## Supabase auth

`src/auth/client.ts` creates one client only when both Supabase values exist.
It uses PKCE, token auto-refresh, and `LargeSecureStore` persistence.

Supabase sessions exceed SecureStore size limit, so `LargeSecureStore` stores:

```text
SecureStore: random AES-256 key per storage key
AsyncStorage: AES-CTR ciphertext of session
```

Keychain loss yields failed session restore and normal re-authentication; it
does not reveal plaintext token. Email/password, Apple identity-token exchange,
and Google PKCE browser flow return screen-friendly `{ error }` outcomes.

Account deletion calls authenticated Supabase `delete-account` Edge Function.
On success client signs out, clears provider AI keys/configuration, and UI
clears diary entries on device.

## Cloud sync and privacy

Supabase receives only rows registered in `src/sync/registry.ts`. Every remote
row carries user id; database migration applies Row Level Security so owner can
access only own rows. Client ships anon key, never Supabase service-role key.

No photo binary upload implementation exists. `photoUri` is included in entry
sync data, so cloud may receive device-local URI string; another device cannot
use it as photo file.

## AI paths

### Local recognition

TFLite Food-101 classification executes on device. Model asset downloads from
configured GitHub release once and then cache serves future use. No meal photo
network request occurs.

### BYOK recognition

API key is stored with SecureStore accessibility
`WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Provider/model selection in AsyncStorage has
no secret. Before request app reads key, JPEG/base64 encodes photo, then calls
selected OpenAI, Gemini, or Anthropic adapter directly. Timeout and response
validation prevent a malformed result from entering diary flow.

User owns account, billing, and privacy relationship with selected provider.
This path sends meal photo externally; on-device classifier does not.

## Purchases

`src/iap/purchases.ts` configures RevenueCat with iOS key. `CustomerInfo`
entitlement `plus` is authoritative. App mirrors active entitlement into
`useSettings.plusActive` for immediate UI gating. Purchase and restore refetch
customer info. No card data flows through EvoEat code; native Apple purchase
sheet handles payment.

## Notifications

`src/notifications/notifications.ts` requests permission only when reminders
enabled. `schedule.ts` computes meal, water, and streak schedule from saved
preferences; app cancels and replaces local schedules when settings change.
There is no push provider or remote notification server.

## External network map

| Endpoint type | Trigger | Data sent | Offline result |
| --- | --- | --- | --- |
| Supabase Auth | signup, sign-in, token refresh | credentials/token | guest mode remains possible |
| Supabase Postgres | signed-in sync | registered user rows/tombstones | dirty local rows wait for retry |
| Supabase Edge Function | account deletion | session authorization | account remains until successful retry |
| RevenueCat | app start, purchase, restore | entitlement/customer SDK data | Plus cannot update/purchase |
| GitHub model release | model first use/download | model request | manual search fallback |
| Open Food Facts | barcode lookup | barcode + user agent | barcode result unavailable |
| AI provider BYOK | selected photo analysis | photo + user API key | on-device model fallback |

## Safety properties and limits

- Food values are estimates, not medical advice or device output.
- Local-first storage prevents network outage from losing new meal logs.
- LWW sync can discard one simultaneous edit when timestamps differ; user sees
  converged latest timestamp, not field-level merge.
- SQLite hard delete is used by feature code. Sync triggers preserve remote
  delete propagation through local tombstones.
- Tests cover pure auth storage, AI parsers/state, nutrition, goals, sync
  merge, notifications, barcode mapping, CSV, achievements, and statistics.

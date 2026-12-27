# App lifecycle and UI

## Startup

`App.tsx` starts three parallel tracks:

1. Loads Space Grotesk and JetBrains Mono fonts.
2. Hydrates persisted `useSettings` state from AsyncStorage.
3. Starts non-blocking warmups: TFLite model load, custom-food catalog load,
   and `bootstrapServices()`.

App renders a spinner until fonts and settings hydration finish. Non-blocking
work may fail without blocking use of app.

```text
native launch
  → App.tsx
  → fonts + persisted settings ready
  → ThemeProvider + RootNavigator
  → onboarding stack OR main tabs

background tasks
  → model cache/load
  → custom-food catalog refresh
  → auth session listener
  → RevenueCat entitlement refresh
  → local reminder application
  → foreground sync listener
```

`src/bootstrap.ts` registers sync on return to foreground. It removes listener
when root effect unmounts.

## Navigation

`src/navigation/RootNavigator.tsx` owns one native stack. Before
`onboardingComplete`, onboarding routes mount. After completion, four tabs
form main shell:

| Tab | Screen | Responsibility |
| --- | --- | --- |
| Today | `HomeScreen` | diary, totals, water, quick add, logging entry points |
| Insights | `InsightsScreen` | trends, averages, streaks, goal progress |
| History | `HistoryScreen` | logged-day list and day detail |
| Settings | `SettingsScreen` | preferences, services, export, data controls |

Stack routes handle focused workflows: onboarding, auth, camera, barcode,
analysis, food confirmation, search, custom foods, goal calculator, fasting,
goal phases, coach, meal planning, subscription, policy, and terms. Typed
route parameters live in `src/navigation/types.ts`.

## UI ownership boundaries

- **Screens** coordinate user actions and navigation. They call domain helpers
  and stores; they do not call Supabase directly.
- **Components** display data or encapsulate UI interaction: charts, rings,
  macro bars, quick add, food rows, and Plus gating.
- **Theme** derives palettes from persistent dark mode and accent choices.
  `ThemeProvider` is source for visual colors; `useSettings` owns choices.
- **Domain modules** own persistence, nutrition math, external calls, and
  synchronization. They do not depend on individual screen layout.

## Onboarding and access

Onboarding collects optional profile and goal inputs, saves them in
`useSettings`, then marks `onboardingComplete`. Account signup/sign-in is
optional. Guest path reaches same tab shell without Supabase session.

Auth screen is available during onboarding and later as modal from Settings.
When configured, supported methods are email/password, Sign in with Apple,
and Google OAuth with PKCE callback validation.

## UI refresh model

Diary data is not cached in large global store. `src/state/useDiary.ts` owns
only revision counter. A write to SQLite calls `bump()`. `useDayLog()` and
other subscribers see revision change and re-query SQLite. This keeps UI
consistent without duplicating diary rows in memory.

Fasting differs: `useFasting` holds active and recent sessions after SQLite
load, then refreshes state after mutations. Settings and AI-provider selection
persist directly with Zustand's AsyncStorage middleware.

## Failure behavior

- Missing camera permission: camera screen offers permission request, library
  picker, or cancel.
- Model unavailable: analysis screen offers model download or manual search.
- BYOK analysis failure: actionable key/quota/model messages display when
  available; flow falls back to on-device classifier.
- Missing cloud credentials: auth, sync, and purchases disable rather than
  blocking local tracker.
- Offline: logging, local search, custom foods, insights, and local reminders
  continue. Network-dependent operations return their own fallback state.

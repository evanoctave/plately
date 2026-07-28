# App Review Account & Onboarding API Key — Design

Date: 2026-07-28
Status: Approved, ready for implementation planning

## Problem

Two unrelated symptoms, one submission.

1. **App Review returned the build asking for a demo username and password.**
   The app has a guest path (`AuthScreen` → "Skip — use without an account"), so
   an account is not required to use it. The reviewer still needs credentials to
   exercise the signed-in half: cloud sync, account deletion, and the settings
   rows that only appear with a session. Nothing in the repo or the submission
   metadata supplies them.

2. **BYOK key entry is buried.** `AiProviderScreen` is reachable only from
   Settings, after onboarding is already complete. A new user finishes the
   fourteen-question onboarding flow, lands on Home, and never learns that
   pointing their own API key at the app replaces the on-device classifier with
   a far better one. The feature's discovery rate is effectively zero.

## Goals

- An App Review reviewer can sign in with working credentials and reach every
  account-gated surface.
- The submission's Review Notes state plainly that onboarding is skippable and
  that AI analysis is optional, so a reviewer never reports being blocked.
- A new user is offered API key setup during onboarding, in the same visual
  language as the rest of the flow.
- Skipping that step is unmistakable and costs nothing — the on-device model
  remains the default.
- Key handling is byte-for-byte the same code as the Settings screen. Two entry
  points, one implementation.

## Non-goals

- No in-app demo mode, hardcoded credential check, or seeded fake diary. A
  credential comparison shipped in production code is its own review risk and
  its own security liability.
- No change to how keys are stored, transmitted, or cleared. `ai/keyStore` and
  `useAiProvider` are untouched.
- No new providers, models, or endpoints.
- No redesign of `AiProviderScreen`'s copy, ordering, or affordances beyond what
  extraction requires.

## Decisions

| Decision | Choice | Reasoning |
|---|---|---|
| Demo account | Real Supabase account, credentials in Review Notes | Apple needs working creds, not a special build. A backdoor invites a 2.3.1 hidden-features rejection |
| Account creation | One-shot script using the anon key | Reproducible if the account is ever lost; no service-role key in the repo |
| Key step placement | Between `referral` and `notifications` | `notifications` stays the closing permission-priming step and `finish()` is untouched |
| Shared code | Hook + presentational fields | Onboarding's footer owns its buttons; a monolithic form component could not be driven from outside |
| Skip affordance | Full-width secondary button | A reviewer scanning for an exit must find one without reading |

## Architecture

### Part 1 — Review account (no app code)

`scripts/create-review-account.mjs`

Invoked as `node scripts/create-review-account.mjs <email> [password]`. Reads
`SUPABASE_URL` and `SUPABASE_ANON_KEY` from `.env`, calls `supabase.auth.signUp`
with that address, and prints the email and password for pasting into App Store
Connect. The email is required rather than defaulted, because the operator's
mail domain is not knowable from the repo. When the password is omitted the
script generates a 20-character random one. Exits non-zero with a readable
message when the env vars are missing or the address is already registered.

The script does not confirm the email — the anon key cannot. If the project has
email confirmations enabled, the operator confirms the user once in the Supabase
dashboard. The script says so in its output rather than failing silently later.

`docs/APP_STORE_SUBMISSION.md`

The existing "Demo" bullet in §5 is replaced by a **Review Notes** subsection
containing a copy-paste block for App Store Connect:

- the demo credentials,
- that onboarding questions are skippable and no account is required,
- that AI photo analysis is an optional bring-your-own-key feature, billed by
  the user's own provider, and that the app falls back to an on-device model
  when no key is present,
- that IAP runs in the sandbox automatically.

### Part 2 — Onboarding key step

Jest here runs `testEnvironment: node`, matches only `**/__tests__/**/*.test.ts`,
and has no React renderer installed. So the shared logic splits in two: a
React-free module that holds every rule and gets tested, and a hook that only
binds it to React and gets none.

**`src/ai/keyForm.ts`** — the reducer (`KeyFormState`, `KeyFormAction`,
`initialKeyFormState`, `keyFormReducer`, `isCustomModel`), the error copy
(`messageFor`, moved out of `AiProviderScreen`), and the two async edges
(`verifyKey`, `persistKey`).

**`src/ai/useAiKeyForm.ts`** — a `useReducer` binding exposing everything
`AiProviderScreen` currently keeps in local state:

```
provider, model, apiKey, testing, verified, error, customModel
setApiKey, pickProvider, pickModel, test(), save(), clearEntry()
```

Behavioral contract, carried over unchanged from the current screen:

- `pickProvider` resets model to that provider's default, clears the key, and
  drops both `verified` and `error`. A verification proves one key against one
  provider; changing either invalidates it.
- Editing the key or the model clears `verified`.
- `test()` races `adapterFor(provider).testKey` against a 15s timeout and maps
  failures through the existing `messageFor` error copy.
- `save()` writes via `saveKey` + `setConfigured`, then clears the in-memory key
  and the verified flag.
- `save()` is only meaningful after a successful `test()`. Callers gate their
  button on `verified`.

**`src/components/AiKeyFields.tsx`** — presentational. Provider chips, the key
input, the model list with the "Other model" escape hatch, provider-specific
help text, and the error/verified lines. Takes the hook's return value as props.
No buttons: the two consumers place those differently.

**`src/screens/AiProviderScreen.tsx`** — keeps its intro copy, the saved-key
status card, the Remove button, and the footnote. Its form body becomes
`<AiKeyFields {...form} />` plus its existing Test and Save buttons.

**`src/screens/OnboardingFlowScreen.tsx`** — `'ai'` joins `StepId` and `STEPS`
between `'referral'` and `'notifications'`. The step renders a `Question`
titled around sharper photo analysis, with subtitle copy naming the free
on-device fallback, wrapping `<AiKeyFields />`.

The footer becomes step-aware. On every other step it is the single Continue
CTA it is today. On `'ai'` it is:

- primary — `Test connection` while unverified, `Save & continue` once verified,
  showing the hook's `testing` spinner;
- secondary, full width — `Skip — use the free on-device model`, which advances
  without touching the keystore.

Advancing off the step with a verified key calls `save()` first. Advancing any
other way calls nothing. `canContinue` is irrelevant on this step because the
step is never blocking.

## Data flow

Unchanged in both directions:

```
AiKeyFields ─▶ useAiKeyForm ─▶ ai/keyStore.saveKey  ─▶ iOS Keychain
                            └▶ useAiProvider.setConfigured ─▶ AsyncStorage
```

Because onboarding writes through the same pair, the existing sign-out and
account-deletion key clearing (commit 13f8c7b) covers keys added during
onboarding with no change.

## Error handling

- **Key rejected / no quota / unreachable / bad model id** — the hook's `error`
  string renders inline, exactly as it does in Settings today. The onboarding
  step stays on screen; the skip button is still there.
- **Verification hangs** — the 15s timeout rejects with the existing
  `AiError('network')`.
- **User skips** — no keystore write, no provider record. `analyze` continues to
  route to the on-device model.
- **Review script, missing env** — prints which variable is absent and exits 1.
- **Review script, address already registered** — reports it and exits 1 rather
  than pretending to have created something.

## Testing

New: `src/ai/__tests__/keyForm.test.ts`

- switching provider clears the key, resets the model to that provider's
  default, and drops `verified`
- editing the key or the model after a successful test drops `verified`
- `messageFor` maps each `AiErrorCode` to its own copy and passes an HTTP body
  through untouched
- `verifyKey` trims the key and substitutes the provider default for a blank
  model
- `verifyKey` rejects with `AiError('network')` when the provider never answers
- `persistKey` calls `saveKey` then `setConfigured` with the provider/model pair

The hook and both `.tsx` files get no unit tests — they hold no rules, and the
Jest config reaches neither.

Regression: the existing `src/ai/__tests__/useAiProvider.test.ts` and
`keyStore.test.ts` must pass untouched — they define the contract the extraction
has to preserve.

Manual, on device: run onboarding end to end, skip the key step, confirm Home is
reachable and photo analysis uses the on-device model. Repeat, entering a real
key, and confirm Settings shows it saved with the masked value.

## Out of scope for this change

Whether the previous rejection had a cause beyond the missing demo account. If
Apple's message named anything else, that is a separate fix.

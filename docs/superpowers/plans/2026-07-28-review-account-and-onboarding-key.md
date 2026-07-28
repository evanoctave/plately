# App Review Account & Onboarding API Key — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give App Review working demo credentials, and offer BYOK API key setup as a skippable step inside onboarding instead of hiding it in Settings.

**Architecture:** A one-shot Node script creates a real Supabase account and the submission doc gains a copy-paste Review Notes block — no app code. Separately, the key-entry logic inside `AiProviderScreen` is extracted into a React-free reducer (`src/ai/keyForm.ts`), a thin hook (`src/ai/useAiKeyForm.ts`), and a presentational component (`src/components/AiKeyFields.tsx`); Settings and a new onboarding step both consume them.

**Tech Stack:** Expo 52 / React Native 0.76, TypeScript, zustand, expo-secure-store, Jest 29 (`testEnvironment: node`, `testMatch: **/__tests__/**/*.test.ts`).

**Critical constraint:** The Jest config only matches `.ts` files and runs in a `node` environment with no React testing library installed. **Do not write tests for `.tsx` files or for React hooks.** All logic that needs test coverage must live in plain `.ts` modules. This is why the reducer is split out from the hook.

---

## File Structure

| File | Responsibility |
|---|---|
| Create `scripts/create-review-account.mjs` | Operator script: signs up the review account via the Supabase anon key, prints credentials |
| Modify `package.json` | Add the `create-review-account` npm script |
| Modify `docs/APP_STORE_SUBMISSION.md:74-77` | Replace the "Demo" bullet with a Review Notes block |
| Create `src/ai/keyForm.ts` | React-free state machine + `messageFor`, `verifyKey`, `persistKey`. All the testable logic |
| Create `src/ai/__tests__/keyForm.test.ts` | Covers the reducer and both async helpers |
| Create `src/ai/useAiKeyForm.ts` | Thin `useReducer` wrapper. No logic of its own |
| Create `src/components/AiKeyFields.tsx` | Presentational: provider chips, key input, model list, help/error text. No buttons |
| Modify `src/screens/AiProviderScreen.tsx` | Keeps intro copy, saved-key card, Remove, footnote. Form body becomes `<AiKeyFields />` |
| Modify `src/screens/OnboardingFlowScreen.tsx` | New `'ai'` step and a step-aware footer |

---

## Task 1: Review account script

**Files:**
- Create: `scripts/create-review-account.mjs`
- Modify: `package.json`

No test. This is a one-shot operator script that talks to a live Supabase project; a unit test would only assert that the Supabase SDK was called, which is not worth the mock.

- [ ] **Step 1: Write the script**

Create `scripts/create-review-account.mjs`:

```js
#!/usr/bin/env node
// =============================================================================
// create-review-account — Makes the account App Review signs in with
// =============================================================================
// Apple requires working demo credentials for any app with a sign-in screen.
// This creates a real Supabase user with the anon key (the same path the app
// itself uses), so there is no demo-mode branch shipped in the app binary.
//
//   node scripts/create-review-account.mjs appreview@yourdomain.com
//
// Paste the printed credentials into App Store Connect -> App Review
// Information. See docs/APP_STORE_SUBMISSION.md.

import { randomBytes } from 'node:crypto';

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const [email, providedPassword] = process.argv.slice(2);

if (!email) {
  console.error('Usage: node scripts/create-review-account.mjs <email> [password]');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

for (const [name, value] of [['SUPABASE_URL', url], ['SUPABASE_ANON_KEY', anonKey]]) {
  if (!value) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

const password = providedPassword ?? randomBytes(15).toString('base64url');

const supabase = createClient(url, anonKey);
const { data, error } = await supabase.auth.signUp({ email, password });

if (error) {
  console.error(`Sign-up failed: ${error.message}`);
  process.exit(1);
}

// Supabase deliberately returns a success shape for an address that already
// exists, to avoid leaking which emails are registered. An empty identities
// array is the tell.
if (data.user && data.user.identities && data.user.identities.length === 0) {
  console.error(`${email} is already registered. Use a different address, or reset`);
  console.error('its password in the Supabase dashboard (Authentication -> Users).');
  process.exit(1);
}

console.log('App Store review account created.\n');
console.log(`  Email:    ${email}`);
console.log(`  Password: ${password}\n`);

if (!data.session) {
  console.log('This project has email confirmation enabled, so the account is not');
  console.log('usable yet. Confirm the user in the Supabase dashboard');
  console.log('(Authentication -> Users -> ... -> Confirm email) before submitting,');
  console.log('or the reviewer will not be able to sign in.');
}
```

- [ ] **Step 2: Add the npm script**

In `package.json`, inside `"scripts"`, after the `"fetch-model"` line:

```json
    "fetch-model": "node scripts/fetch-model.mjs",
    "create-review-account": "node scripts/create-review-account.mjs",
```

- [ ] **Step 3: Verify the usage guard**

Run: `node scripts/create-review-account.mjs`
Expected: prints `Usage: node scripts/create-review-account.mjs <email> [password]` and exits 1.

Check the exit code with `echo $?` — expected `1`.

Do **not** run it with a real address during implementation. Creating the account is the operator's step, documented in Task 2.

- [ ] **Step 4: Commit**

```bash
git add scripts/create-review-account.mjs package.json
git commit -m "chore: add a script that creates the App Review account"
```

---

## Task 2: Review Notes in the submission guide

**Files:**
- Modify: `docs/APP_STORE_SUBMISSION.md:74-77`

- [ ] **Step 1: Replace the Demo bullet**

Find this bullet at the end of §5 and delete it entirely:

```markdown
- **Demo**: the app is fully functional offline and account-free, so a demo
  account is not strictly required — note this in "Review Notes." If you ship
  cloud sync and want the reviewer to exercise it, provide a test account and
  steps. For IAP, the reviewer uses the sandbox automatically.
```

Replace it with:

```markdown
- **Demo account**: required. App Review returned an earlier build asking for
  one, because the app presents a sign-in screen even though it can be used
  without an account. Create it once:

  ```bash
  npm run create-review-account -- appreview@yourdomain.com
  ```

  The script prints an email and password. If your Supabase project has email
  confirmation enabled it will say so — confirm the user in the dashboard
  (Authentication → Users) before submitting, or the reviewer cannot sign in.

## 5a. Review Notes

Paste this into App Store Connect → App Review Information → Notes, filling in
the credentials the script printed:

```text
DEMO ACCOUNT
  Email:    <paste>
  Password: <paste>

SIGNING IN
  Launch the app, tap Get Started, and answer or skip through the setup
  questions. On the final "Save your progress" screen, tick the Terms
  checkbox, tap "Continue with email", and enter the credentials above.

NO ACCOUNT IS REQUIRED
  The same screen offers "Skip — use without an account". Every core feature
  — food logging, barcode scanning, photo analysis, insights, fasting — works
  fully offline with no account. An account only adds cloud sync across
  devices.

AI PHOTO ANALYSIS IS OPTIONAL
  During setup the app offers to connect your own OpenAI, Google Gemini, or
  Anthropic API key. This is bring-your-own-key: the user's key is stored in
  the device keychain, photos go directly from the device to the provider the
  user chose, and we never hold or proxy the key. Any billing is between the
  user and that provider. This step has a "Skip — use the free on-device
  model" button. With no key, meal photos are analyzed by an on-device
  Core ML/TFLite classifier at no cost. The demo account has no API key
  configured, which is the normal default state.

IN-APP PURCHASES
  EvoEat+ subscriptions run against the StoreKit sandbox automatically for
  review builds. The paywall exposes Restore Purchases. The core tracker is
  free; Plus adds meal planning, goal phases, and sync.
```
```

- [ ] **Step 2: Verify the doc renders**

Run: `grep -n "Review Notes" docs/APP_STORE_SUBMISSION.md`
Expected: one hit for the `## 5a. Review Notes` heading.

- [ ] **Step 3: Commit**

```bash
git add docs/APP_STORE_SUBMISSION.md
git commit -m "docs: supply App Review with demo credentials and notes"
```

---

## Task 3: The key-form reducer

**Files:**
- Create: `src/ai/keyForm.ts`
- Test: `src/ai/__tests__/keyForm.test.ts`

This task moves logic that currently lives inline in `src/screens/AiProviderScreen.tsx` (local `useState` calls, the `messageFor` helper at lines 54-67, and the `withTimeout` helper at lines 42-52) into a React-free module. Task 7 deletes the originals.

- [ ] **Step 1: Write the failing test**

Create `src/ai/__tests__/keyForm.test.ts`:

```ts
import { adapterFor } from '../analyze';
import {
  initialKeyFormState,
  isCustomModel,
  keyFormReducer,
  messageFor,
  persistKey,
  verifyKey,
  type KeyFormState,
} from '../keyForm';
import { saveKey } from '../keyStore';
import { AiError } from '../types';
import { useAiProvider } from '../../state/useAiProvider';

// useAiProvider persists through AsyncStorage, whose native module is absent here.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

// analyze.ts pulls in the image pipeline just to hand back an adapter.
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => ({ deleteAsync: jest.fn() }));
jest.mock('../keyStore', () => ({ saveKey: jest.fn() }));
jest.mock('../providers/openai', () => ({ openai: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/gemini', () => ({ gemini: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/anthropic', () => ({ anthropic: { analyze: jest.fn(), testKey: jest.fn() } }));

const mockSaveKey = jest.mocked(saveKey);
const mockTestKey = jest.mocked(adapterFor('openai').testKey);

const VERIFIED: KeyFormState = {
  provider: 'openai',
  model: 'gpt-4o-mini',
  apiKey: 'sk-live-abcd',
  testing: false,
  verified: true,
  error: null,
};

describe('initialKeyFormState', () => {
  it('defaults to OpenAI and its cheapest model when nothing is saved', () => {
    expect(initialKeyFormState(null, null)).toEqual({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: '',
      testing: false,
      verified: false,
      error: null,
    });
  });

  it('starts from the saved provider and model', () => {
    const s = initialKeyFormState('anthropic', 'claude-sonnet-4-6');
    expect(s.provider).toBe('anthropic');
    expect(s.model).toBe('claude-sonnet-4-6');
  });

  it('falls back to the provider default when only the provider is saved', () => {
    expect(initialKeyFormState('gemini', null).model).toBe('gemini-2.0-flash');
  });
});

describe('keyFormReducer', () => {
  it('pickProvider resets the model, drops the key, and invalidates verification', () => {
    const next = keyFormReducer(VERIFIED, { type: 'pickProvider', provider: 'gemini' });
    expect(next.provider).toBe('gemini');
    expect(next.model).toBe('gemini-2.0-flash');
    expect(next.apiKey).toBe('');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
  });

  it('pickModel invalidates verification but keeps the key', () => {
    const next = keyFormReducer(VERIFIED, { type: 'pickModel', model: 'gpt-4o' });
    expect(next.model).toBe('gpt-4o');
    expect(next.apiKey).toBe('sk-live-abcd');
    expect(next.verified).toBe(false);
  });

  it('setApiKey invalidates verification and clears the error', () => {
    const errored = { ...VERIFIED, verified: false, error: 'That key was rejected.' };
    const next = keyFormReducer(errored, { type: 'setApiKey', apiKey: 'sk-live-efgh' });
    expect(next.apiKey).toBe('sk-live-efgh');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
  });

  it('testStart clears the previous error', () => {
    const errored = { ...VERIFIED, verified: false, error: 'Could not reach the provider.' };
    const next = keyFormReducer(errored, { type: 'testStart' });
    expect(next.testing).toBe(true);
    expect(next.error).toBeNull();
  });

  it('testOk verifies and stops the spinner', () => {
    const testing = { ...VERIFIED, testing: true, verified: false };
    expect(keyFormReducer(testing, { type: 'testOk' })).toMatchObject({
      testing: false, verified: true, error: null,
    });
  });

  it('testFail records the message and leaves the form unverified', () => {
    const testing = { ...VERIFIED, testing: true, verified: false };
    expect(keyFormReducer(testing, { type: 'testFail', error: 'nope' })).toMatchObject({
      testing: false, verified: false, error: 'nope',
    });
  });

  it('clearEntry wipes the key out of memory', () => {
    const next = keyFormReducer(VERIFIED, { type: 'clearEntry' });
    expect(next.apiKey).toBe('');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
    expect(next.provider).toBe('openai');
  });
});

describe('isCustomModel', () => {
  it('is false for a model the list offers', () => {
    expect(isCustomModel('openai', 'gpt-4o')).toBe(false);
  });

  it('is true for a typed id', () => {
    expect(isCustomModel('openai', 'gpt-5-turbo-experimental')).toBe(true);
  });

  it('is true for the empty string the "Other model" row lands on', () => {
    expect(isCustomModel('gemini', '')).toBe(true);
  });
});

describe('messageFor', () => {
  it('names a rejected key', () => {
    expect(messageFor(new AiError('invalid_key'))).toMatch(/rejected/i);
  });

  it('distinguishes an exhausted account from a bad key', () => {
    expect(messageFor(new AiError('quota'))).toMatch(/quota or credit/i);
  });

  it('blames the model id, not the key, for no_vision', () => {
    expect(messageFor(new AiError('no_vision'))).toMatch(/model id/i);
  });

  it('passes an HTTP body through, since the provider says more than we can', () => {
    expect(messageFor(new AiError('bad_response', 'HTTP 418 teapot'))).toContain('HTTP 418 teapot');
  });

  it('falls back to a generic retry for a non-AiError', () => {
    expect(messageFor(new TypeError('boom'))).toBe('Could not verify the key. Try again.');
  });
});

describe('verifyKey', () => {
  beforeEach(() => {
    mockTestKey.mockReset();
  });

  it('resolves when the adapter accepts the key', async () => {
    mockTestKey.mockResolvedValue(undefined);
    await expect(verifyKey('openai', 'gpt-4o-mini', '  sk-live-abcd  ')).resolves.toBeUndefined();
    expect(mockTestKey).toHaveBeenCalledWith('sk-live-abcd', 'gpt-4o-mini');
  });

  it('substitutes the provider default for a blank model', async () => {
    mockTestKey.mockResolvedValue(undefined);
    await verifyKey('openai', '   ', 'sk-live-abcd');
    expect(mockTestKey).toHaveBeenCalledWith('sk-live-abcd', 'gpt-4o-mini');
  });

  it('rejects as a network error when the provider never answers', async () => {
    jest.useFakeTimers();
    mockTestKey.mockImplementation(() => new Promise(() => {}));

    const pending = verifyKey('openai', 'gpt-4o-mini', 'sk-live-abcd');
    const assertion = expect(pending).rejects.toMatchObject({ code: 'network' });
    jest.advanceTimersByTime(15_000);
    await assertion;

    jest.useRealTimers();
  });
});

describe('persistKey', () => {
  beforeEach(() => {
    mockSaveKey.mockReset().mockResolvedValue(undefined);
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
  });

  it('writes the key to the keychain and records the provider and model', async () => {
    await persistKey('anthropic', 'claude-sonnet-4-6', 'sk-ant-abcd');

    expect(mockSaveKey).toHaveBeenCalledWith('anthropic', 'sk-ant-abcd');
    const s = useAiProvider.getState();
    expect(s.provider).toBe('anthropic');
    expect(s.model).toBe('claude-sonnet-4-6');
    expect(s.keyVerifiedAt).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest src/ai/__tests__/keyForm.test.ts`
Expected: FAIL — `Cannot find module '../keyForm'`.

- [ ] **Step 3: Write the implementation**

Create `src/ai/keyForm.ts`:

```ts
// =============================================================================
// ai/keyForm — The state machine behind every API-key entry form
// =============================================================================
// Two screens collect a key: Settings (AiProviderScreen) and the onboarding
// flow. Both drive this reducer, so a rule like "switching provider
// invalidates the verification" cannot hold on one screen and quietly not on
// the other.
//
// Deliberately React-free. The repo's Jest setup runs in a node environment
// with no React renderer, so anything worth testing has to live outside the
// component tree.

import { adapterFor } from './analyze';
import { saveKey } from './keyStore';
import { AiError, DEFAULT_MODELS, MODEL_OPTIONS, type AiProvider } from './types';
import { useAiProvider } from '../state/useAiProvider';

export interface KeyFormState {
  provider: AiProvider;
  model: string;
  apiKey: string;
  testing: boolean;
  verified: boolean;
  error: string | null;
}

export type KeyFormAction =
  | { type: 'pickProvider'; provider: AiProvider }
  | { type: 'pickModel'; model: string }
  | { type: 'setApiKey'; apiKey: string }
  | { type: 'testStart' }
  | { type: 'testOk' }
  | { type: 'testFail'; error: string }
  | { type: 'clearEntry' };

export function initialKeyFormState(
  provider: AiProvider | null,
  model: string | null,
): KeyFormState {
  const resolved = provider ?? 'openai';
  return {
    provider: resolved,
    model: model ?? DEFAULT_MODELS[resolved],
    apiKey: '',
    testing: false,
    verified: false,
    error: null,
  };
}

export function keyFormReducer(state: KeyFormState, action: KeyFormAction): KeyFormState {
  switch (action.type) {
    // A verification proves one key against one provider and model. Changing
    // any of the three ends it.
    case 'pickProvider':
      return {
        provider: action.provider,
        model: DEFAULT_MODELS[action.provider],
        apiKey: '',
        testing: false,
        verified: false,
        error: null,
      };
    case 'pickModel':
      return { ...state, model: action.model, verified: false };
    case 'setApiKey':
      return { ...state, apiKey: action.apiKey, verified: false, error: null };
    case 'testStart':
      return { ...state, testing: true, error: null };
    case 'testOk':
      return { ...state, testing: false, verified: true, error: null };
    case 'testFail':
      return { ...state, testing: false, verified: false, error: action.error };
    case 'clearEntry':
      return { ...state, apiKey: '', verified: false, error: null };
  }
}

/** A model id the list doesn't offer means the user typed their own. */
export function isCustomModel(provider: AiProvider, model: string): boolean {
  return !MODEL_OPTIONS[provider].some((o) => o.id === model);
}

export function messageFor(error: unknown): string {
  if (!(error instanceof AiError)) return 'Could not verify the key. Try again.';
  switch (error.code) {
    case 'invalid_key': return 'That key was rejected. Check for a typo or an expired key.';
    case 'quota': return 'The key works, but the account has no remaining quota or credit.';
    case 'no_vision': return 'That model id was not found. Check the spelling.';
    case 'network': return 'Could not reach the provider. Check your connection.';
    // The body is already credential-redacted, and the provider's own wording
    // says far more than a generic retry prompt can.
    default: return error.message.startsWith('HTTP')
      ? `Could not verify the key. ${error.message}`
      : 'Could not verify the key. Try again.';
  }
}

// testKey takes no abort signal, so a hung connection would spin forever.
const TEST_TIMEOUT_MS = 15_000;

/** Resolves if the key works against that model. Throws `AiError` otherwise. */
export async function verifyKey(
  provider: AiProvider,
  model: string,
  key: string,
): Promise<void> {
  const work = adapterFor(provider).testKey(
    key.trim(),
    model.trim() || DEFAULT_MODELS[provider],
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new AiError('network', 'Verification timed out')),
          TEST_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Commits a verified key: keychain first, then the routing record. */
export async function persistKey(
  provider: AiProvider,
  model: string,
  key: string,
): Promise<void> {
  await saveKey(provider, key);
  useAiProvider.getState().setConfigured(provider, model);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx jest src/ai/__tests__/keyForm.test.ts`
Expected: PASS, 22 tests.

- [ ] **Step 5: Run the whole suite for regressions**

Run: `npm test`
Expected: PASS. Nothing else imports `keyForm` yet, so no existing test can change.

- [ ] **Step 6: Commit**

```bash
git add src/ai/keyForm.ts src/ai/__tests__/keyForm.test.ts
git commit -m "feat(ai): extract the key form into a testable state machine"
```

---

## Task 4: The hook

**Files:**
- Create: `src/ai/useAiKeyForm.ts`

No test — it is a `useReducer` binding with no branching of its own, and there is no React test renderer in this repo. Task 3 covers everything it calls.

- [ ] **Step 1: Write the hook**

Create `src/ai/useAiKeyForm.ts`:

```ts
// =============================================================================
// ai/useAiKeyForm — React binding for the key-entry state machine
// =============================================================================
// Holds no rules. Every decision lives in ai/keyForm so it can be tested
// without a renderer; this file only wires that machine to React and owns the
// two async edges.

import { useCallback, useReducer } from 'react';

import {
  initialKeyFormState,
  isCustomModel,
  keyFormReducer,
  messageFor,
  persistKey,
  verifyKey,
} from './keyForm';
import type { AiProvider } from './types';
import { useAiProvider } from '../state/useAiProvider';

export function useAiKeyForm() {
  const savedProvider = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);

  const [state, dispatch] = useReducer(
    keyFormReducer,
    initialKeyFormState(savedProvider, savedModel),
  );

  const pickProvider = useCallback(
    (provider: AiProvider) => dispatch({ type: 'pickProvider', provider }),
    [],
  );
  const pickModel = useCallback(
    (model: string) => dispatch({ type: 'pickModel', model }),
    [],
  );
  const setApiKey = useCallback(
    (apiKey: string) => dispatch({ type: 'setApiKey', apiKey }),
    [],
  );
  const clearEntry = useCallback(() => dispatch({ type: 'clearEntry' }), []);

  const test = useCallback(async () => {
    dispatch({ type: 'testStart' });
    try {
      await verifyKey(state.provider, state.model, state.apiKey);
      dispatch({ type: 'testOk' });
    } catch (e) {
      dispatch({ type: 'testFail', error: messageFor(e) });
    }
  }, [state.provider, state.model, state.apiKey]);

  const save = useCallback(async () => {
    await persistKey(state.provider, state.model, state.apiKey);
    dispatch({ type: 'clearEntry' });
  }, [state.provider, state.model, state.apiKey]);

  return {
    ...state,
    customModel: isCustomModel(state.provider, state.model),
    pickProvider,
    pickModel,
    setApiKey,
    clearEntry,
    test,
    save,
  };
}

export type AiKeyForm = ReturnType<typeof useAiKeyForm>;
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/ai/useAiKeyForm.ts
git commit -m "feat(ai): bind the key form state machine to React"
```

---

## Task 5: The shared fields component

**Files:**
- Create: `src/components/AiKeyFields.tsx`

No test — presentational `.tsx`, outside the Jest `testMatch`.

- [ ] **Step 1: Write the component**

This is the JSX currently inside `AiProviderScreen`'s `<Card style={styles.formCard}>` (lines 197-258), minus the two buttons, with local state swapped for the hook's. Create `src/components/AiKeyFields.tsx`:

```tsx
// =============================================================================
// AiKeyFields — Provider, key, and model inputs, shared by both entry points
// =============================================================================
// Rendered by Settings (AiProviderScreen) and by the onboarding flow. Renders
// no buttons: the two screens place Test and Save very differently, so the
// caller owns them.

import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { spacing, font, radius } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { AI_PROVIDERS, MODEL_OPTIONS, PROVIDER_LABELS, type AiProvider } from '../ai/types';
import type { AiKeyForm } from '../ai/useAiKeyForm';

const KEY_HELP: Record<AiProvider, string> = {
  openai:
    'Create a key at platform.openai.com. Needs billing set up — a ChatGPT Plus subscription does not include API access.',
  gemini:
    'Create a key in Google AI Studio. The free tier includes vision models, so no billing is required.',
  anthropic:
    'Create a key at console.anthropic.com. Needs prepaid credit — a Claude Pro subscription does not include API access.',
};

export function AiKeyFields({ form }: { form: AiKeyForm }) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  return (
    <View style={styles.wrap}>
      <View style={styles.providerRow}>
        {AI_PROVIDERS.map((option) => {
          const active = option === form.provider;
          return (
            <Pressable
              key={option}
              onPress={() => form.pickProvider(option)}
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

      <Text style={styles.label}>API key</Text>
      <TextInput
        value={form.apiKey}
        onChangeText={form.setApiKey}
        style={styles.input}
        placeholder="Paste your key"
        placeholderTextColor={p.textFaint}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="API key"
      />

      <Text style={styles.label}>Model</Text>
      {MODEL_OPTIONS[form.provider].map((option) => {
        const active = option.id === form.model;
        return (
          <Pressable
            key={option.id}
            onPress={() => form.pickModel(option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.modelRow, active && styles.modelRowActive]}
          >
            <View style={styles.modelText}>
              <Text style={styles.modelLabel}>{option.label}</Text>
              <Text style={styles.modelNote}>{option.note}</Text>
            </View>
            {active && <Ionicons name="checkmark" size={20} color={p.green} />}
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => { if (!form.customModel) form.pickModel(''); }}
        accessibilityRole="button"
        accessibilityState={{ selected: form.customModel }}
        style={[styles.modelRow, form.customModel && styles.modelRowActive]}
      >
        <View style={styles.modelText}>
          <Text style={styles.modelLabel}>Other model</Text>
          <Text style={styles.modelNote}>Type any vision-capable model id.</Text>
        </View>
        {form.customModel && <Ionicons name="checkmark" size={20} color={p.green} />}
      </Pressable>
      {form.customModel && (
        <TextInput
          value={form.model}
          onChangeText={form.pickModel}
          style={styles.input}
          placeholder="Model id"
          placeholderTextColor={p.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Model id"
        />
      )}

      <Text style={styles.help}>{KEY_HELP[form.provider]}</Text>

      {form.error && <Text style={styles.error}>{form.error}</Text>}
      {form.verified && <Text style={styles.ok}>Key verified. Save it to start using it.</Text>}
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    wrap: { gap: spacing.sm },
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
    modelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'transparent',
    },
    modelRowActive: { borderColor: p.green },
    modelText: { flex: 1 },
    modelLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    modelNote: { color: p.textFaint, fontSize: font.size.xs, marginTop: 2 },
    help: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
    error: { color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    ok: { color: p.green, fontSize: font.size.sm, lineHeight: 18 },
  });
}
```

Note the behavioral difference from the old screen: `onChangeText` for the custom-model input maps to `pickModel`, which drops `verified` — same as the old inline `setModel` + `setVerified(false)` pair.

- [ ] **Step 2: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: typecheck silent; lint shows only the 7 pre-existing warnings, 0 errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/AiKeyFields.tsx
git commit -m "feat(ai): share the key entry fields between both screens"
```

---

## Task 6: Point the Settings screen at the shared pieces

**Files:**
- Modify: `src/screens/AiProviderScreen.tsx`

This is a pure refactor. The rendered screen must look and behave exactly as it does today.

- [ ] **Step 1: Replace the whole file**

Overwrite `src/screens/AiProviderScreen.tsx` with:

```tsx
// =============================================================================
// AiProviderScreen — Bring-your-own-key setup
// =============================================================================
// The user pastes an API key for a provider account they hold. Note that a
// Claude Pro or ChatGPT Plus subscription does NOT include API access — those
// are separate products with separate billing, which the copy spells out.
// "Test" sends a 1-token text-only request so verification costs effectively
// nothing, and Save only unlocks after that succeeds — a key that cannot be
// verified is a key that will fail silently at the worst moment.
//
// The form itself lives in components/AiKeyFields + ai/useAiKeyForm, shared
// with the onboarding flow.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AiKeyFields } from '../components/AiKeyFields';
import { Button } from '../components/Button';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { clearKey, getKey, maskKey } from '../ai/keyStore';
import { useAiKeyForm } from '../ai/useAiKeyForm';
import { MODEL_OPTIONS, PROVIDER_LABELS } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';

export function AiProviderScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const saved = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);
  const verifiedAt = useAiProvider((s) => s.keyVerifiedAt);
  const clearConfigured = useAiProvider((s) => s.clear);

  const form = useAiKeyForm();
  const [maskedSaved, setMaskedSaved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!saved) { setMaskedSaved(null); return; }
    void getKey(saved).then((k) => active && setMaskedSaved(k ? maskKey(k) : null));
    return () => { active = false; };
  }, [saved, verifiedAt]);

  const remove = async () => {
    if (saved) await clearKey(saved);
    clearConfigured();
    form.clearEntry();
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        Use your own AI account to analyze meal photos. It estimates the food, the portion, and
        full nutrition — usually far more accurate than the on-device model, and it handles
        restaurant plates and mixed meals.
      </Text>
      <Text style={styles.intro}>
        This needs an API key, which is separate from a Claude Pro or ChatGPT Plus subscription —
        those do not include API access. Gemini has a free tier. OpenAI and Anthropic bill per
        photo, typically well under a cent.
      </Text>
      <Text style={styles.intro}>
        Your key stays on this device and is sent only to the provider you choose. Without a key,
        the app keeps using the free on-device model.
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
            {MODEL_OPTIONS[saved].find((o) => o.id === savedModel)?.label ?? savedModel}
            {verifiedAt ? ` · verified ${new Date(verifiedAt).toLocaleDateString()}` : ''}
          </Text>
          <Button label="Remove key" variant="secondary" onPress={() => void remove()} />
        </Card>
      )}

      <SectionTitle>{saved ? 'Replace key' : 'Add a key'}</SectionTitle>

      <Card style={styles.formCard}>
        <AiKeyFields form={form} />

        <Button
          label="Test connection"
          variant="secondary"
          loading={form.testing}
          onPress={() => void form.test()}
          disabled={form.apiKey.trim().length === 0}
        />

        <Button label="Save key" onPress={() => void form.save()} disabled={!form.verified} />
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
    formCard: { gap: spacing.sm },
    footnote: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
  });
}
```

Note: the provider chips moved inside the Card with the rest of the fields, where they were previously above it. That is the one intentional visual change, and it keeps the two screens identical.

- [ ] **Step 2: Typecheck, lint, test**

Run: `npm run typecheck && npm run lint && npm test`
Expected: typecheck silent; lint 0 errors; all tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/screens/AiProviderScreen.tsx
git commit -m "refactor(ai): drive the settings key form from the shared hook"
```

---

## Task 7: The onboarding step

**Files:**
- Modify: `src/screens/OnboardingFlowScreen.tsx`

- [ ] **Step 1: Add the imports**

After the existing `import { useSettings } from '../state/useSettings';` line (line 15), add:

```tsx
import { AiKeyFields } from '../components/AiKeyFields';
import { useAiKeyForm } from '../ai/useAiKeyForm';
```

- [ ] **Step 2: Add the step to the union and the order**

Replace the `StepId` type and `STEPS` array (lines 53-62) with:

```tsx
type StepId =
  | 'sex' | 'workouts' | 'tried' | 'birth' | 'height' | 'weight'
  | 'goal' | 'target' | 'speed' | 'trainer' | 'diet'
  | 'obstacles' | 'referral' | 'ai' | 'notifications';

const STEPS: StepId[] = [
  'sex', 'workouts', 'tried', 'birth', 'height', 'weight',
  'goal', 'target', 'speed', 'trainer', 'diet',
  'obstacles', 'referral', 'ai', 'notifications',
];
```

`'ai'` sits before `'notifications'` so the notification permission primer stays the closing beat and `finish()` needs no change.

- [ ] **Step 3: Add the secondary CTA styles**

In `makeStyles`, immediately after the `ctaDisabled` line, add:

```tsx
    ctaSecondary: {
      backgroundColor: p.surface, borderRadius: radius.pill,
      paddingVertical: spacing.md + 2, alignItems: 'center',
      borderWidth: 1.5, borderColor: p.border,
    },
    ctaSecondaryText: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
```

- [ ] **Step 4: Instantiate the form and the save-then-advance handler**

Inside `OnboardingFlowScreen`, after `const [referral, setReferral] = useState<string | null>(null);` (line 175), add:

```tsx
  const aiForm = useAiKeyForm();
```

Then, immediately after the existing `next` function (which ends at line 235), add:

```tsx
  const saveAiKeyThenNext = async () => {
    await aiForm.save();
    next();
  };
```

- [ ] **Step 5: Render the step**

Between the `{stepId === 'referral' && (...)}` block and the `{stepId === 'notifications' && (...)}` block (i.e. after line 410), insert:

```tsx
          {stepId === 'ai' && (
            <Question
              title="Want sharper photo analysis?"
              subtitle="Connect an AI account you already have and EvoEat reads the food, the portion, and full nutrition straight off a photo. Skip this and analysis runs free on your device."
              styles={styles}
            >
              <AiKeyFields form={aiForm} />
            </Question>
          )}
```

- [ ] **Step 6: Make the footer step-aware**

Replace the entire footer block (lines 425-435) with:

```tsx
        <View style={styles.footer}>
          {stepId === 'ai' ? (
            <View style={{ gap: spacing.sm }}>
              <Pressable
                disabled={aiForm.apiKey.trim().length === 0 || aiForm.testing}
                onPress={() => void (aiForm.verified ? saveAiKeyThenNext() : aiForm.test())}
                style={[
                  styles.cta,
                  (aiForm.apiKey.trim().length === 0 || aiForm.testing) && styles.ctaDisabled,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.ctaText}>
                  {aiForm.testing ? 'Testing…' : aiForm.verified ? 'Save & continue' : 'Test connection'}
                </Text>
              </Pressable>
              <Pressable
                onPress={next}
                style={styles.ctaSecondary}
                accessibilityRole="button"
                accessibilityLabel="Skip AI setup"
              >
                <Text style={styles.ctaSecondaryText}>Skip — use the free on-device model</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              disabled={!canContinue}
              onPress={next}
              style={[styles.cta, !canContinue && styles.ctaDisabled]}
              accessibilityRole="button"
              accessibilityLabel="Continue"
            >
              <Text style={styles.ctaText}>Continue</Text>
            </Pressable>
          )}
        </View>
```

The skip button is never disabled, so this step can never block a user — or a reviewer.

- [ ] **Step 7: Typecheck, lint, test**

Run: `npm run typecheck && npm run lint && npm test`
Expected: typecheck silent; lint 0 errors; all tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/screens/OnboardingFlowScreen.tsx
git commit -m "feat(ai): offer key setup during onboarding, always skippable"
```

---

## Task 8: Verify on a device

**Files:** none — this is the manual pass the automated tests cannot cover.

- [ ] **Step 1: Boot the app with onboarding reset**

Run: `npx expo run:ios`

Onboarding only shows while `onboardingComplete` is false. If the simulator has already completed it, erase app data first: Simulator → Device → Erase All Content and Settings, then re-run.

- [ ] **Step 2: Walk the skip path**

Tap through to the "Want sharper photo analysis?" step. Confirm:
- the progress bar reads 14 of 15, not 14 of 14;
- "Test connection" is disabled with an empty key field;
- "Skip — use the free on-device model" is a full-width button, visible without scrolling;
- tapping it advances to the notifications step;
- finishing onboarding reaches Home, and Settings → AI analysis shows no saved key.

- [ ] **Step 3: Walk the key path**

Erase and re-run. At the AI step, paste a real key, tap "Test connection", wait for "Key verified", tap "Save & continue". Confirm:
- onboarding completes normally;
- Settings → AI analysis shows the provider, the masked key, and the model;
- a meal photo analyzed from Home routes to the provider, not the on-device model.

- [ ] **Step 4: Walk the error path**

Erase and re-run. At the AI step, paste an obviously bad key (`sk-not-a-real-key`) and tap "Test connection". Confirm the inline message reads "That key was rejected…", the skip button still works, and no key is written.

- [ ] **Step 5: Confirm the Settings screen is unchanged**

Settings → AI analysis. Add, test, save, and remove a key. Behavior must match what shipped before this branch.

- [ ] **Step 6: Commit any fixes**

If the manual pass turns up a defect, fix it, re-run `npm run typecheck && npm run lint && npm test`, and commit with a `fix(ai):` message.

---

## Task 9: Create the account and hand off the notes

**Files:** none — operator steps for the repo owner.

- [ ] **Step 1: Create the review account**

Run: `npm run create-review-account -- appreview@yourdomain.com`

Save the printed email and password somewhere durable. They go in App Store Connect, not in the repo.

- [ ] **Step 2: Confirm the email if the script asked you to**

Supabase dashboard → Authentication → Users → the new row → Confirm email.

- [ ] **Step 3: Verify the credentials actually work**

In the app, complete or skip onboarding, reach "Save your progress", tick the Terms checkbox, tap "Continue with email", and sign in with those credentials. If this fails, the reviewer's will too.

- [ ] **Step 4: Paste the Review Notes**

Copy the block from `docs/APP_STORE_SUBMISSION.md` §5a into App Store Connect → App Review Information → Notes, with the credentials filled in.

- [ ] **Step 5: Bump the build and resubmit**

`app.json` → `expo.ios.buildNumber`. The working tree already has it at `3`; increment if that build number was consumed by the rejected submission.

```bash
eas build --platform ios --profile production
eas submit --platform ios --latest
```

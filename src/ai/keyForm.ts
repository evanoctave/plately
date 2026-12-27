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
  | { type: 'testOk'; provider: AiProvider; model: string; apiKey: string }
  | { type: 'testFail'; provider: AiProvider; model: string; apiKey: string; error: string }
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

function isStale(
  state: KeyFormState,
  result: { provider: AiProvider; model: string; apiKey: string },
): boolean {
  return (
    state.provider !== result.provider ||
    state.model !== result.model ||
    state.apiKey !== result.apiKey
  );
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
    // A verification that lands after the user has already changed the
    // provider, model, or key proves nothing about what is on screen now.
    // Honouring it would mark an empty key verified and let Save write it.
    case 'testOk':
      if (isStale(state, action)) return state;
      return { ...state, testing: false, verified: true, error: null };
    case 'testFail':
      if (isStale(state, action)) return state;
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

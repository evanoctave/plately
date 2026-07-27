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

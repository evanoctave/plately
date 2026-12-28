// =============================================================================
// ai/analyze — Facade over the provider adapters
// =============================================================================
// The only entry point the UI calls. Owns provider dispatch, image encoding,
// the request timeout, and the single retry on an unparseable response.
//
// Everything thrown from here is an AiError with a code the UI branches on, so
// no caller ever has to inspect a raw network or parse failure.

import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

import { useAiProvider } from '../state/useAiProvider';
import { getKey } from './keyStore';
import { anthropic } from './providers/anthropic';
import { gemini } from './providers/gemini';
import { openai } from './providers/openai';
import {
  AiError,
  resolveAiModel,
  type AiEstimate,
  type AiProvider,
  type ProviderAdapter,
} from './types';

const ADAPTERS: Record<AiProvider, ProviderAdapter> = { openai, gemini, anthropic };

// Large enough for the model to read the plate, small enough to keep the
// upload quick and the token cost low on every provider.
const MAX_WIDTH = 768;
const TIMEOUT_MS = 30_000;

export function adapterFor(provider: AiProvider): ProviderAdapter {
  return ADAPTERS[provider];
}

/** True when a provider is selected AND its key is present in the keychain. */
export async function isAiConfigured(): Promise<boolean> {
  const { provider } = useAiProvider.getState();
  if (!provider) return false;
  return (await getKey(provider)) !== null;
}

async function encodePhoto(uri: string): Promise<string> {
  const resized = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: MAX_WIDTH } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  // Temp resized files pile up in the cache dir otherwise.
  void FileSystem.deleteAsync(resized.uri, { idempotent: true }).catch(() => undefined);

  if (!resized.base64) throw new AiError('bad_response', 'Could not encode the photo');
  return resized.base64;
}

function asAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Error && error.name === 'AbortError') {
    return new AiError('network', 'The request timed out');
  }
  return new AiError('bad_response', error instanceof Error ? error.message : 'Unknown failure');
}

/**
 * Analyzes a meal photo with the user's configured provider.
 * Throws `AiError`; callers fall back to the on-device classifier.
 */
export async function analyzeMeal(photoUri: string, approvedProvider: AiProvider): Promise<AiEstimate> {
  const { provider, model } = useAiProvider.getState();
  if (provider !== approvedProvider) throw new AiError('no_key', 'The approved provider is no longer configured');

  const key = await getKey(provider);
  if (!key) throw new AiError('no_key', 'No API key saved for this provider');

  const base64 = await encodePhoto(photoUri).catch((e: unknown) => {
    throw asAiError(e);
  });

  const adapter = adapterFor(provider);
  const resolvedModel = resolveAiModel(provider, model);

  const attempt = async (strict: boolean): Promise<AiEstimate> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await adapter.analyze({
        base64,
        key,
        model: resolvedModel,
        signal: controller.signal,
        strict,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt(false);
  } catch (first) {
    const error = asAiError(first);
    // Only an unparseable reply is worth a second request — a bad key or an
    // empty balance will fail identically and cost the user another call.
    if (error.code !== 'bad_response') throw error;
    try {
      return await attempt(true);
    } catch (second) {
      throw asAiError(second);
    }
  }
}

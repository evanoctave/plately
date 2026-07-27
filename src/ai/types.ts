// =============================================================================
// ai/types — Shared contracts for bring-your-own-key analysis
// =============================================================================
// The user supplies an API key for a provider they already pay for; the app
// sends the meal photo straight from the device to that provider. Nothing here
// knows any provider's wire format — see ai/providers/* for that.

import type { Nutrition } from '../data/nutrients';

export type AiProvider = 'openai' | 'gemini' | 'anthropic';

export const AI_PROVIDERS: AiProvider[] = ['openai', 'gemini', 'anthropic'];

export const PROVIDER_LABELS: Record<AiProvider, string> = {
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic',
};

// Cheapest vision-capable model in each family. User-overridable in settings.
export const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-haiku-4-5-20251001',
};

/** A single analyzed meal. `nutrition` is for the whole estimated portion, NOT per 100 g. */
export interface AiEstimate {
  foodName: string;
  grams: number;
  nutrition: Nutrition;
  /** Model's own 0–1 confidence. */
  confidence: number;
  provider: AiProvider;
  model: string;
}

export type AiErrorCode =
  | 'no_key'
  | 'invalid_key'
  | 'quota'
  | 'no_vision'
  | 'bad_response'
  | 'network';

export class AiError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AiError';
    this.code = code;
  }
}

/** Everything an adapter needs. `strict` is set on the retry after a bad response. */
export interface ProviderRequest {
  base64: string;
  key: string;
  model: string;
  signal: AbortSignal;
  strict: boolean;
}

export interface ProviderAdapter {
  analyze(req: ProviderRequest): Promise<AiEstimate>;
  /** Resolves if the key works. Throws `AiError` otherwise. */
  testKey(key: string, model: string): Promise<void>;
}

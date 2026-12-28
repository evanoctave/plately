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
  gemini: 'gemini-3.5-flash-lite',
  anthropic: 'claude-haiku-4-5-20251001',
};

const LEGACY_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-001',
  'gemini-2.5-flash',
]);

export function resolveAiModel(provider: AiProvider, model: string | null): string {
  const id = model?.trim();
  if (!id || (provider === 'gemini' && LEGACY_GEMINI_MODELS.has(id))) {
    return DEFAULT_MODELS[provider];
  }
  return id;
}

export interface ModelOption {
  id: string;
  label: string;
  /** Where this model sits on the cost-versus-accuracy line. */
  note: string;
}

/**
 * Vision-capable models worth offering, cheapest first. Providers retire model
 * ids on their own schedule, so the settings screen also accepts a typed id —
 * a stale list here must never be the thing that breaks analysis.
 */
export const MODEL_OPTIONS: Record<AiProvider, ModelOption[]> = {
  openai: [
    { id: 'gpt-4o-mini', label: 'GPT-4o mini', note: 'Cheapest. Fine for most plates.' },
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', note: 'A little sharper, still cheap.' },
    { id: 'gpt-4o', label: 'GPT-4o', note: 'Best portion estimates. ~15x the cost.' },
  ],
  gemini: [
    { id: DEFAULT_MODELS.gemini, label: 'Gemini 3.5 Flash-Lite', note: 'Fast vision analysis.' },
  ],
  anthropic: [
    { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5', note: 'Cheapest. Fine for most plates.' },
    { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', note: 'Best portion estimates. Costs more.' },
  ],
};

/**
 * One identifiable food on the plate. `amount` and `unit` are the model's own
 * natural-language portion ("1 cup", "4 oz"); `grams` is what the app computes
 * with. The pairing of the two gives grams-per-unit, which is what lets the
 * user re-portion in cups or ounces without a conversion table.
 */
export interface AiComponent {
  name: string;
  grams: number;
  unit: string;
  amount: number;
  /** Nutrition of this component at `grams`, NOT per 100 g. */
  nutrition: Nutrition;
}

/** A single analyzed meal. `nutrition` is for the whole estimated portion, NOT per 100 g. */
export interface AiEstimate {
  foodName: string;
  grams: number;
  nutrition: Nutrition;
  /** Per-food breakdown. Empty when the model returned only a combined total. */
  components: AiComponent[];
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

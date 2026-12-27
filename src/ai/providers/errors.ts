// =============================================================================
// ai/providers/errors — HTTP status + body to AiErrorCode
// =============================================================================
// The three providers report the same failure classes differently, so the
// mapping lives here once. Body sniffing runs before status mapping because a
// quota failure sometimes arrives as a plain 400.

import { AiError, type AiErrorCode } from '../types';

const QUOTA_HINTS = [
  'insufficient_quota',
  'credit balance',
  'billing',
  'exceeded your current quota',
  'rate_limit_exceeded',
];

const VISION_HINTS = [
  'image input',
  'image_url',
  'does not support image',
  'not support vision',
  'multimodal',
  'model not found',
  'does not exist',
];

function classify(status: number, body: string): AiErrorCode {
  const text = body.toLowerCase();
  if (QUOTA_HINTS.some((h) => text.includes(h))) return 'quota';
  // A rejected key is a rejected key, whatever the body says about the model.
  if (status === 401 || status === 403) return 'invalid_key';
  if (VISION_HINTS.some((h) => text.includes(h))) return 'no_vision';
  if (status === 429) return 'quota';
  return 'bad_response';
}

// Providers echo the request back in error bodies, and Gemini accepts the key as
// a URL parameter. Strip anything credential-shaped before it can reach a log.
function redact(body: string): string {
  return body
    .replace(/([?&]key=)[^&\s"']+/gi, '$1REDACTED')
    .replace(/(bearer\s+)\S+/gi, '$1REDACTED')
    .replace(/\b(sk-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]+/g, '$1REDACTED');
}

/** Builds the AiError for a non-2xx provider response. */
export function httpError(status: number, body: string): AiError {
  return new AiError(classify(status, body), `HTTP ${status}: ${redact(body).slice(0, 200)}`);
}

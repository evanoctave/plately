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
  if (VISION_HINTS.some((h) => text.includes(h))) return 'no_vision';
  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 429) return 'quota';
  return 'bad_response';
}

/** Builds the AiError for a non-2xx provider response. */
export function httpError(status: number, body: string): AiError {
  return new AiError(classify(status, body), `HTTP ${status}: ${body.slice(0, 200)}`);
}

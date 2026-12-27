// =============================================================================
// ai/providers/anthropic — Messages API vision adapter
// =============================================================================
// anthropic-dangerous-direct-browser-access permits calls that don't originate
// from a server, which is exactly our case: the user's own key, sent from their
// own device, to their own account. No structured-output mode exists here, so
// parseEstimate's tolerance for fenced JSON matters more for this provider.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

const ENDPOINT = 'https://api.anthropic.com/v1/messages';

function headers(key: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

/** Wraps fetch so transport failures surface as `network`, not an untyped throw. */
async function post(body: unknown, key: string, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AiError('network', 'Could not reach Anthropic');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as { content?: { type?: string; text?: string }[] };
    // A reply may arrive as several text blocks that together form one document.
    const text = (json.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('');
    if (text.trim()) return text;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'Anthropic returned no text content');
}

export const anthropic: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      {
        model: req.model,
        max_tokens: 700,
        system: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: req.base64 },
              },
              { type: 'text', text: 'Analyze this meal.' },
            ],
          },
        ],
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'anthropic', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    // Text-only and capped at one token, so verification costs ~nothing.
    await post({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }, key);
  },
};

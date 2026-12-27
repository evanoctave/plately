// =============================================================================
// ai/providers/openai — Chat Completions vision adapter
// =============================================================================
// Called directly from the device with the user's own key. The key is passed in
// per request and never cached here.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

function headers(key: string): Record<string, string> {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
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
    throw new AiError('network', 'Could not reach OpenAI');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) return content;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'OpenAI returned no message content');
}

export const openai: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      {
        model: req.model,
        max_tokens: 700,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyze this meal.' },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${req.base64}` } },
            ],
          },
        ],
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'openai', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    // Text-only and capped at one token, so verification costs ~nothing.
    await post({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }, key);
  },
};

// =============================================================================
// ai/providers/gemini — generateContent vision adapter
// =============================================================================
// Called directly from the device with the user's own key. The key is passed in
// per request and never cached here.
//
// The key is sent in the x-goog-api-key header rather than as a ?key= query
// parameter (the style in Google's docs). A key in the URL can surface in error
// bodies, redirects, or any diagnostic that records the full URL.

import { parseEstimate, STRICT_REMINDER, SYSTEM_PROMPT } from '../prompt';
import { AiError, type AiEstimate, type ProviderAdapter, type ProviderRequest } from '../types';
import { httpError } from './errors';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function endpoint(model: string): string {
  return `${BASE}/${encodeURIComponent(model)}:generateContent`;
}

function headers(key: string): Record<string, string> {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': key };
}

/** Wraps fetch so transport failures surface as `network`, not an untyped throw. */
async function post(
  model: string,
  body: unknown,
  key: string,
  signal?: AbortSignal,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(endpoint(model), {
      method: 'POST',
      headers: headers(key),
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AiError('network', 'Could not reach Google Gemini');
  }
  const text = await response.text();
  if (!response.ok) throw httpError(response.status, text);
  return text;
}

function contentOf(raw: string): string {
  try {
    const json = JSON.parse(raw) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    // Gemini may split one JSON document across several parts.
    const text = (json.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('');
    if (text.trim()) return text;
  } catch {
    // fall through to the shared error below
  }
  throw new AiError('bad_response', 'Gemini returned no candidate text');
}

export const gemini: ProviderAdapter = {
  async analyze(req: ProviderRequest): Promise<AiEstimate> {
    const raw = await post(
      req.model,
      {
        systemInstruction: {
          parts: [{ text: req.strict ? `${SYSTEM_PROMPT}\n\n${STRICT_REMINDER}` : SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              { text: 'Analyze this meal.' },
              { inline_data: { mime_type: 'image/jpeg', data: req.base64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 700 },
      },
      req.key,
      req.signal,
    );

    const parsed = parseEstimate(contentOf(raw));
    return { ...parsed, provider: 'gemini', model: req.model };
  },

  async testKey(key: string, model: string): Promise<void> {
    // Text-only and capped at one token, so verification costs ~nothing.
    await post(
      model,
      {
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
        generationConfig: { maxOutputTokens: 1 },
      },
      key,
    );
  },
};

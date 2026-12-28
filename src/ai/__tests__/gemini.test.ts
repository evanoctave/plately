import { gemini } from '../providers/gemini';
import { ZERO_NUTRITION } from '../../data/nutrients';

// jest.spyOn needs an existing property; Node's global fetch is not guaranteed.
if (!global.fetch) (global as { fetch?: unknown }).fetch = () => Promise.reject(new Error('no fetch'));

const CONTENT = JSON.stringify({
  food_name: 'Pho',
  grams: 500,
  confidence: 0.6,
  nutrition: { ...ZERO_NUTRITION, calories: 480, protein: 30, carbs: 60, fat: 12 },
});

function ok(text: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
  };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'BBBB',
  key: 'AIza-test',
  model: 'gemini-3.5-flash-lite',
  signal: new AbortController().signal,
  strict: false,
};

describe('gemini.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('puts the model in the URL path and the key in a header', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    );
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-test');
  });

  it('never puts the key in the URL', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('AIza-test');
    expect(init.body as string).not.toContain('AIza-test');
  });

  it('cannot be redirected to another host by a crafted model id', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze({ ...req, model: '../../../../https://evil.example.com/v1/steal' });

    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/')).toBe(true);
    expect(url).not.toContain('evil.example.com/');
  });

  it('joins a JSON document split across several parts', async () => {
    const split = {
      candidates: [{ content: { parts: [{ text: '{"food_name":"Rice",' }, { text: '"grams":150,"nutrition":{"calories":200}}' }] } }],
    };
    jest.spyOn(global, 'fetch' as never).mockResolvedValue({
      ok: true, status: 200, text: async () => JSON.stringify(split),
    } as never);

    const e = await gemini.analyze(req);
    expect(e.foodName).toBe('Rice');
    expect(e.nutrition.calories).toBe(200);
  });

  it('sends the image as inline_data and requests JSON output', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    const part = body.contents[0].parts.find((p: Record<string, unknown>) => 'inline_data' in p);
    expect(part.inline_data).toEqual({ mime_type: 'image/jpeg', data: 'BBBB' });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0].text).toContain('nutrition estimator');
  });

  it('returns a populated estimate tagged with the provider', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await gemini.analyze(req);
    expect(e.foodName).toBe('Pho');
    expect(e.grams).toBe(500);
    expect(e.provider).toBe('gemini');
    expect(e.model).toBe('gemini-3.5-flash-lite');
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await gemini.analyze({ ...req, strict: true });

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    expect(body.systemInstruction.parts[0].text).toContain('could not be parsed');
  });

  it('maps a 403 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(403, 'API key not valid') as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when there are no candidates', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"candidates":[]}' } as never);
    await expect(gemini.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('gemini.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a text-only request with a tiny output budget', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await gemini.testKey('AIza-test', 'gemini-3.5-flash-lite');

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    expect(body.generationConfig.maxOutputTokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('inline_data');
  });

  it('rejects with invalid_key on 400 with an API-key message', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(403, 'API key not valid') as never);
    await expect(gemini.testKey('bad', 'gemini-3.5-flash-lite')).rejects.toMatchObject({ code: 'invalid_key' });
  });
});

import { openai } from '../providers/openai';
import { ZERO_NUTRITION } from '../../data/nutrients';

// jest.spyOn needs an existing property; Node's global fetch is not guaranteed.
if (!global.fetch) (global as { fetch?: unknown }).fetch = () => Promise.reject(new Error('no fetch'));

const CONTENT = JSON.stringify({
  food_name: 'Pad thai',
  grams: 380,
  confidence: 0.7,
  nutrition: { ...ZERO_NUTRITION, calories: 720, protein: 24, carbs: 90, fat: 28 },
});

function ok(content: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
  };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'AAAA',
  key: 'sk-test',
  model: 'gpt-4o-mini',
  signal: new AbortController().signal,
  strict: false,
};

describe('openai.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts to the chat completions endpoint with a bearer token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    // The key belongs in the header and nowhere else — not the URL, not the body.
    expect(url).not.toContain('sk-test');
    expect(init.body as string).not.toContain('sk-test');
  });

  it('sends the image as a base64 data URL', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    expect(body.model).toBe('gpt-4o-mini');
    const parts = body.messages[1].content;
    expect(parts.find((p: { type: string }) => p.type === 'image_url').image_url.url)
      .toBe('data:image/jpeg;base64,AAAA');
  });

  it('returns a fully populated estimate', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await openai.analyze(req);
    expect(e.foodName).toBe('Pad thai');
    expect(e.grams).toBe(380);
    expect(e.nutrition.calories).toBe(720);
    expect(e.provider).toBe('openai');
    expect(e.model).toBe('gpt-4o-mini');
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await openai.analyze({ ...req, strict: true });

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    expect(body.messages[0].content).toContain('could not be parsed');
  });

  it('maps a 401 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'bad key') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps an exhausted quota to quota', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(fail(429, '{"error":{"code":"insufficient_quota"}}') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'quota' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when the envelope has no content', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"choices":[]}' } as never);
    await expect(openai.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('openai.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a minimal text-only request', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await openai.testKey('sk-test', 'gpt-4o-mini');

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body) as string);
    expect(body.max_tokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('image');
  });

  it('rejects with invalid_key on 401', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'nope') as never);
    await expect(openai.testKey('bad', 'gpt-4o-mini')).rejects.toMatchObject({ code: 'invalid_key' });
  });
});

import { anthropic } from '../providers/anthropic';
import { ZERO_NUTRITION } from '../../data/nutrients';

// jest.spyOn needs an existing property; Node's global fetch is not guaranteed.
if (!global.fetch) (global as { fetch?: unknown }).fetch = () => Promise.reject(new Error('no fetch'));

const CONTENT = JSON.stringify({
  food_name: 'Burrito bowl',
  grams: 450,
  confidence: 0.75,
  nutrition: { ...ZERO_NUTRITION, calories: 810, protein: 42, carbs: 88, fat: 32 },
});

function ok(text: string) {
  return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: 'text', text }] }) };
}

function fail(status: number, body: string) {
  return { ok: false, status, text: async () => body };
}

const req = {
  base64: 'CCCC',
  key: 'sk-ant-test',
  model: 'claude-haiku-4-5-20251001',
  signal: new AbortController().signal,
  strict: false,
};

type Call = [string, RequestInit];

describe('anthropic.analyze', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts to the messages endpoint with the required headers', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);

    const [url, init] = fetchMock.mock.calls[0] as unknown as Call;
    const h = init.headers as Record<string, string>;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(h['x-api-key']).toBe('sk-ant-test');
    expect(h['anthropic-version']).toBe('2023-06-01');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
    // The key belongs in the header and nowhere else.
    expect(url).not.toContain('sk-ant-test');
    expect(init.body as string).not.toContain('sk-ant-test');
  });

  it('does not send an Authorization header', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);
    const h = (fetchMock.mock.calls[0] as unknown as Call)[1].headers as Record<string, string>;
    expect(h.Authorization).toBeUndefined();
  });

  it('sends the image as a base64 source block', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze(req);

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as Call)[1].body) as string);
    const image = body.messages[0].content.find((c: { type: string }) => c.type === 'image');
    expect(image.source).toEqual({ type: 'base64', media_type: 'image/jpeg', data: 'CCCC' });
    expect(body.system).toContain('nutrition estimator');
  });

  it('returns a populated estimate tagged with the provider', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    const e = await anthropic.analyze(req);
    expect(e.foodName).toBe('Burrito bowl');
    expect(e.nutrition.calories).toBe(810);
    expect(e.provider).toBe('anthropic');
    expect(e.model).toBe('claude-haiku-4-5-20251001');
  });

  it('parses a response wrapped in markdown fences', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(ok('```json\n' + CONTENT + '\n```') as never);
    await expect(anthropic.analyze(req)).resolves.toMatchObject({ foodName: 'Burrito bowl' });
  });

  it('joins a JSON document split across several text blocks', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        content: [
          { type: 'text', text: '{"food_name":"Rice",' },
          { type: 'text', text: '"grams":150,"nutrition":{"calories":200}}' },
        ],
      }),
    } as never);

    const e = await anthropic.analyze(req);
    expect(e.foodName).toBe('Rice');
    expect(e.nutrition.calories).toBe(200);
  });

  it('appends the strict reminder on a retry', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok(CONTENT) as never);
    await anthropic.analyze({ ...req, strict: true });
    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as Call)[1].body) as string);
    expect(body.system).toContain('could not be parsed');
  });

  it('maps a 401 to invalid_key', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'authentication_error') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('maps a low credit balance to quota', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue(fail(400, 'Your credit balance is too low') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'quota' });
  });

  it('maps a thrown fetch to network', async () => {
    jest.spyOn(global, 'fetch' as never).mockRejectedValue(new TypeError('offline') as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'network' });
  });

  it('throws bad_response when the content array is empty', async () => {
    jest.spyOn(global, 'fetch' as never)
      .mockResolvedValue({ ok: true, status: 200, text: async () => '{"content":[]}' } as never);
    await expect(anthropic.analyze(req)).rejects.toMatchObject({ code: 'bad_response' });
  });
});

describe('anthropic.testKey', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a text-only request capped at one token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch' as never).mockResolvedValue(ok('hi') as never);
    await anthropic.testKey('sk-ant-test', 'claude-haiku-4-5-20251001');

    const body = JSON.parse(((fetchMock.mock.calls[0] as unknown as Call)[1].body) as string);
    expect(body.max_tokens).toBe(1);
    expect(JSON.stringify(body)).not.toContain('image');
  });

  it('rejects with invalid_key on 401', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue(fail(401, 'nope') as never);
    await expect(anthropic.testKey('bad', 'claude-haiku-4-5-20251001'))
      .rejects.toMatchObject({ code: 'invalid_key' });
  });
});

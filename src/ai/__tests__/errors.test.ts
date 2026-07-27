import { httpError } from '../providers/errors';

describe('httpError', () => {
  it('maps 401 and 403 to invalid_key', () => {
    expect(httpError(401, '').code).toBe('invalid_key');
    expect(httpError(403, '').code).toBe('invalid_key');
  });

  it('maps 429 to quota', () => {
    expect(httpError(429, '').code).toBe('quota');
  });

  it('maps insufficient_quota in the body to quota regardless of status', () => {
    expect(httpError(400, '{"error":{"code":"insufficient_quota"}}').code).toBe('quota');
  });

  it('maps billing and credit-balance messages to quota', () => {
    expect(httpError(400, 'Your credit balance is too low').code).toBe('quota');
    expect(httpError(402, 'billing hard limit reached').code).toBe('quota');
  });

  it('maps image-capability complaints to no_vision', () => {
    expect(httpError(400, 'This model does not support image input').code).toBe('no_vision');
    expect(httpError(400, 'Invalid content type image_url for this model').code).toBe('no_vision');
    expect(httpError(404, 'model not found: gpt-3.5-turbo').code).toBe('no_vision');
    expect(httpError(400, 'This model is not multimodal').code).toBe('no_vision');
    expect(httpError(400, 'The model does not support vision').code).toBe('no_vision');
  });

  it('treats a rejected key as invalid_key even when the body blames the model', () => {
    expect(httpError(401, 'model not found: gpt-4o-mini').code).toBe('invalid_key');
  });

  it('reports an exhausted balance ahead of the status code', () => {
    // Anthropic returns a plain 400 when the account is out of credit.
    expect(httpError(400, 'Your credit balance is too low').code).toBe('quota');
    expect(httpError(400, 'You exceeded your current quota').code).toBe('quota');
    expect(httpError(400, 'rate_limit_exceeded').code).toBe('quota');
  });

  it('redacts credentials the provider echoed back', () => {
    const url = httpError(400, 'GET https://api.example.com/v1?key=AIzaSyTOPSECRET123 failed');
    expect(url.message).not.toContain('AIzaSyTOPSECRET123');
    expect(httpError(401, 'Bearer sk-proj-abcdef123456 rejected').message).not.toContain('abcdef123456');
  });

  it('maps anything else to bad_response', () => {
    expect(httpError(500, 'internal server error').code).toBe('bad_response');
    expect(httpError(400, 'something odd').code).toBe('bad_response');
  });

  it('includes a trimmed body excerpt in the message for debugging', () => {
    expect(httpError(500, 'x'.repeat(500)).message.length).toBeLessThan(300);
  });
});

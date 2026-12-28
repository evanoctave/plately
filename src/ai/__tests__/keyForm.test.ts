import { adapterFor } from '../analyze';
import {
  initialKeyFormState,
  isCustomModel,
  keyFormReducer,
  messageFor,
  persistKey,
  verifyKey,
  type KeyFormState,
} from '../keyForm';
import { saveKey } from '../keyStore';
import { AiError } from '../types';
import { useAiProvider } from '../../state/useAiProvider';

// useAiProvider persists through AsyncStorage, whose native module is absent here.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

// analyze.ts pulls in the image pipeline just to hand back an adapter.
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => ({ deleteAsync: jest.fn() }));
jest.mock('../keyStore', () => ({ saveKey: jest.fn() }));
jest.mock('../providers/openai', () => ({ openai: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/gemini', () => ({ gemini: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/anthropic', () => ({ anthropic: { analyze: jest.fn(), testKey: jest.fn() } }));

const mockSaveKey = jest.mocked(saveKey);
const mockTestKey = jest.mocked(adapterFor('openai').testKey);

const VERIFIED: KeyFormState = {
  provider: 'openai',
  model: 'gpt-4o-mini',
  apiKey: 'sk-live-abcd',
  testing: false,
  verified: true,
  error: null,
};

/** The provider/model/key a test result carries, matching VERIFIED. */
const TESTED = { provider: 'openai' as const, model: 'gpt-4o-mini', apiKey: 'sk-live-abcd' };

describe('initialKeyFormState', () => {
  it('defaults to OpenAI and its cheapest model when nothing is saved', () => {
    expect(initialKeyFormState(null, null)).toEqual({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: '',
      testing: false,
      verified: false,
      error: null,
    });
  });

  it('starts from the saved provider and model', () => {
    const s = initialKeyFormState('anthropic', 'claude-sonnet-4-6');
    expect(s.provider).toBe('anthropic');
    expect(s.model).toBe('claude-sonnet-4-6');
  });

  it('falls back to the provider default when only the provider is saved', () => {
    expect(initialKeyFormState('gemini', null).model).toBe('gemini-3.5-flash-lite');
  });
});

describe('keyFormReducer', () => {
  it('pickProvider resets the model, drops the key, and invalidates verification', () => {
    const next = keyFormReducer(VERIFIED, { type: 'pickProvider', provider: 'gemini' });
    expect(next.provider).toBe('gemini');
    expect(next.model).toBe('gemini-3.5-flash-lite');
    expect(next.apiKey).toBe('');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
  });

  it('pickModel invalidates verification but keeps the key', () => {
    const next = keyFormReducer(VERIFIED, { type: 'pickModel', model: 'gpt-4o' });
    expect(next.model).toBe('gpt-4o');
    expect(next.apiKey).toBe('sk-live-abcd');
    expect(next.verified).toBe(false);
  });

  it('setApiKey invalidates verification and clears the error', () => {
    const errored = { ...VERIFIED, verified: false, error: 'That key was rejected.' };
    const next = keyFormReducer(errored, { type: 'setApiKey', apiKey: 'sk-live-efgh' });
    expect(next.apiKey).toBe('sk-live-efgh');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
  });

  it('testStart clears the previous error', () => {
    const errored = { ...VERIFIED, verified: false, error: 'Could not reach the provider.' };
    const next = keyFormReducer(errored, { type: 'testStart' });
    expect(next.testing).toBe(true);
    expect(next.error).toBeNull();
  });

  it('testOk verifies and stops the spinner', () => {
    const testing = { ...VERIFIED, testing: true, verified: false };
    expect(keyFormReducer(testing, { type: 'testOk', ...TESTED })).toMatchObject({
      testing: false, verified: true, error: null,
    });
  });

  it('testFail records the message and leaves the form unverified', () => {
    const testing = { ...VERIFIED, testing: true, verified: false };
    expect(keyFormReducer(testing, { type: 'testFail', ...TESTED, error: 'nope' })).toMatchObject({
      testing: false, verified: false, error: 'nope',
    });
  });

  // Without this the user could switch provider mid-test, land a stale pass on
  // a now-empty key, and save that empty string to the keychain.
  it('ignores a testOk for a provider the user has already switched away from', () => {
    const switched = { ...VERIFIED, provider: 'gemini' as const, apiKey: '', testing: true, verified: false };
    expect(keyFormReducer(switched, { type: 'testOk', ...TESTED })).toBe(switched);
  });

  it('ignores a testOk for a key the user has since edited', () => {
    const edited = { ...VERIFIED, apiKey: 'sk-live-abcde', testing: true, verified: false };
    expect(keyFormReducer(edited, { type: 'testOk', ...TESTED })).toBe(edited);
  });

  it('ignores a testFail for a model the user has since changed', () => {
    const edited = { ...VERIFIED, model: 'gpt-4o', testing: true, verified: false };
    expect(keyFormReducer(edited, { type: 'testFail', ...TESTED, error: 'nope' })).toBe(edited);
  });

  it('clearEntry wipes the key out of memory', () => {
    const next = keyFormReducer(VERIFIED, { type: 'clearEntry' });
    expect(next.apiKey).toBe('');
    expect(next.verified).toBe(false);
    expect(next.error).toBeNull();
    expect(next.provider).toBe('openai');
  });
});

describe('isCustomModel', () => {
  it('is false for a model the list offers', () => {
    expect(isCustomModel('openai', 'gpt-4o')).toBe(false);
  });

  it('is true for a typed id', () => {
    expect(isCustomModel('openai', 'gpt-5-turbo-experimental')).toBe(true);
  });

  it('is true for the empty string the "Other model" row lands on', () => {
    expect(isCustomModel('gemini', '')).toBe(true);
  });
});

describe('messageFor', () => {
  it('names a rejected key', () => {
    expect(messageFor(new AiError('invalid_key'))).toMatch(/rejected/i);
  });

  it('distinguishes an exhausted account from a bad key', () => {
    expect(messageFor(new AiError('quota'))).toMatch(/quota or credit/i);
  });

  it('blames the model id, not the key, for no_vision', () => {
    expect(messageFor(new AiError('no_vision'))).toMatch(/model id/i);
  });

  it('passes an HTTP body through, since the provider says more than we can', () => {
    expect(messageFor(new AiError('bad_response', 'HTTP 418 teapot'))).toContain('HTTP 418 teapot');
  });

  it('falls back to a generic retry for a non-AiError', () => {
    expect(messageFor(new TypeError('boom'))).toBe('Could not verify the key. Try again.');
  });
});

describe('verifyKey', () => {
  beforeEach(() => {
    mockTestKey.mockReset();
  });

  it('resolves when the adapter accepts the key', async () => {
    mockTestKey.mockResolvedValue(undefined);
    await expect(verifyKey('openai', 'gpt-4o-mini', '  sk-live-abcd  ')).resolves.toBeUndefined();
    expect(mockTestKey).toHaveBeenCalledWith('sk-live-abcd', 'gpt-4o-mini');
  });

  it('substitutes the provider default for a blank model', async () => {
    mockTestKey.mockResolvedValue(undefined);
    await verifyKey('openai', '   ', 'sk-live-abcd');
    expect(mockTestKey).toHaveBeenCalledWith('sk-live-abcd', 'gpt-4o-mini');
  });

  it('rejects as a network error when the provider never answers', async () => {
    jest.useFakeTimers();
    mockTestKey.mockImplementation(() => new Promise(() => {}));

    const pending = verifyKey('openai', 'gpt-4o-mini', 'sk-live-abcd');
    const assertion = expect(pending).rejects.toMatchObject({ code: 'network' });
    jest.advanceTimersByTime(15_000);
    await assertion;

    jest.useRealTimers();
  });
});

describe('persistKey', () => {
  beforeEach(() => {
    mockSaveKey.mockReset().mockResolvedValue(undefined);
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
  });

  it('writes the key to the keychain and records the provider and model', async () => {
    await persistKey('anthropic', 'claude-sonnet-4-6', 'sk-ant-abcd');

    expect(mockSaveKey).toHaveBeenCalledWith('anthropic', 'sk-ant-abcd');
    const s = useAiProvider.getState();
    expect(s.provider).toBe('anthropic');
    expect(s.model).toBe('claude-sonnet-4-6');
    expect(s.keyVerifiedAt).toBeGreaterThan(0);
  });
});

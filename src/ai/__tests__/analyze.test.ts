const mockManipulate = jest.fn(async () => ({ uri: 'file:///tmp/resized.jpg', base64: 'ENCODED' }));
const mockDelete = jest.fn(async () => undefined);

// useAiProvider persists through AsyncStorage, whose native module is absent here.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: (...args: unknown[]) => mockManipulate(...(args as [])),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system', () => ({
  deleteAsync: (...args: unknown[]) => mockDelete(...(args as [])),
}));

const mockGetKey = jest.fn<Promise<string | null>, [string]>(async () => 'sk-test');
jest.mock('../keyStore', () => ({ getKey: (p: string) => mockGetKey(p) }));

const mockAnalyze = jest.fn();
jest.mock('../providers/openai', () => ({ openai: { analyze: (r: unknown) => mockAnalyze(r), testKey: jest.fn() } }));
jest.mock('../providers/gemini', () => ({ gemini: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/anthropic', () => ({ anthropic: { analyze: jest.fn(), testKey: jest.fn() } }));

import { analyzeMeal } from '../analyze';
import { useAiProvider } from '../../state/useAiProvider';
import { AiError, type AiEstimate } from '../types';
import { ZERO_NUTRITION } from '../../data/nutrients';

const ESTIMATE: AiEstimate = {
  foodName: 'Pad thai',
  grams: 380,
  confidence: 0.7,
  provider: 'openai',
  model: 'gpt-4o-mini',
  nutrition: { ...ZERO_NUTRITION, calories: 720 },
};

describe('analyzeMeal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetKey.mockResolvedValue('sk-test');
    mockManipulate.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: 'ENCODED' });
    useAiProvider.setState({ provider: 'openai', model: 'gpt-4o-mini', keyVerifiedAt: Date.now() });
  });

  it('throws no_key when no provider is configured', async () => {
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'no_key' });
    expect(mockAnalyze).not.toHaveBeenCalled();
  });

  it('throws no_key when the keychain has no key for the provider', async () => {
    mockGetKey.mockResolvedValue(null);
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'no_key' });
  });

  it('encodes the photo before dispatching', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg');

    expect(mockManipulate).toHaveBeenCalledWith(
      'file:///photo.jpg',
      [{ resize: { width: 768 } }],
      expect.objectContaining({ base64: true, compress: 0.7 }),
    );
    expect(mockAnalyze).toHaveBeenCalledWith(expect.objectContaining({ base64: 'ENCODED', key: 'sk-test' }));
  });

  it('deletes the temp resized file', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg', { idempotent: true });
  });

  it('returns the estimate on success', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await expect(analyzeMeal('file:///photo.jpg')).resolves.toEqual(ESTIMATE);
  });

  it('retries once with strict mode after a bad_response', async () => {
    mockAnalyze
      .mockRejectedValueOnce(new AiError('bad_response'))
      .mockResolvedValueOnce(ESTIMATE);

    await expect(analyzeMeal('file:///photo.jpg')).resolves.toEqual(ESTIMATE);
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
    expect(mockAnalyze.mock.calls[0][0]).toMatchObject({ strict: false });
    expect(mockAnalyze.mock.calls[1][0]).toMatchObject({ strict: true });
  });

  it('gives up after one retry', async () => {
    mockAnalyze.mockRejectedValue(new AiError('bad_response'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'bad_response' });
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
  });

  it('does not retry an invalid key', async () => {
    mockAnalyze.mockRejectedValue(new AiError('invalid_key'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'invalid_key' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('does not retry an exhausted quota', async () => {
    mockAnalyze.mockRejectedValue(new AiError('quota'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'quota' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('maps an encoding failure to bad_response', async () => {
    mockManipulate.mockResolvedValue({ uri: 'file:///tmp/resized.jpg', base64: undefined as never });
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('wraps an unexpected throw as bad_response rather than leaking it', async () => {
    mockAnalyze.mockRejectedValue(new Error('kaboom'));
    await expect(analyzeMeal('file:///photo.jpg')).rejects.toBeInstanceOf(AiError);
  });
});

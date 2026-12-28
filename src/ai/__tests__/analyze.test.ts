import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';

import { analyzeMeal } from '../analyze';
import { getKey } from '../keyStore';
import { openai } from '../providers/openai';
import { AiError, type AiEstimate } from '../types';
import { useAiProvider } from '../../state/useAiProvider';
import { ZERO_NUTRITION } from '../../data/nutrients';

// useAiProvider persists through AsyncStorage, whose native module is absent here.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => ({ deleteAsync: jest.fn() }));
jest.mock('../keyStore', () => ({ getKey: jest.fn() }));
jest.mock('../providers/openai', () => ({ openai: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/gemini', () => ({ gemini: { analyze: jest.fn(), testKey: jest.fn() } }));
jest.mock('../providers/anthropic', () => ({ anthropic: { analyze: jest.fn(), testKey: jest.fn() } }));

const mockManipulate = jest.mocked(ImageManipulator.manipulateAsync);
const mockDelete = jest.mocked(FileSystem.deleteAsync);
const mockGetKey = jest.mocked(getKey);
const mockAnalyze = jest.mocked(openai.analyze);

const RESIZED = { uri: 'file:///tmp/resized.jpg', width: 768, height: 768, base64: 'ENCODED' };

const ESTIMATE: AiEstimate = {
  foodName: 'Pad thai',
  grams: 380,
  confidence: 0.7,
  provider: 'openai',
  model: 'gpt-4o-mini',
  nutrition: { ...ZERO_NUTRITION, calories: 720 },
  components: [],
};

describe('analyzeMeal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetKey.mockResolvedValue('sk-test');
    mockManipulate.mockResolvedValue(RESIZED);
    mockDelete.mockResolvedValue(undefined);
    useAiProvider.setState({ provider: 'openai', model: 'gpt-4o-mini', keyVerifiedAt: Date.now() });
  });

  it('throws no_key when no provider is configured', async () => {
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'no_key' });
    expect(mockAnalyze).not.toHaveBeenCalled();
  });

  it('does not fetch a key or encode a photo when the configured provider differs from the approved provider', async () => {
    await expect(analyzeMeal('file:///photo.jpg', 'gemini')).rejects.toMatchObject({ code: 'no_key' });
    expect(mockGetKey).not.toHaveBeenCalled();
    expect(mockManipulate).not.toHaveBeenCalled();
  });

  it('throws no_key when the keychain has no key for the provider', async () => {
    mockGetKey.mockResolvedValue(null);
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'no_key' });
  });

  it('encodes the photo before dispatching', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg', 'openai');

    expect(mockManipulate).toHaveBeenCalledWith(
      'file:///photo.jpg',
      [{ resize: { width: 768 } }],
      expect.objectContaining({ base64: true, compress: 0.7 }),
    );
    expect(mockAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ base64: 'ENCODED', key: 'sk-test' }),
    );
  });

  it('deletes the temp resized file', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await analyzeMeal('file:///photo.jpg', 'openai');
    expect(mockDelete).toHaveBeenCalledWith('file:///tmp/resized.jpg', { idempotent: true });
  });

  it('returns the estimate on success', async () => {
    mockAnalyze.mockResolvedValue(ESTIMATE);
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).resolves.toEqual(ESTIMATE);
  });

  it('retries once with strict mode after a bad_response', async () => {
    mockAnalyze
      .mockRejectedValueOnce(new AiError('bad_response'))
      .mockResolvedValueOnce(ESTIMATE);

    await expect(analyzeMeal('file:///photo.jpg', 'openai')).resolves.toEqual(ESTIMATE);
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
    expect(mockAnalyze).toHaveBeenNthCalledWith(1, expect.objectContaining({ strict: false }));
    expect(mockAnalyze).toHaveBeenNthCalledWith(2, expect.objectContaining({ strict: true }));
  });

  it('gives up after one retry', async () => {
    mockAnalyze.mockRejectedValue(new AiError('bad_response'));
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'bad_response' });
    expect(mockAnalyze).toHaveBeenCalledTimes(2);
  });

  it('does not retry an invalid key', async () => {
    mockAnalyze.mockRejectedValue(new AiError('invalid_key'));
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'invalid_key' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('does not retry an exhausted quota', async () => {
    mockAnalyze.mockRejectedValue(new AiError('quota'));
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'quota' });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('maps an encoding failure to bad_response', async () => {
    mockManipulate.mockResolvedValue({ ...RESIZED, base64: undefined });
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('wraps an unexpected throw as bad_response rather than leaking it', async () => {
    mockAnalyze.mockRejectedValue(new Error('kaboom'));
    await expect(analyzeMeal('file:///photo.jpg', 'openai')).rejects.toBeInstanceOf(AiError);
  });
});

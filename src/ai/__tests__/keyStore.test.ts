// eslint-disable-next-line @typescript-eslint/no-require-imports
const SecureStore = require('expo-secure-store');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const AsyncStorage = require('@react-native-async-storage/async-storage');

const mockSecureStore = new Map<string, string>();
const mockAsyncStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

import { saveKey, getKey, clearKey, clearAllKeys, maskKey } from '../keyStore';

describe('keyStore', () => {
  beforeEach(() => {
    mockSecureStore.clear();
    mockAsyncStore.clear();

    SecureStore.getItemAsync.mockImplementation(async (k: string) => mockSecureStore.get(k) ?? null);
    SecureStore.setItemAsync.mockImplementation(async (k: string, v: string) => void mockSecureStore.set(k, v));
    SecureStore.deleteItemAsync.mockImplementation(async (k: string) => void mockSecureStore.delete(k));

    AsyncStorage.getItem.mockImplementation(async (k: string) => mockAsyncStore.get(k) ?? null);
    AsyncStorage.setItem.mockImplementation(async (k: string, v: string) => void mockAsyncStore.set(k, v));
    AsyncStorage.removeItem.mockImplementation(async (k: string) => void mockAsyncStore.delete(k));
  });

  it('round-trips a key per provider', async () => {
    await saveKey('openai', 'sk-test-openai');
    await saveKey('anthropic', 'sk-ant-test');
    await expect(getKey('openai')).resolves.toBe('sk-test-openai');
    await expect(getKey('anthropic')).resolves.toBe('sk-ant-test');
  });

  it('returns null when no key is saved', async () => {
    await expect(getKey('gemini')).resolves.toBeNull();
  });

  it('never writes a key to AsyncStorage', async () => {
    await saveKey('openai', 'sk-super-secret');
    expect([...mockAsyncStore.values()].join('|')).not.toContain('sk-super-secret');
    expect(mockAsyncStore.size).toBe(0);
  });

  it('stores with device-only keychain accessibility', async () => {
    await saveKey('openai', 'sk-test');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      expect.any(String),
      'sk-test',
      { keychainAccessible: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY' },
    );
  });

  it('trims surrounding whitespace on save', async () => {
    await saveKey('openai', '  sk-test  \n');
    await expect(getKey('openai')).resolves.toBe('sk-test');
  });

  it('clearKey removes only that provider', async () => {
    await saveKey('openai', 'a');
    await saveKey('gemini', 'b');
    await clearKey('openai');
    await expect(getKey('openai')).resolves.toBeNull();
    await expect(getKey('gemini')).resolves.toBe('b');
  });

  it('clearAllKeys removes every provider', async () => {
    await saveKey('openai', 'a');
    await saveKey('gemini', 'b');
    await saveKey('anthropic', 'c');
    await clearAllKeys();
    expect(mockSecureStore.size).toBe(0);
  });

  it('maskKey shows only the last four characters', () => {
    expect(maskKey('sk-proj-abcdef1234')).toBe('••••1234');
    expect(maskKey('abc')).toBe('••••');
  });
});

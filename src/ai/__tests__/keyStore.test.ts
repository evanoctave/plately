import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { saveKey, getKey, clearKey, clearAllKeys, maskKey } from '../keyStore';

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

const mockSecureStore = new Map<string, string>();
const mockAsyncStore = new Map<string, string>();

describe('keyStore', () => {
  beforeEach(() => {
    mockSecureStore.clear();
    mockAsyncStore.clear();

    jest.mocked(SecureStore.getItemAsync).mockImplementation(async (k) => mockSecureStore.get(k) ?? null);
    jest.mocked(SecureStore.setItemAsync).mockImplementation(async (k, v) => void mockSecureStore.set(k, v));
    jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (k) => void mockSecureStore.delete(k));

    jest.mocked(AsyncStorage.getItem).mockImplementation(async (k) => mockAsyncStore.get(k) ?? null);
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (k, v) => void mockAsyncStore.set(k, v));
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (k) => void mockAsyncStore.delete(k));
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
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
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
    // Never reveal the whole value, however short it is.
    expect(maskKey('abcd')).toBe('••••');
  });
});

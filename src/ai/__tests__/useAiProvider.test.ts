import { useAiProvider } from '../../state/useAiProvider';

const mockAsyncStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockAsyncStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => void mockAsyncStore.set(k, v)),
  removeItem: jest.fn(async (k: string) => void mockAsyncStore.delete(k)),
}));

describe('useAiProvider', () => {
  beforeEach(() => {
    mockAsyncStore.clear();
    useAiProvider.setState({ provider: null, model: null, keyVerifiedAt: null });
  });

  it('starts unconfigured', () => {
    const s = useAiProvider.getState();
    expect(s.provider).toBeNull();
    expect(s.isConfigured()).toBe(false);
  });

  it('setConfigured records provider, model, and verification time', () => {
    useAiProvider.getState().setConfigured('openai', 'gpt-4o-mini');
    const s = useAiProvider.getState();
    expect(s.provider).toBe('openai');
    expect(s.model).toBe('gpt-4o-mini');
    expect(s.keyVerifiedAt).toBeGreaterThan(0);
    expect(s.isConfigured()).toBe(true);
  });

  it('falls back to the provider default when no model is given', () => {
    useAiProvider.getState().setConfigured('anthropic', '');
    expect(useAiProvider.getState().model).toBe('claude-haiku-4-5-20251001');
  });

  it('clear resets every field', () => {
    useAiProvider.getState().setConfigured('gemini', 'gemini-2.0-flash');
    useAiProvider.getState().clear();
    const s = useAiProvider.getState();
    expect(s.provider).toBeNull();
    expect(s.model).toBeNull();
    expect(s.keyVerifiedAt).toBeNull();
    expect(s.isConfigured()).toBe(false);
  });

  it('never holds an api key field', () => {
    useAiProvider.getState().setConfigured('openai', 'gpt-4o-mini');
    expect(JSON.stringify(useAiProvider.getState())).not.toMatch(/apiKey|"key"/);
  });
});

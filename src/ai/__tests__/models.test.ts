import { AI_PROVIDERS, DEFAULT_MODELS, MODEL_OPTIONS } from '../types';

describe('MODEL_OPTIONS', () => {
  it('offers at least one model for every provider', () => {
    for (const provider of AI_PROVIDERS) {
      expect(MODEL_OPTIONS[provider].length).toBeGreaterThan(0);
    }
  });

  it('leads with the default, so the preselected row is the cheapest one', () => {
    for (const provider of AI_PROVIDERS) {
      expect(MODEL_OPTIONS[provider][0]?.id).toBe(DEFAULT_MODELS[provider]);
    }
  });

  it('lists no model id twice', () => {
    for (const provider of AI_PROVIDERS) {
      const ids = MODEL_OPTIONS[provider].map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

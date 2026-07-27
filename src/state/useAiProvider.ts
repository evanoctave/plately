// =============================================================================
// state/useAiProvider — which AI provider the user selected, if any
// =============================================================================
// Deliberately holds no key material. The key lives in the device keychain via
// ai/keyStore; this store only records which provider and model to route to,
// so the persisted AsyncStorage blob stays safe to read.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_MODELS, type AiProvider } from '../ai/types';

type AiProviderState = {
  provider: AiProvider | null;
  model: string | null;
  keyVerifiedAt: number | null;
  isConfigured: () => boolean;
  setConfigured: (provider: AiProvider, model: string) => void;
  clear: () => void;
};

export const useAiProvider = create<AiProviderState>()(
  persist(
    (set, get) => ({
      provider: null,
      model: null,
      keyVerifiedAt: null,
      isConfigured: () => get().provider !== null,
      setConfigured: (provider, model) =>
        set({
          provider,
          model: model.trim() || DEFAULT_MODELS[provider],
          keyVerifiedAt: Date.now(),
        }),
      clear: () => set({ provider: null, model: null, keyVerifiedAt: null }),
    }),
    {
      name: 'evoeat.ai.provider',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ provider: s.provider, model: s.model, keyVerifiedAt: s.keyVerifiedAt }),
    },
  ),
);

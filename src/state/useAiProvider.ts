// =============================================================================
// state/useAiProvider — which AI provider the user selected, if any
// =============================================================================
// Deliberately holds no key material. The key lives in the device keychain via
// ai/keyStore; this store only records which provider and model to route to,
// so the persisted AsyncStorage blob stays safe to read.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { resolveAiModel, type AiProvider } from '../ai/types';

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
          model: resolveAiModel(provider, model),
          keyVerifiedAt: Date.now(),
        }),
      clear: () => set({ provider: null, model: null, keyVerifiedAt: null }),
    }),
    {
      name: 'evoeat.ai.provider',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      migrate: (persisted) => {
        const saved = persisted as Pick<AiProviderState, 'provider' | 'model' | 'keyVerifiedAt'> | undefined;
        if (!saved?.provider) return saved;
        const model = resolveAiModel(saved.provider, saved.model);
        return { ...saved, model, keyVerifiedAt: model === saved.model ? saved.keyVerifiedAt : null };
      },
      partialize: (s) => ({ provider: s.provider, model: s.model, keyVerifiedAt: s.keyVerifiedAt }),
    },
  ),
);

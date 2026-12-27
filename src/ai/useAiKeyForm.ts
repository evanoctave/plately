// =============================================================================
// ai/useAiKeyForm — React binding for the key-entry state machine
// =============================================================================
// Holds no rules. Every decision lives in ai/keyForm so it can be tested
// without a renderer; this file only wires that machine to React and owns the
// two async edges.

import { useCallback, useReducer } from 'react';

import {
  initialKeyFormState,
  isCustomModel,
  keyFormReducer,
  messageFor,
  persistKey,
  verifyKey,
} from './keyForm';
import type { AiProvider } from './types';
import { useAiProvider } from '../state/useAiProvider';

export function useAiKeyForm() {
  const savedProvider = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);

  const [state, dispatch] = useReducer(
    keyFormReducer,
    initialKeyFormState(savedProvider, savedModel),
  );

  const pickProvider = useCallback(
    (provider: AiProvider) => dispatch({ type: 'pickProvider', provider }),
    [],
  );
  const pickModel = useCallback(
    (model: string) => dispatch({ type: 'pickModel', model }),
    [],
  );
  const setApiKey = useCallback(
    (apiKey: string) => dispatch({ type: 'setApiKey', apiKey }),
    [],
  );
  const clearEntry = useCallback(() => dispatch({ type: 'clearEntry' }), []);

  const test = useCallback(async () => {
    const { provider, model, apiKey } = state;
    dispatch({ type: 'testStart' });
    try {
      await verifyKey(provider, model, apiKey);
      dispatch({ type: 'testOk', provider, model, apiKey });
    } catch (e) {
      dispatch({ type: 'testFail', provider, model, apiKey, error: messageFor(e) });
    }
  }, [state]);

  // Returns false when the keychain write fails, so a caller that advances on
  // success does not advance past a key that was never stored.
  const save = useCallback(async () => {
    const { provider, model, apiKey } = state;
    try {
      await persistKey(provider, model, apiKey);
    } catch (e) {
      dispatch({ type: 'testFail', provider, model, apiKey, error: messageFor(e) });
      return false;
    }
    dispatch({ type: 'clearEntry' });
    return true;
  }, [state]);

  return {
    ...state,
    customModel: isCustomModel(state.provider, state.model),
    pickProvider,
    pickModel,
    setApiKey,
    clearEntry,
    test,
    save,
  };
}

export type AiKeyForm = ReturnType<typeof useAiKeyForm>;

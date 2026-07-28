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
    dispatch({ type: 'testStart' });
    try {
      await verifyKey(state.provider, state.model, state.apiKey);
      dispatch({ type: 'testOk' });
    } catch (e) {
      dispatch({ type: 'testFail', error: messageFor(e) });
    }
  }, [state.provider, state.model, state.apiKey]);

  const save = useCallback(async () => {
    await persistKey(state.provider, state.model, state.apiKey);
    dispatch({ type: 'clearEntry' });
  }, [state.provider, state.model, state.apiKey]);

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

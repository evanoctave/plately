// =============================================================================
// AiProviderScreen — Bring-your-own-key setup
// =============================================================================
// The user pastes an API key for a provider account they hold. Note that a
// Claude Pro or ChatGPT Plus subscription does NOT include API access — those
// are separate products with separate billing, which the copy spells out.
// "Test" sends
// a 1-token text-only request so verification costs effectively nothing, and
// Save only unlocks after that succeeds — a key that cannot be verified is a
// key that will fail silently at the worst moment.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '../components/Button';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font, radius } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { adapterFor } from '../ai/analyze';
import { clearKey, getKey, maskKey, saveKey } from '../ai/keyStore';
import {
  AI_PROVIDERS,
  AiError,
  DEFAULT_MODELS,
  MODEL_OPTIONS,
  PROVIDER_LABELS,
  type AiProvider,
} from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';

const KEY_HELP: Record<AiProvider, string> = {
  openai:
    'Create a key at platform.openai.com. Needs billing set up — a ChatGPT Plus subscription does not include API access.',
  gemini:
    'Create a key in Google AI Studio. The free tier includes vision models, so no billing is required.',
  anthropic:
    'Create a key at console.anthropic.com. Needs prepaid credit — a Claude Pro subscription does not include API access.',
};

// testKey takes no abort signal, so a hung connection would spin forever.
const TEST_TIMEOUT_MS = 15_000;

function withTimeout(work: Promise<void>): Promise<void> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new AiError('network', 'Verification timed out')), TEST_TIMEOUT_MS),
    ),
  ]);
}

function messageFor(error: unknown): string {
  if (!(error instanceof AiError)) return 'Could not verify the key. Try again.';
  switch (error.code) {
    case 'invalid_key': return 'That key was rejected. Check for a typo or an expired key.';
    case 'quota': return 'The key works, but the account has no remaining quota or credit.';
    case 'no_vision': return 'That model id was not found. Check the spelling.';
    case 'network': return 'Could not reach the provider. Check your connection.';
    // The body is already credential-redacted, and the provider's own wording
    // says far more than a generic retry prompt can.
    default: return error.message.startsWith('HTTP')
      ? `Could not verify the key. ${error.message}`
      : 'Could not verify the key. Try again.';
  }
}

export function AiProviderScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const saved = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);
  const verifiedAt = useAiProvider((s) => s.keyVerifiedAt);
  const setConfigured = useAiProvider((s) => s.setConfigured);
  const clearConfigured = useAiProvider((s) => s.clear);

  const [provider, setProvider] = useState<AiProvider>(saved ?? 'openai');
  const [model, setModel] = useState(savedModel ?? DEFAULT_MODELS[saved ?? 'openai']);
  const [apiKey, setApiKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [maskedSaved, setMaskedSaved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!saved) { setMaskedSaved(null); return; }
    void getKey(saved).then((k) => active && setMaskedSaved(k ? maskKey(k) : null));
    return () => { active = false; };
  }, [saved, verifiedAt]);

  // A model id the list doesn't offer means the user typed their own, which is
  // also the state a freshly-pressed "Other model" lands in.
  const customModel = !MODEL_OPTIONS[provider].some((o) => o.id === model);

  const pickModel = (next: string) => {
    setModel(next);
    setVerified(false);
  };

  // Switching provider invalidates any pending verification.
  const pickProvider = (next: AiProvider) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
    setApiKey('');
    setVerified(false);
    setError(null);
  };

  const test = async () => {
    setTesting(true);
    setError(null);
    try {
      await withTimeout(
        adapterFor(provider).testKey(apiKey.trim(), model.trim() || DEFAULT_MODELS[provider]),
      );
      setVerified(true);
    } catch (e) {
      setVerified(false);
      setError(messageFor(e));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    await saveKey(provider, apiKey);
    setConfigured(provider, model);
    setApiKey('');
    setVerified(false);
  };

  const remove = async () => {
    if (saved) await clearKey(saved);
    clearConfigured();
    setApiKey('');
    setVerified(false);
    setError(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        Use your own AI account to analyze meal photos. It estimates the food, the portion, and
        full nutrition — usually far more accurate than the on-device model, and it handles
        restaurant plates and mixed meals.
      </Text>
      <Text style={styles.intro}>
        This needs an API key, which is separate from a Claude Pro or ChatGPT Plus subscription —
        those do not include API access. Gemini has a free tier. OpenAI and Anthropic bill per
        photo, typically well under a cent.
      </Text>
      <Text style={styles.intro}>
        Your key stays on this device and is sent only to the provider you choose. Without a key,
        the app keeps using the free on-device model.
      </Text>

      {saved && (
        <Card style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Ionicons name="checkmark-circle" size={20} color={p.green} />
            <Text style={styles.statusText}>
              {PROVIDER_LABELS[saved]} · {maskedSaved ?? 'key missing'}
            </Text>
          </View>
          <Text style={styles.statusMeta}>
            {MODEL_OPTIONS[saved].find((o) => o.id === savedModel)?.label ?? savedModel}
            {verifiedAt ? ` · verified ${new Date(verifiedAt).toLocaleDateString()}` : ''}
          </Text>
          <Button label="Remove key" variant="secondary" onPress={() => void remove()} />
        </Card>
      )}

      <SectionTitle>{saved ? 'Replace key' : 'Add a key'}</SectionTitle>

      <View style={styles.providerRow}>
        {AI_PROVIDERS.map((option) => {
          const active = option === provider;
          return (
            <Pressable
              key={option}
              onPress={() => pickProvider(option)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {PROVIDER_LABELS[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.formCard}>
        <Text style={styles.label}>API key</Text>
        <TextInput
          value={apiKey}
          onChangeText={(t) => { setApiKey(t); setVerified(false); setError(null); }}
          style={styles.input}
          placeholder="Paste your key"
          placeholderTextColor={p.textFaint}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="API key"
        />

        <Text style={styles.label}>Model</Text>
        {MODEL_OPTIONS[provider].map((option) => {
          const active = option.id === model;
          return (
            <Pressable
              key={option.id}
              onPress={() => pickModel(option.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.modelRow, active && styles.modelRowActive]}
            >
              <View style={styles.modelText}>
                <Text style={styles.modelLabel}>{option.label}</Text>
                <Text style={styles.modelNote}>{option.note}</Text>
              </View>
              {active && <Ionicons name="checkmark" size={20} color={p.green} />}
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => { if (!customModel) pickModel(''); }}
          accessibilityRole="button"
          accessibilityState={{ selected: customModel }}
          style={[styles.modelRow, customModel && styles.modelRowActive]}
        >
          <View style={styles.modelText}>
            <Text style={styles.modelLabel}>Other model</Text>
            <Text style={styles.modelNote}>Type any vision-capable model id.</Text>
          </View>
          {customModel && <Ionicons name="checkmark" size={20} color={p.green} />}
        </Pressable>
        {customModel && (
          <TextInput
            value={model}
            onChangeText={(t) => { setModel(t); setVerified(false); }}
            style={styles.input}
            placeholder="Model id"
            placeholderTextColor={p.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Model id"
          />
        )}

        <Text style={styles.help}>{KEY_HELP[provider]}</Text>

        {error && <Text style={styles.error}>{error}</Text>}
        {verified && <Text style={styles.ok}>Key verified. Save it to start using it.</Text>}

        <Button
          label="Test connection"
          variant="secondary"
          loading={testing}
          onPress={() => void test()}
          disabled={apiKey.trim().length === 0}
        />

        <Button label="Save key" onPress={() => void save()} disabled={!verified} />
      </Card>

      <Text style={styles.footnote}>
        With a key saved, meal photos are sent to your chosen provider and handled under that
        provider&apos;s terms, not ours. Nutrition values are model estimates, not lab measurements.
      </Text>
    </ScrollView>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    intro: { color: p.textMuted, fontSize: font.size.md, lineHeight: 21 },
    statusCard: { gap: spacing.sm },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    statusText: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    statusMeta: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    providerRow: { flexDirection: 'row', gap: spacing.sm },
    chip: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
    },
    chipActive: { backgroundColor: p.green },
    chipText: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    chipTextActive: { color: p.black },
    formCard: { gap: spacing.sm },
    label: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    input: {
      color: p.text,
      fontSize: font.size.md,
      fontFamily: font.family.mono,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    modelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'transparent',
    },
    modelRowActive: { borderColor: p.green },
    modelText: { flex: 1 },
    modelLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    modelNote: { color: p.textFaint, fontSize: font.size.xs, marginTop: 2 },
    help: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
    error: { color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    ok: { color: p.green, fontSize: font.size.sm, lineHeight: 18 },
    footnote: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
  });
}

// =============================================================================
// AiKeyFields — Provider, key, and model inputs, shared by both entry points
// =============================================================================
// Rendered by Settings (AiProviderScreen) and by the onboarding flow. Renders
// no buttons: the two screens place Test and Save very differently, so the
// caller owns them.

import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput } from 'react-native';
import { Icon } from '../components/Icon';

import { spacing, font, radius } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { AI_PROVIDERS, MODEL_OPTIONS, PROVIDER_LABELS, type AiProvider } from '../ai/types';
import type { AiKeyForm } from '../ai/useAiKeyForm';

const KEY_HELP: Record<AiProvider, string> = {
  openai:
    'Create a key at platform.openai.com. Needs billing set up. A ChatGPT Plus subscription does not include API access.',
  gemini:
    'Create a key in Google AI Studio. The free tier includes vision models, so no billing is required.',
  anthropic:
    'Create a key at console.anthropic.com. Needs prepaid credit. A Claude Pro subscription does not include API access.',
};

export function AiKeyFields({ form }: { form: AiKeyForm }) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p, accent), [p, accent]);

  return (
    <View style={styles.wrap}>
      <View style={styles.providerRow}>
        {AI_PROVIDERS.map((option) => {
          const active = option === form.provider;
          return (
            <Pressable
              key={option}
              onPress={() => form.pickProvider(option)}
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

      <Text style={styles.label}>API key</Text>
      <TextInput
        value={form.apiKey}
        onChangeText={form.setApiKey}
        style={styles.input}
        placeholder="Paste your key"
        placeholderTextColor={p.textFaint}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="API key"
      />

      <Text style={styles.label}>Model</Text>
      {MODEL_OPTIONS[form.provider].map((option) => {
        const active = option.id === form.model;
        return (
          <Pressable
            key={option.id}
            onPress={() => form.pickModel(option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.modelRow, active && styles.modelRowActive]}
          >
            <View style={styles.modelText}>
              <Text style={styles.modelLabel}>{option.label}</Text>
              <Text style={styles.modelNote}>{option.note}</Text>
            </View>
            {active && <Icon name="check" size={20} color={accent} />}
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => { if (!form.customModel) form.pickModel(''); }}
        accessibilityRole="button"
        accessibilityState={{ selected: form.customModel }}
        style={[styles.modelRow, form.customModel && styles.modelRowActive]}
      >
        <View style={styles.modelText}>
          <Text style={styles.modelLabel}>Other model</Text>
          <Text style={styles.modelNote}>Type any vision-capable model id.</Text>
        </View>
        {form.customModel && <Icon name="check" size={20} color={accent} />}
      </Pressable>
      {form.customModel && (
        <TextInput
          value={form.model}
          onChangeText={form.pickModel}
          style={styles.input}
          placeholder="Model id"
          placeholderTextColor={p.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Model id"
        />
      )}

      <Text style={styles.help}>{KEY_HELP[form.provider]}</Text>

      {form.error && <Text style={styles.error}>{form.error}</Text>}
      {form.verified && <Text style={styles.ok}>Key verified. Save it to start using it.</Text>}
    </View>
  );
}

function makeStyles(p: Palette, accent: string) {
  return StyleSheet.create({
    wrap: { gap: spacing.sm },
    providerRow: { flexDirection: 'row', gap: spacing.sm },
    chip: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
    },
    chipActive: { backgroundColor: accent },
    chipText: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    chipTextActive: { color: p.onAccent },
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
    modelRowActive: { borderColor: accent },
    modelText: { flex: 1 },
    modelLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    modelNote: { color: p.textFaint, fontSize: font.size.xs, marginTop: 2 },
    help: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
    error: { color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    ok: { color: accent, fontSize: font.size.sm, lineHeight: 18 },
  });
}

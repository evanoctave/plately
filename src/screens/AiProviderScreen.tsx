// =============================================================================
// AiProviderScreen — Bring-your-own-key setup
// =============================================================================
// The user pastes an API key for a provider account they hold. Note that a
// Claude Pro or ChatGPT Plus subscription does NOT include API access — those
// are separate products with separate billing, which the copy spells out.
// "Test" sends a 1-token text-only request so verification costs effectively
// nothing, and Save only unlocks after that succeeds — a key that cannot be
// verified is a key that will fail silently at the worst moment.
//
// The form itself lives in components/AiKeyFields + ai/useAiKeyForm, shared
// with the onboarding flow.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Icon } from '../components/Icon';

import { AiKeyFields } from '../components/AiKeyFields';
import { Button } from '../components/Button';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { clearKey, getKey, maskKey } from '../ai/keyStore';
import { useAiKeyForm } from '../ai/useAiKeyForm';
import { MODEL_OPTIONS, PROVIDER_LABELS } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';

export function AiProviderScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const saved = useAiProvider((s) => s.provider);
  const savedModel = useAiProvider((s) => s.model);
  const verifiedAt = useAiProvider((s) => s.keyVerifiedAt);
  const clearConfigured = useAiProvider((s) => s.clear);

  const form = useAiKeyForm();
  const [maskedSaved, setMaskedSaved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!saved) { setMaskedSaved(null); return; }
    void getKey(saved).then((k) => active && setMaskedSaved(k ? maskKey(k) : null));
    return () => { active = false; };
  }, [saved, verifiedAt]);

  const remove = async () => {
    if (saved) await clearKey(saved);
    clearConfigured();
    form.clearEntry();
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.intro}>
        Connect an OpenAI, Google Gemini, or Anthropic API key to estimate food, portions, and
        nutrition from meal photos. Your provider may charge for API use.
      </Text>
      <Text style={styles.intro}>
        Testing a key sends a short text request to the selected provider. EvoEat stores saved
        keys on this device. You choose whether to send each meal photo or analyze it on your device.
      </Text>

      {saved && (
        <Card style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Icon name="check-circle" size={20} color={p.accent} />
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

      <Card style={styles.formCard}>
        <AiKeyFields form={form} />

        <Button
          label="Test connection"
          variant="secondary"
          loading={form.testing}
          onPress={() => void form.test()}
          disabled={form.apiKey.trim().length === 0}
        />

        <Button label="Save key" onPress={() => void form.save()} disabled={!form.verified} />
      </Card>

      <Text style={styles.footnote}>
        Photos you choose to send are handled under your provider&apos;s terms. Review the estimates
        before logging your meal.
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
    formCard: { gap: spacing.sm },
    footnote: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16 },
  });
}

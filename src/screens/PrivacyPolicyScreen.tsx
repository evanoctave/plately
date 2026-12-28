import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { Icon } from '../components/Icon';

import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import type { RootStackScreenProps } from '../navigation/types';

const SUPPORT_EMAIL = 'evanoctav3@gmail.com';
const LAST_UPDATED = '2026-12-27';

// Bundled in-app so the policy is always available — independent of repo
// visibility or network. Mirrors docs/PRIVACY_POLICY.md.
export function PrivacyPolicyScreen(_props: RootStackScreenProps<'PrivacyPolicy'>) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.updated}>Last updated: {LAST_UPDATED}</Text>
      <Text style={styles.lead}>
        You can use EvoEat as a guest. This policy explains what stays on your device and what the
        services you use receive.
      </Text>

      <Section title="Photos and AI analysis" styles={styles}>
        <Body styles={styles}>
          EvoEat uses the camera or photo library to analyze meals. On-device analysis keeps the
          photo local. A model download may contact GitHub when the model is unavailable locally.
        </Body>
        <Body styles={styles}>
          Connecting an OpenAI, Google Gemini, or Anthropic API key lets you send a meal photo
          to that provider for nutrition estimates. EvoEat asks before each upload and sends the
          photo directly to the named provider. The provider handles it under its own terms and
          privacy policy. Testing a key sends a short text request and the key to that provider.
          Saved keys are stored on your device. You can remove them in Settings.
        </Body>
      </Section>

      <Section title="Accounts and diary sync" styles={styles}>
        <Body styles={styles}>
          Supabase processes account identifiers and email addresses when you sign in. When cloud
          sync is active, Supabase stores diary data linked to your account, including food logs,
          weights, custom foods, favorites, fasting records, meal plans, and goal phases. Sync may
          include a local photo path. The photo file stays on your device.
        </Body>
      </Section>

      <Section title="Barcode lookups" styles={styles}>
        <Body styles={styles}>
          Barcode lookups send the scanned number to Open Food Facts. EvoEat does not sell
          personal information or use it for
          advertising or cross-app tracking.
        </Body>
      </Section>

      <Section title="Retention and deletion" styles={styles}>
        <Body styles={styles}>
          Account and synced data are kept to provide your account and restore your diary. Sign out
          to stop sync. Use Settings → Delete account to remove your account and its synced data,
          or Settings → Erase all data on this device to clear local diary data. For data held by
          your AI provider, use that provider’s privacy controls.
        </Body>
      </Section>

      <Section title="Medical disclaimer" styles={styles}>
        <Body styles={styles}>
          EvoEat provides approximate nutrition estimates for general wellness and informational
          purposes only. It is not a medical device and does not provide medical, dietary, or
          nutritional advice, diagnosis, or treatment. Always consult a qualified healthcare
          professional regarding your diet and health.
        </Body>
      </Section>

      <Section title="Contact" styles={styles}>
        <Pressable
          style={styles.contactRow}
          onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
        >
          <Icon name="envelope" size={18} color={p.accent} />
          <Text style={styles.contactText}>{SUPPORT_EMAIL}</Text>
        </Pressable>
      </Section>
    </ScrollView>
  );
}

function Section({ title, children, styles }: { title: string; children: React.ReactNode; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{title}</Text>
      {children}
    </View>
  );
}

function Body({ children, styles }: { children: React.ReactNode; styles: ReturnType<typeof makeStyles> }) {
  return <Text style={styles.body}>{children}</Text>;
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
    updated: { color: p.textFaint, fontSize: font.size.xs },
    lead: { color: p.textMuted, fontSize: font.size.md, lineHeight: 21 },
    section: { gap: spacing.sm },
    heading: { color: p.text, fontSize: font.size.lg, fontFamily: font.family.uiBold },
    body: { color: p.textMuted, fontSize: font.size.md, lineHeight: 21 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: p.accent, marginTop: 7 },
    bulletText: { flex: 1, color: p.textMuted, fontSize: font.size.md, lineHeight: 21 },
    contactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: p.surface,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    contactText: { color: p.accent, fontSize: font.size.md, fontFamily: font.family.uiMedium },
  });
}

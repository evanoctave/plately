// =============================================================================
// AuthScreen — Account creation / sign-in
// =============================================================================
// Backed by Supabase (see src/auth). Apple, Google, or email + password, with
// inline validation and a loading state on submit. The terms checkbox gates
// every provider. "Continue without an account" keeps local guest mode. On
// success we complete onboarding and reset into the tab navigator.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';
import { isSupabaseConfigured } from '../config/env';
import { signInWithApple, signInWithGoogle, signInWithEmail, signUpWithEmail, isAppleAuthAvailable } from '../auth/actions';
import { validateCredentials } from '../auth/validation';
import type { RootStackScreenProps } from '../navigation/types';

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, height: 44, justifyContent: 'center' },
    backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.sm },
    body: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
    title: { color: p.text, fontSize: 30, fontFamily: font.family.uiBold, letterSpacing: -1 },
    sub: { color: p.textMuted, fontSize: font.size.md, marginTop: spacing.xs, lineHeight: 22 },
    label: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiSemibold, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 6 },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: p.redSoft,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      marginTop: spacing.lg,
    },
    errorText: { flex: 1, color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    input: {
      backgroundColor: p.surface,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: font.size.md,
      fontFamily: font.family.ui,
      color: p.text,
      borderWidth: 1,
      borderColor: p.border,
    },
    providers: { gap: spacing.sm, marginTop: spacing.xl },
    providerBtn: {
      height: 52,
      borderRadius: radius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    providerDark: { backgroundColor: p.text },
    providerLight: { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border },
    providerTextDark: { color: p.bg, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    providerTextLight: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xs },
    orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: p.border },
    orText: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
    guestRow: { alignItems: 'center', paddingVertical: spacing.md },
    guestText: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiMedium },
    linkCenter: { color: p.textMuted, fontSize: font.size.sm, textAlign: 'center', marginTop: spacing.sm, fontFamily: font.family.uiMedium },

    tosRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 2, marginTop: spacing.xl },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: p.textFaint,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    checkboxOn: { backgroundColor: p.text, borderColor: p.text },
    tosText: { flex: 1, color: p.textMuted, fontSize: font.size.sm, lineHeight: 19 },
    tosLink: { color: p.text, fontFamily: font.family.uiSemibold },
    footer: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  });
}

export function AuthScreen({ navigation, route }: RootStackScreenProps<'Auth'>) {
  const p = useTheme();
  const m = useMotion();
  const mode = route.params?.mode ?? 'signup';
  const setAccount = useSettings((s) => s.setAccount);
  const completeOnboarding = useSettings((s) => s.completeOnboarding);
  const configured = isSupabaseConfigured();
  const styles = useMemo(() => makeStyles(p), [p]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [agreedTos, setAgreedTos] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void isAppleAuthAvailable().then(setAppleAvailable);
  }, []);

  const enterApp = () => {
    completeOnboarding();
    navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
  };

  const guard = (): boolean => {
    if (!agreedTos) {
      setError('Agree to the Terms and Privacy Policy to continue.');
      return false;
    }
    if (!configured) {
      Alert.alert(
        'Accounts not set up',
        'This build has no account service configured. You can continue without an account.',
        [{ text: 'OK' }],
      );
      return false;
    }
    return true;
  };

  const run = async (fn: () => Promise<{ error?: string | null }>) => {
    if (!guard()) return;
    setBusy(true);
    setError(null);
    const { error: err } = await fn();
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    enterApp();
  };

  const emailSubmit = async () => {
    if (!guard()) return;
    const invalid = validateCredentials(email, password, mode === 'signin' ? 'signin' : 'signup');
    if (invalid) {
      setError(invalid.message);
      return;
    }
    await run(() => (mode === 'signin' ? signInWithEmail(email, password) : signUpWithEmail(email, password)));
  };

  const guest = () => {
    setAccount({ provider: 'guest' });
    enterApp();
  };

  const verb = mode === 'signin' ? 'Sign in' : 'Continue';
  const layout = m.reduced ? undefined : LinearTransition.duration(220);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Tap onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back" scaleTo={0.9}>
            <Icon name="arrow-left" size={22} color={p.text} />
          </Tap>
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>{mode === 'signin' ? 'Welcome back' : 'Keep your progress'}</Text>
          <Text style={styles.sub}>
            {mode === 'signin'
              ? 'Sign in to pick up your goals, streak, and diary.'
              : 'An account backs up your diary and syncs it across devices. Optional.'}
          </Text>

          {error && (
            <Animated.View
              style={styles.errorBox}
              entering={m.reduced ? undefined : FadeIn.duration(180)}
              exiting={m.reduced ? undefined : FadeOut.duration(120)}
              accessibilityLiveRegion="polite"
            >
              <Icon name="warning" size={16} color={p.red} />
              <Text style={styles.errorText}>{error}</Text>
            </Animated.View>
          )}

          <Animated.View style={styles.tosRow} layout={layout}>
            <Tap
              onPress={() => setAgreedTos(!agreedTos)}
              haptic="selection"
              hitSlop={8}
              scaleTo={0.9}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreedTos }}
              accessibilityLabel="Agree to the Terms of Service and Privacy Policy"
            >
              <View style={[styles.checkbox, agreedTos && styles.checkboxOn]}>
                {agreedTos && <Icon name="check" size={15} color={p.bg} />}
              </View>
            </Tap>
            <Text style={styles.tosText}>
              I agree to the{' '}
              <Text style={styles.tosLink} onPress={() => navigation.navigate('Terms')}>Terms of Service</Text>
              {' '}and{' '}
              <Text style={styles.tosLink} onPress={() => navigation.navigate('PrivacyPolicy')}>Privacy Policy</Text>.
            </Text>
          </Animated.View>

          {showEmailForm ? (
            <Animated.View style={{ gap: spacing.md, marginTop: spacing.xl }} entering={m.reduced ? undefined : FadeIn.duration(200)} layout={layout}>
              <View>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  placeholderTextColor={p.textFaint}
                  style={styles.input}
                  editable={!busy}
                  maxLength={254}
                  autoFocus
                  accessibilityLabel="Email address"
                />
              </View>
              <View>
                <Text style={styles.label}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  secureTextEntry
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters'}
                  placeholderTextColor={p.textFaint}
                  style={styles.input}
                  editable={!busy}
                  maxLength={128}
                  returnKeyType="go"
                  onSubmitEditing={() => void emailSubmit()}
                  accessibilityLabel="Password"
                />
              </View>
              <Button label={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={() => void emailSubmit()} loading={busy} />
              <Tap onPress={() => { setShowEmailForm(false); setError(null); }} disabled={busy} accessibilityRole="button" scaleTo={1} dimTo={0.6}>
                <Text style={styles.linkCenter}>Other sign-in options</Text>
              </Tap>
            </Animated.View>
          ) : (
            <Animated.View style={styles.providers} layout={layout}>
              {appleAvailable && (
                <Tap
                  onPress={() => void run(signInWithApple)}
                  style={[styles.providerBtn, styles.providerDark]}
                  disabled={busy}
                  haptic="light"
                  accessibilityRole="button"
                  accessibilityLabel={`${verb} with Apple`}
                >
                  <Icon name="apple" size={20} color={p.bg} />
                  <Text style={styles.providerTextDark}>{verb} with Apple</Text>
                </Tap>
              )}

              <Tap
                onPress={() => void run(signInWithGoogle)}
                style={[styles.providerBtn, styles.providerLight]}
                disabled={busy}
                haptic="light"
                accessibilityRole="button"
                accessibilityLabel={`${verb} with Google`}
              >
                <Icon name="google" size={18} color={p.text} />
                <Text style={styles.providerTextLight}>{verb} with Google</Text>
              </Tap>

              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text style={styles.orText}>or</Text>
                <View style={styles.orLine} />
              </View>

              <Tap
                onPress={() => { setShowEmailForm(true); setError(null); }}
                style={[styles.providerBtn, styles.providerLight]}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`${verb} with email`}
              >
                <Icon name="envelope" size={18} color={p.text} />
                <Text style={styles.providerTextLight}>{verb} with email</Text>
              </Tap>

              <Tap onPress={guest} style={styles.guestRow} disabled={busy} accessibilityRole="button" scaleTo={1} dimTo={0.6}>
                <Text style={styles.guestText}>Continue without an account</Text>
              </Tap>
            </Animated.View>
          )}
        </View>

        <View style={styles.footer} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

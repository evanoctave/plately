// =============================================================================
// OnboardingScreen — Landing
// =============================================================================
// First thing a new user sees. The mark, the name, one line on what the app
// does, three concrete promises, and two ways in. Nothing fake on screen: no
// mock numbers, no preview card pretending to be data.

import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Icon, type IconName } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '../components/Logo';
import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { spacing, font, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';
import type { RootStackScreenProps } from '../navigation/types';

const PROMISES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'camera', title: 'Snap a meal', body: 'Recognized on your phone. Photos never leave the device unless you choose.' },
  { icon: 'chart-pie', title: 'See the whole picture', body: 'Calories, macros, water, and eight micronutrients per day.' },
  { icon: 'lock', title: 'Yours to keep', body: 'Works offline. No account required. Export any time.' },
];

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      justifyContent: 'center',
      gap: spacing.xxl,
    },
    hero: { alignItems: 'center', gap: spacing.md },
    brand: {
      color: p.text,
      fontSize: font.size.display,
      fontFamily: font.family.uiBold,
      letterSpacing: -1.8,
      marginTop: spacing.sm,
    },
    tagline: {
      color: p.textMuted,
      fontSize: font.size.md,
      fontFamily: font.family.ui,
      textAlign: 'center',
      lineHeight: 23,
      maxWidth: 300,
    },

    promises: { gap: spacing.lg },
    promise: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    promiseIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    promiseBody: { flex: 1, gap: 2 },
    promiseTitle: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    promiseText: { color: p.textMuted, fontSize: font.size.sm, lineHeight: 19 },

    footer: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.xs },
    signinRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: spacing.md },
    signinFaint: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.ui },
    signinLink: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
  });
}

export function OnboardingScreen({ navigation }: RootStackScreenProps<'Onboarding'>) {
  const p = useTheme();
  const m = useMotion();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p), [p]);
  const enter = (delay: number) => (m.reduced ? undefined : FadeInDown.delay(delay).duration(420));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Animated.View style={styles.hero} entering={m.reduced ? undefined : FadeIn.duration(420)}>
          <Logo size={88} />
          <Text style={styles.brand}>EvoEat</Text>
          <Text style={styles.tagline}>Photo-first nutrition tracking that stays on your phone.</Text>
        </Animated.View>

        <View style={styles.promises}>
          {PROMISES.map((item, i) => (
            <Animated.View key={item.title} style={styles.promise} entering={enter(120 + i * 70)}>
              <View style={[styles.promiseIcon, { backgroundColor: alpha(accent, 0.12) }]}>
                <Icon name={item.icon} size={22} weight="duotone" color={accent} />
              </View>
              <View style={styles.promiseBody}>
                <Text style={styles.promiseTitle}>{item.title}</Text>
                <Text style={styles.promiseText}>{item.body}</Text>
              </View>
            </Animated.View>
          ))}
        </View>
      </View>

      <Animated.View style={styles.footer} entering={enter(360)}>
        <Button label="Get started" onPress={() => navigation.navigate('OnboardingFlow')} />
        <Tap
          onPress={() => navigation.navigate('Auth', { mode: 'signin' })}
          accessibilityRole="button"
          accessibilityLabel="Sign in"
          style={styles.signinRow}
          scaleTo={1}
          dimTo={0.6}
        >
          <Text style={styles.signinFaint}>Already have an account? </Text>
          <Text style={styles.signinLink}>Sign in</Text>
        </Tap>
      </Animated.View>
    </SafeAreaView>
  );
}

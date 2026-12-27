// =============================================================================
// PlusLock — Paywall for EvoEat+ features
// =============================================================================
// Rendered by any Plus-only screen when the user hasn't unlocked EvoEat+.
// Feature glyph, a short pitch, what it does, and one CTA to the EvoEat+ screen.
//
//   if (!plusActive) return <PlusLock icon="hourglass" title="Fasting" ... />;

import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Icon, type IconName } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from './Button';
import { spacing, font, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';

interface PlusLockProps {
  icon: IconName;
  title: string;
  description: string;
  highlights: string[];
  onSeePlus: () => void;
}

export function PlusLock({ icon, title, description, highlights, onSeePlus }: PlusLockProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const accent = useSettings((s) => s.accent);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.content}>
        <View style={[styles.iconWrap, { backgroundColor: alpha(accent, 0.12) }]}>
          <Icon name={icon} size={36} weight="duotone" color={accent} />
          <View style={[styles.lockBadge, { backgroundColor: p.text }]}>
            <Icon name="lock" size={11} color={p.bg} />
          </View>
        </View>

        <View style={[styles.badge, { backgroundColor: alpha(accent, 0.12) }]}>
          <Text style={[styles.badgeText, { color: accent }]}>EvoEat+</Text>
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>

        <View style={styles.highlights}>
          {highlights.map((h) => (
            <View key={h} style={styles.highlightRow}>
              <Icon name="check" size={16} weight="bold" color={accent} />
              <Text style={styles.highlightText}>{h}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <Button label="See what's in EvoEat+" onPress={onSeePlus} />
      </View>
    </SafeAreaView>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm },
    iconWrap: {
      width: 84,
      height: 84,
      borderRadius: radius.xl,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    lockBadge: {
      position: 'absolute',
      bottom: -4,
      right: -4,
      width: 26,
      height: 26,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: p.bg,
    },
    badge: { paddingHorizontal: spacing.sm + 2, paddingVertical: 3, borderRadius: radius.pill },
    badgeText: { fontSize: font.size.xs, fontFamily: font.family.uiBold, letterSpacing: 0.3 },
    title: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, textAlign: 'center', letterSpacing: -0.5 },
    description: {
      color: p.textMuted,
      fontSize: font.size.md,
      lineHeight: 22,
      textAlign: 'center',
      maxWidth: 320,
    },
    highlights: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg, paddingHorizontal: spacing.sm },
    highlightRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
    highlightText: { color: p.text, fontSize: font.size.md, flex: 1 },
    footer: { padding: spacing.lg },
  });
}

// =============================================================================
// EmptyState — "Nothing here yet" that teaches the next step
// =============================================================================
// Icon in a soft disc, a short title, one line of guidance, and an optional
// action. Replaces the scattered emoji + muted-text empties so every list in
// the app goes empty the same way.

import { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from '../components/Icon';

import { Button } from './Button';
import { font, radius, spacing } from '../theme';
import { useTheme } from '../theme/ThemeContext';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
  /** Tighter vertical padding for inline use inside a section. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, hint, action, compact, style }: EmptyStateProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  return (
    <View style={[styles.wrap, compact && styles.compact, style]}>
      <View style={styles.disc}>
        <Icon name={icon} size={26} weight="duotone" color={p.textMuted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {hint && <Text style={styles.hint}>{hint}</Text>}
      {action && (
        <Button label={action.label} onPress={action.onPress} variant="secondary" size="sm" style={styles.action} />
      )}
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    wrap: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl, gap: spacing.xs },
    compact: { paddingVertical: spacing.xl },
    disc: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    title: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold, textAlign: 'center' },
    hint: { color: p.textMuted, fontSize: font.size.sm, textAlign: 'center', lineHeight: 19, maxWidth: 280 },
    action: { marginTop: spacing.md, alignSelf: 'center' },
  });
}

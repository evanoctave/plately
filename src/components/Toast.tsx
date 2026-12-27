// =============================================================================
// ToastHost — Renders the current toast from `state/useToast`
// =============================================================================
// Mounted once in App.tsx, above the navigator. Slides up from just above the
// tab bar, holds, and slides back out. Tapping the body dismisses; the optional
// action (e.g. Undo) runs its handler and dismisses.

import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOutDown, SlideInDown } from 'react-native-reanimated';
import { Icon } from '../components/Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, radius, spacing } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';
import { useToast } from '../state/useToast';

// Height of the custom tab bar (icon + label + home-indicator padding).
const TAB_BAR_CLEARANCE = 88;

export function ToastHost() {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const m = useMotion();
  const insets = useSafeAreaInsets();
  const toast = useToast((s) => s.current);
  const dismiss = useToast((s) => s.dismiss);
  const styles = useMemo(() => makeStyles(p), [p]);

  if (!toast) return null;

  const bottom = Math.max(insets.bottom, spacing.lg) + TAB_BAR_CLEARANCE - spacing.lg;

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom }]}>
      <Animated.View
        key={toast.id}
        entering={m.reduced ? undefined : SlideInDown.springify().damping(20).stiffness(220).mass(0.8)}
        exiting={m.reduced ? undefined : FadeOutDown.duration(180)}
        style={styles.card}
        accessibilityLiveRegion="polite"
      >
        <Pressable onPress={() => dismiss(toast.id)} style={styles.body} accessibilityRole="button">
          <View style={[styles.iconWrap, { backgroundColor: accent }]}>
            <Icon name={toast.icon ?? 'check'} size={14} weight="bold" color={p.onAccent} />
          </View>
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>{toast.title}</Text>
            {toast.detail && (
              <Text style={styles.detail} numberOfLines={1}>{toast.detail}</Text>
            )}
          </View>
        </Pressable>
        {toast.action && (
          <Pressable
            onPress={() => {
              toast.action?.onPress();
              dismiss(toast.id);
            }}
            hitSlop={8}
            style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
          >
            <Text style={styles.actionText}>{toast.action.label}</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    host: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      alignItems: 'center',
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'stretch',
      backgroundColor: p.text,
      borderRadius: radius.lg,
      paddingLeft: spacing.md,
      paddingRight: spacing.sm,
      paddingVertical: spacing.sm + 2,
      gap: spacing.sm,
      shadowColor: p.black,
      shadowOpacity: 0.22,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
    body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
    iconWrap: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1 },
    title: { color: p.bg, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    detail: { color: p.bg, opacity: 0.7, fontSize: font.size.xs, fontFamily: font.family.mono, marginTop: 1 },
    action: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    actionText: { color: p.bg, fontSize: font.size.sm, fontFamily: font.family.uiBold },
  });
}

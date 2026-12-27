// =============================================================================
// QuickAdd — Horizontal strip of one-tap log chips
// =============================================================================
// Renders the suggested foods from `useQuickAdd` as a horizontal scroll of
// compact tiles. Tap logs instantly at the suggested grams (with a haptic);
// long-press opens ConfirmFood to fine-tune. Favorites carry a small star.

import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Icon } from '../components/Icon';

import { Tap } from './Tap';
import { spacing, font, radius, shadow } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { fmtInt } from '../utils/format';
import type { QuickAddItem } from '../state/useQuickAdd';

interface QuickAddProps {
  items: QuickAddItem[];
  onQuickLog: (item: QuickAddItem) => void;
  onOpen: (item: QuickAddItem) => void;
}

export function QuickAdd({ items, onQuickLog, onOpen }: QuickAddProps) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p), [p]);

  if (items.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={styles.scroll}
    >
      {items.map((item) => {
        const kcal = Math.round((item.food.per100g.calories * item.grams) / 100);
        return (
          <Tap
            key={item.food.id}
            onPress={() => onQuickLog(item)}
            onLongPress={() => onOpen(item)}
            haptic="light"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={`Quick add ${item.food.name}, ${kcal} calories`}
            accessibilityHint="Long press to adjust the portion"
            style={styles.chip}
          >
            <View style={styles.chipHeader}>
              {item.favorite ? (
                <Icon name="star" size={12} weight="fill" color={p.amber} />
              ) : (
                <Icon name="clock" size={12} color={p.textFaint} />
              )}
              <View style={[styles.plus, { backgroundColor: accent }]}>
                <Icon name="plus" size={14} weight="bold" color={p.onAccent} />
              </View>
            </View>
            <Text style={styles.chipName} numberOfLines={2}>
              {item.food.name}
            </Text>
            <Text style={styles.chipMeta}>
              {fmtInt(kcal)} kcal · {fmtInt(item.grams)} g
            </Text>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    scroll: { marginHorizontal: -spacing.lg },
    row: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
    chip: {
      width: 136,
      minHeight: 96,
      backgroundColor: p.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      justifyContent: 'space-between',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      ...shadow.card,
    },
    chipHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    plus: { width: 22, height: 22, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    chipName: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.uiSemibold, marginTop: spacing.sm, lineHeight: 17 },
    chipMeta: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.mono, marginTop: 2 },
  });
}

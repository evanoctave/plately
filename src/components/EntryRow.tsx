// =============================================================================
// EntryRow — One row in the diary list
// =============================================================================
// Renders a single `FoodEntry`: photo thumbnail (or a source glyph in a tinted
// square for entries without a photo), name + amount + time, calories on the
// right. Water entries show mL instead of grams and no calorie column.
// Long-press is reserved for the consumer (delete confirmation).

import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Icon, type IconName } from '../components/Icon';

import { Tap } from './Tap';
import { radius, spacing, font, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { fmtInt } from '../utils/format';
import { prettyTime } from '../utils/date';
import type { FoodEntry } from '../db/database';

const SOURCE_ICON: Record<FoodEntry['source'], IconName> = {
  photo: 'camera',
  search: 'search',
  manual: 'pencil',
  water: 'water',
};

interface EntryRowProps {
  entry: FoodEntry;
  onPress?: () => void;
  onLongPress?: () => void;
}

export function EntryRow({ entry, onPress, onLongPress }: EntryRowProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const isWater = entry.source === 'water';
  const glyphColor = isWater ? p.water : p.textMuted;
  const glyphBg = isWater ? alpha(p.water, 0.14) : p.surfaceAlt;

  return (
    <Tap
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      dimDisabled={false}
      scaleTo={0.99}
      dimTo={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${entry.name}, ${isWater ? `${fmtInt(entry.water)} milliliters` : `${fmtInt(entry.calories)} calories`}`}
      style={styles.row}
    >
      {entry.photoUri ? (
        <Image source={{ uri: entry.photoUri }} style={styles.thumb} contentFit="cover" transition={120} />
      ) : (
        <View style={[styles.iconThumb, { backgroundColor: glyphBg }]}>
          <Icon name={SOURCE_ICON[entry.source]} size={20} weight={isWater ? 'fill' : 'duotone'} color={glyphColor} />
        </View>
      )}

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {entry.name}
        </Text>
        <Text style={styles.meta}>
          {isWater ? `${fmtInt(entry.water)} mL` : `${fmtInt(entry.grams)} g`}
          <Text style={styles.metaDot}>  ·  </Text>
          {prettyTime(entry.createdAt)}
        </Text>
      </View>

      {!isWater && (
        <View style={styles.right}>
          <Text style={styles.kcal}>{fmtInt(entry.calories)}</Text>
          <Text style={styles.kcalUnit}>kcal</Text>
        </View>
      )}
    </Tap>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    thumb: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: p.surfaceAlt },
    iconThumb: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, gap: 2 },
    name: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    meta: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    metaDot: { color: p.textFaint },
    right: { alignItems: 'flex-end' },
    kcal: { color: p.text, fontSize: font.size.lg, fontFamily: font.family.monoSemibold, letterSpacing: -0.3 },
    kcalUnit: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
  });
}

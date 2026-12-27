// =============================================================================
// HistoryScreen — Every logged day
// =============================================================================
// One row per day with the calorie total, a thin progress bar against the
// goal, and the entry count. Tap opens DayDetail.

import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { Tap } from '../components/Tap';
import { EmptyState } from '../components/EmptyState';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { getEntriesForDay, getLoggedDays } from '../db/database';
import { sumNutrition, clamp01 } from '../utils/nutrition';
import { prettyDay } from '../utils/date';
import { fmtInt } from '../utils/format';
import { useSettings } from '../state/useSettings';
import { useDiaryRevision } from '../state/useDiary';
import type { TabScreenProps } from '../navigation/types';

interface DaySummary {
  day: string;
  calories: number;
  water: number;
  count: number;
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    title: {
      color: p.text,
      fontSize: font.size.xxl,
      fontFamily: font.family.uiBold,
      letterSpacing: -0.8,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl * 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    rowBody: { flex: 1, gap: 6 },
    topLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    day: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    cal: { color: p.text, fontSize: font.size.md, fontFamily: font.family.monoSemibold },
    calUnit: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
    track: { height: 4, borderRadius: radius.pill, backgroundColor: p.surfaceAlt, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radius.pill },
    meta: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.mono },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border },
  });
}

export function HistoryScreen({ navigation }: TabScreenProps<'History'>) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const goals = useSettings((s) => s.goals);
  const accent = useSettings((s) => s.accent);
  const revision = useDiaryRevision((s) => s.revision);
  const [days, setDays] = useState<DaySummary[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    void revision;
    setLoading(true);
    try {
      const keys = await getLoggedDays();
      const summaries = await Promise.all(
        keys.map(async (day) => {
          const entries = await getEntriesForDay(day);
          const totals = sumNutrition(entries);
          return { day, calories: totals.calories, water: totals.water, count: entries.length };
        }),
      );
      setDays(summaries);
    } finally {
      setLoading(false);
    }
  }, [revision]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const renderItem = ({ item }: { item: DaySummary }) => {
    const ratio = goals.calories > 0 ? item.calories / goals.calories : 0;
    const over = ratio > 1;
    return (
      <Tap
        onPress={() => navigation.navigate('DayDetail', { day: item.day })}
        style={styles.row}
        scaleTo={0.99}
        dimTo={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${prettyDay(item.day)}, ${fmtInt(item.calories)} calories, ${item.count} entries`}
      >
        <View style={styles.rowBody}>
          <View style={styles.topLine}>
            <Text style={styles.day}>{prettyDay(item.day)}</Text>
            <Text style={styles.cal}>
              {fmtInt(item.calories)} <Text style={styles.calUnit}>kcal</Text>
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${clamp01(ratio) * 100}%`, backgroundColor: over ? p.amber : accent }]} />
          </View>
          <Text style={styles.meta}>
            {Math.round(ratio * 100)}% of goal · {item.count} {item.count === 1 ? 'entry' : 'entries'} · {fmtInt(item.water)} mL water
          </Text>
        </View>
        <Icon name="chevron-right" size={17} color={p.textFaint} />
      </Tap>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Text style={styles.title}>History</Text>
      <FlatList
        data={days}
        keyExtractor={(item) => item.day}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={p.textMuted} />}
        ListEmptyComponent={
          loading ? null : (
            <EmptyState
              icon="calendar"
              title="No days logged yet"
              hint="Each day you log a meal or water will show up here."
            />
          )
        }
      />
    </SafeAreaView>
  );
}

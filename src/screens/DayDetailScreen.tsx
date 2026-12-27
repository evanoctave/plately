import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Icon } from '../components/Icon';

import { BigRing } from '../components/Ring';
import { MacroBars } from '../components/MacroBars';
import { MicrosGrid } from '../components/MicrosGrid';
import { EntryRow } from '../components/EntryRow';
import { EmptyState } from '../components/EmptyState';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { useDayLog } from '../state/useDiary';
import { prettyDay } from '../utils/date';
import { fmtInt } from '../utils/format';
import type { RootStackScreenProps } from '../navigation/types';

export function DayDetailScreen({ route }: RootStackScreenProps<'DayDetail'>) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const { day } = route.params;
  const goals = useSettings((s) => s.goals);
  const { entries, totals, loading } = useDayLog(day);
  const foodEntries = entries.filter((e) => e.source !== 'water').length;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>{prettyDay(day)}</Text>

      <Card style={styles.ringCard}>
        <BigRing
          progress={goals.calories > 0 ? totals.calories / goals.calories : 0}
          value={totals.calories}
          goal={goals.calories}
          label="Calories"
          unit="kcal"
          size={148}
        />
        <View style={styles.side}>
          <MacroBars protein={totals.protein} carbs={totals.carbs} fat={totals.fat} goals={goals} />
          <View style={styles.waterRow}>
            <Icon name="water" size={14} weight="fill" color={p.water} />
            <Text style={styles.water}>{fmtInt(totals.water)} mL</Text>
            <Text style={styles.waterGoal}>of {fmtInt(goals.water)}</Text>
          </View>
        </View>
      </Card>

      <SectionTitle>Entries</SectionTitle>
      {entries.length === 0 ? (
        loading ? null : <EmptyState icon="fork-knife" title="Nothing logged this day" compact />
      ) : (
        <Card style={styles.entryList}>
          {entries.map((entry, i) => (
            <View key={entry.id}>
              {i > 0 && <View style={styles.divider} />}
              <EntryRow entry={entry} />
            </View>
          ))}
        </Card>
      )}

      {foodEntries > 0 && (
        <>
          <SectionTitle>Micronutrients</SectionTitle>
          <MicrosGrid nutrition={totals} />
        </>
      )}
    </ScrollView>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    title: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, letterSpacing: -0.8 },
    ringCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    side: { flex: 1, gap: spacing.md },
    waterRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
    water: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.monoSemibold },
    waterGoal: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.mono },
    entryList: { paddingVertical: spacing.xs },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginLeft: 44 + spacing.md },
  });
}

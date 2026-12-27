import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { format, subDays } from 'date-fns';

import { Card, SectionTitle } from '../components/Card';
import { Button } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { EmptyState } from '../components/EmptyState';
import { LineChart, type LinePoint } from '../components/LineChart';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings, kgToDisplay, displayToKg } from '../state/useSettings';
import { addWeight, getWeights, type WeightRow } from '../db/weights';
import { dayKey } from '../utils/date';
import { round } from '../utils/nutrition';

const RANGES = [30, 90] as const;

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
    logRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
    input: {
      flex: 1,
      color: p.text,
      fontSize: font.size.md,
      backgroundColor: p.surface,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    saveBtn: { paddingHorizontal: spacing.lg },
    rangeRow: { flexDirection: 'row', marginTop: spacing.sm },
    rangeControl: { width: 180 },
    statRow: { flexDirection: 'row', gap: spacing.sm },
    stat: { flex: 1, alignItems: 'center', gap: 2 },
    statValue: { fontSize: font.size.xl, fontFamily: font.family.monoBold, letterSpacing: -0.5 },
    statLabel: { color: p.textMuted, fontSize: font.size.xs },
    empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
    emptyText: { color: p.textMuted, fontSize: font.size.md, textAlign: 'center' },
  });
}

export function WeightScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);

  const accent = useSettings((s) => s.accent);
  const unit = useSettings((s) => s.weightUnit);
  const [rows, setRows] = useState<WeightRow[]>([]);
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [input, setInput] = useState('');

  const load = useCallback(async () => {
    const from = dayKey(subDays(new Date(), range - 1));
    setRows(await getWeights(from));
  }, [range]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    const v = parseFloat(input.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(v) || v <= 0) return;
    setInput('');
    await addWeight(dayKey(new Date()), displayToKg(v, unit));
    await load();
  };

  const points: LinePoint[] = rows.map((r) => ({
    label: format(new Date(`${r.day}T00:00:00`), 'M/d'),
    value: round(kgToDisplay(r.kg, unit)),
  }));

  const current = points.at(-1)?.value ?? null;
  const first = points[0]?.value ?? null;
  const delta = current != null && first != null ? round(current - first) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <SectionTitle>Log today ({unit})</SectionTitle>
        <View style={styles.logRow}>
          <TextInput
            style={styles.input}
            keyboardType="decimal-pad"
            placeholder={`Weight in ${unit}`}
            placeholderTextColor={p.textFaint}
            value={input}
            onChangeText={setInput}
            maxLength={6}
          />
          <Button label="Save" onPress={() => void save()}
            style={styles.saveBtn} />
        </View>

        <View style={styles.rangeRow}>
          <Segmented
            size="sm"
            style={styles.rangeControl}
            options={RANGES.map((r) => ({ value: String(r), label: `${r} days` }))}
            value={String(range)}
            onChange={(v) => setRange(Number(v) as (typeof RANGES)[number])}
          />
        </View>

        {points.length === 0 ? (
          <EmptyState icon="scale" title="No weigh-ins yet" hint="Log today's weight above. Weekly check-ins are enough to see a trend." compact />
        ) : (
          <>
            <View style={styles.statRow}>
              <Stat value={`${current} ${unit}`} label="Current" styles={styles} p={p} />
              <Stat
                value={`${delta != null && delta >= 0 ? '+' :
                  ''}${delta} ${unit}`}
                label={`${range}-day change`}
                styles={styles}
                p={p}
              />
            </View>
            <Card>
              <LineChart data={points} unit={unit} color={accent} />
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label, styles, p }: { value: string; label: string; styles: ReturnType<typeof makeStyles>; p: ReturnType<typeof useTheme> }) {
  return (
    <Card style={styles.stat}>
      <Text style={[styles.statValue, { color: p.text }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Card>
  );
}

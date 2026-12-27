import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../components/Card';
import { spacing, font, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { useDiaryRevision } from '../state/useDiary';
import { getAllEntries, getLoggedDays } from '../db/database';
import { getCustomFoods } from '../db/customFoods';
import { computeStreak } from '../utils/stats';
import {
  computeAchievements,
  longestStreak,
  freezeTokens,
  type AchievementProgress,
  type AchievementStats,
} from '../data/achievements';

const EMPTY_STATS: AchievementStats = {
  totalEntries: 0,
  loggedDaysCount: 0,
  currentStreak: 0,
  longestStreak: 0,
  customFoodsCount: 0,
  waterGoalDays: 0,
};

export function AchievementsScreen() {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const accent = useSettings((s) => s.accent);
  const waterGoal = useSettings((s) => s.goals.water);
  const revision = useDiaryRevision((s) => s.revision);
  const [stats, setStats] = useState<AchievementStats>(EMPTY_STATS);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [entries, days, customs] = await Promise.all([getAllEntries(), getLoggedDays(365), getCustomFoods()]);

      const waterByDay = new Map<string, number>();
      for (const e of entries) {
        if (e.water > 0) waterByDay.set(e.day, (waterByDay.get(e.day) ?? 0) + e.water);
      }
      let waterGoalDays = 0;
      for (const total of waterByDay.values()) {
        if (waterGoal > 0 && total >= waterGoal) waterGoalDays += 1;
      }

      const next: AchievementStats = {
        totalEntries: entries.length,
        loggedDaysCount: days.length,
        currentStreak: computeStreak(days),
        longestStreak: longestStreak(days),
        customFoodsCount: customs.length,
        waterGoalDays,
      };
      if (alive) setStats(next);
    })();
    return () => {
      alive = false;
    };
  }, [revision, waterGoal]);

  const progress = computeAchievements(stats);
  const unlocked = progress.filter((a) => a.unlocked);
  const locked = progress.filter((a) => !a.unlocked);
  const freezes = freezeTokens(stats.longestStreak);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.stats}>
          <Stat value={String(stats.currentStreak)} label="Day streak" styles={styles} />
          <View style={styles.statDivider} />
          <Stat value={String(stats.longestStreak)} label="Longest" styles={styles} />
          <View style={styles.statDivider} />
          <Stat value={String(freezes)} label="Freezes" styles={styles} />
          <View style={styles.statDivider} />
          <Stat value={`${unlocked.length}/${progress.length}`} label="Badges" styles={styles} />
        </View>

        {unlocked.length > 0 && (
          <Card style={styles.list}>
            {unlocked.map((a, i) => (
              <View key={a.id}>
                {i > 0 && <View style={styles.divider} />}
                <Badge a={a} accent={accent} styles={styles} p={p} />
              </View>
            ))}
          </Card>
        )}

        {locked.length > 0 && (
          <>
            <Text style={styles.groupLabel}>In progress</Text>
            <Card style={styles.list}>
              {locked.map((a, i) => (
                <View key={a.id}>
                  {i > 0 && <View style={styles.divider} />}
                  <Badge a={a} accent={accent} styles={styles} p={p} />
                </View>
              ))}
            </Card>
          </>
        )}

        <Text style={styles.footnote}>
          Every badge is computed from data on your device. No leaderboards, no account needed.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label, styles }: { value: string; label: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Badge({ a, accent, styles, p }: { a: AchievementProgress; accent: string; styles: ReturnType<typeof makeStyles>; p: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.badge}>
      <View style={[styles.iconWrap, { backgroundColor: a.unlocked ? alpha(accent, 0.14) : p.surfaceAlt }]}>
        <Icon name={a.icon} size={22} weight={a.unlocked ? 'duotone' : 'regular'} color={a.unlocked ? accent : p.textFaint} />
      </View>
      <View style={styles.badgeBody}>
        <Text style={[styles.badgeTitle, !a.unlocked && styles.dim]}>{a.title}</Text>
        <Text style={styles.badgeDesc}>{a.description}</Text>
        {!a.unlocked && (
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${a.pct * 100}%`, backgroundColor: accent }]} />
          </View>
        )}
      </View>
      {a.unlocked ? (
        <Icon name="check-circle" size={22} weight="fill" color={accent} />
      ) : (
        <Text style={styles.progressText}>
          {Math.min(a.current, a.goal)}/{a.goal}
        </Text>
      )}
    </View>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
    stats: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    stat: { flex: 1, alignItems: 'center', gap: 2 },
    statDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: p.border },
    statValue: { color: p.text, fontSize: font.size.xl, fontFamily: font.family.monoBold, letterSpacing: -0.5 },
    statLabel: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
    groupLabel: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiSemibold, marginTop: spacing.sm },
    list: { paddingVertical: spacing.xs },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginLeft: 44 + spacing.md },
    badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    iconWrap: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
    badgeBody: { flex: 1, gap: 2 },
    badgeTitle: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    dim: { color: p.textMuted },
    badgeDesc: { color: p.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    barTrack: { height: 4, borderRadius: radius.pill, backgroundColor: p.surfaceAlt, overflow: 'hidden', marginTop: spacing.xs + 2 },
    barFill: { height: 4, borderRadius: radius.pill },
    progressText: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.monoSemibold },
    footnote: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16, marginTop: spacing.sm },
  });
}

// =============================================================================
// HomeScreen — Today
// =============================================================================
// The screen people open most. Layout, top to bottom:
//
//   header       "Today" + the date, streak chip → Achievements
//   week strip   seven days; logged days carry a dot, past days open DayDetail
//   hero         calories left (or over) as a naked number beside a ring
//   macros       three columns with thin bars, no card scaffolding
//   actions      Snap a meal (primary), search, barcode
//   quick add    one-tap favorites / recents
//   coach        daily coaching once food is logged
//   log          today's entries, animated in/out, long-press to remove
//   water        hydration bar + quick adds
//   micros       once at least one entry exists
//
// Every write confirms itself with a toast (with Undo) and a haptic.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Icon } from '../components/Icon';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { format } from 'date-fns';

import { Ring } from '../components/Ring';
import { MicrosGrid } from '../components/MicrosGrid';
import { WaterTracker } from '../components/WaterTracker';
import { EntryRow } from '../components/EntryRow';
import { QuickAdd } from '../components/QuickAdd';
import { EmptyState } from '../components/EmptyState';
import { Tap } from '../components/Tap';
import { Card, SectionTitle } from '../components/Card';
import { spacing, font, radius, shadow, macroColors, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { ZERO_NUTRITION } from '../data/nutrients';
import { useSettings } from '../state/useSettings';
import { logEntry, removeEntry, useDayLog, useDiaryRevision } from '../state/useDiary';
import { useQuickAdd, type QuickAddItem } from '../state/useQuickAdd';
import { showToast } from '../state/useToast';
import { getLoggedDays } from '../db/database';
import { computeStreak } from '../utils/stats';
import { nutritionForGrams, clamp01 } from '../utils/nutrition';
import { dayKey } from '../utils/date';
import { fmtInt } from '../utils/format';
import type { FoodEntry } from '../db/database';
import type { TabScreenProps } from '../navigation/types';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

type Theme = ReturnType<typeof useTheme>;

/* ---------------------------------------------------------------------------
 * Week strip
 * ------------------------------------------------------------------------- */

function CalendarStrip({
  today,
  loggedDays,
  onOpenDay,
  p,
}: {
  today: Date;
  loggedDays: Set<string>;
  onOpenDay: (key: string) => void;
  p: Theme;
}) {
  const styles = useMemo(() => makeCalStyles(p), [p]);
  const accent = useSettings((s) => s.accent);

  const week = useMemo(() => {
    const sunday = new Date(today);
    sunday.setDate(today.getDate() - today.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      return d;
    });
  }, [today]);

  const todayKey = dayKey(today);

  return (
    <View style={styles.strip}>
      {week.map((d, i) => {
        const key = dayKey(d);
        const isToday = key === todayKey;
        const isFuture = d > today && !isToday;
        const logged = loggedDays.has(key);
        return (
          <Tap
            key={key}
            onPress={isToday ? undefined : () => onOpenDay(key)}
            disabled={isFuture}
            scaleTo={0.92}
            dimTo={0.6}
            accessibilityRole="button"
            accessibilityLabel={`${format(d, 'EEEE, MMMM d')}${logged ? ', logged' : ''}`}
            style={styles.day}
          >
            <Text style={[styles.dow, isToday && styles.dowToday]}>{DAY_LETTERS[i]}</Text>
            <View style={[styles.numWrap, isToday && styles.numWrapToday]}>
              <Text style={[styles.num, isToday && styles.numToday]}>{d.getDate()}</Text>
            </View>
            <View style={[styles.dot, logged && { backgroundColor: isToday ? accent : p.textFaint }]} />
          </Tap>
        );
      })}
    </View>
  );
}

function makeCalStyles(p: Theme) {
  return StyleSheet.create({
    strip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
    day: { alignItems: 'center', gap: 5, flex: 1, paddingVertical: spacing.xs },
    dow: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.uiMedium, letterSpacing: 0.4 },
    dowToday: { color: p.text },
    numWrap: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numWrapToday: { backgroundColor: p.text },
    num: { color: p.text, fontSize: font.size.md, fontFamily: font.family.monoSemibold },
    numToday: { color: p.bg },
    dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
  });
}

/* ---------------------------------------------------------------------------
 * Macro column
 * ------------------------------------------------------------------------- */

function MacroStat({
  label,
  consumed,
  goal,
  color,
  p,
}: {
  label: string;
  consumed: number;
  goal: number;
  color: string;
  p: Theme;
}) {
  const styles = useMemo(() => makeMacroStyles(p), [p]);
  const left = goal - consumed;
  const over = left < 0;
  const pct = goal > 0 ? consumed / goal : 0;
  return (
    <View style={styles.col}>
      <View style={styles.labelRow}>
        <View style={[styles.swatch, { backgroundColor: color }]} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text style={styles.value}>
        {fmtInt(Math.abs(left))}
        <Text style={styles.unit}>g {over ? 'over' : 'left'}</Text>
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${clamp01(pct) * 100}%`, backgroundColor: over ? p.amber : color }]} />
      </View>
    </View>
  );
}

function makeMacroStyles(p: Theme) {
  return StyleSheet.create({
    col: { flex: 1, gap: 6 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    swatch: { width: 6, height: 6, borderRadius: 3 },
    label: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium, letterSpacing: 0.2 },
    value: { color: p.text, fontSize: font.size.lg, fontFamily: font.family.monoSemibold, letterSpacing: -0.4 },
    unit: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.uiMedium, letterSpacing: 0 },
    track: { height: 4, borderRadius: radius.pill, backgroundColor: p.surfaceAlt, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radius.pill },
  });
}

/* ---------------------------------------------------------------------------
 * Screen
 * ------------------------------------------------------------------------- */

function makeStyles(p: Theme) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl * 2,
    },

    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    title: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, letterSpacing: -0.8 },
    date: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiMedium, marginTop: 1 },
    streakChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.md,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      marginBottom: 2,
    },
    streakNum: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.monoSemibold },

    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.lg,
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
    },
    heroText: { flex: 1 },
    calNumber: {
      color: p.text,
      fontSize: 56,
      fontFamily: font.family.uiBold,
      letterSpacing: -2.4,
      lineHeight: 60,
    },
    calLabel: {
      color: p.text,
      fontSize: font.size.md,
      fontFamily: font.family.uiMedium,
      marginTop: -2,
    },
    calMeta: {
      color: p.textMuted,
      fontSize: font.size.sm,
      fontFamily: font.family.mono,
      marginTop: spacing.xs,
    },

    macroRow: {
      flexDirection: 'row',
      gap: spacing.lg,
      paddingVertical: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },

    actions: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
      marginTop: spacing.lg,
    },
    snapWrap: { flex: 1 },
    snap: {
      flexDirection: 'row',
      gap: spacing.sm,
      height: 50,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    snapText: {
      color: p.onAccent,
      fontSize: font.size.md,
      fontFamily: font.family.uiSemibold,
      letterSpacing: -0.2,
    },
    iconBtn: {
      width: 50,
      height: 50,
      borderRadius: radius.pill,
      backgroundColor: p.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      ...shadow.card,
    },

    coachRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: p.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      marginTop: spacing.lg,
      ...shadow.card,
    },
    coachIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
    coachBody: { flex: 1 },
    coachTitle: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    coachSub: { color: p.textMuted, fontSize: font.size.sm, marginTop: 1 },

    sectionHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
    },
    sectionMeta: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.mono },

    entryList: { paddingVertical: spacing.xs, paddingHorizontal: spacing.lg, overflow: 'hidden' },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.border,
      marginLeft: 44 + spacing.md,
    },
    water: { marginTop: spacing.md },
  });
}

export function HomeScreen({ navigation }: TabScreenProps<'Home'>) {
  const p = useTheme();
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);

  const now = useMemo(() => new Date(), []);
  const today = dayKey(now);
  const goals = useSettings((s) => s.goals);
  const accent = useSettings((s) => s.accent);
  const { entries, totals, loading } = useDayLog(today);
  const { items: quickAddItems } = useQuickAdd();

  const revision = useDiaryRevision((s) => s.revision);
  const [streak, setStreak] = useState(0);
  const [loggedDays, setLoggedDays] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let alive = true;
    void getLoggedDays(60).then((days) => {
      if (!alive) return;
      setStreak(computeStreak(days));
      setLoggedDays(new Set(days));
    });
    return () => {
      alive = false;
    };
  }, [revision]);

  // Rows that exist on first paint shouldn't cascade in; only later additions animate.
  const seeded = useRef(false);
  useEffect(() => {
    if (!loading) seeded.current = true;
  }, [loading]);

  const confirmLogged = useCallback((entry: FoodEntry) => {
    showToast({
      title: 'Logged',
      detail: entry.source === 'water' ? `${entry.name} · ${fmtInt(entry.water)} mL` : `${entry.name} · ${fmtInt(entry.calories)} kcal`,
      action: { label: 'Undo', onPress: () => void removeEntry(entry.id) },
    });
  }, []);

  const quickLog = useCallback(
    (item: QuickAddItem) => {
      void logEntry({
        day: today,
        foodId: item.food.id,
        name: item.food.name,
        grams: item.grams,
        photoUri: null,
        source: 'search',
        nutrition: nutritionForGrams(item.food, item.grams),
      }).then(confirmLogged);
    },
    [today, confirmLogged],
  );

  const addWater = useCallback(
    (ml: number) => {
      void logEntry({
        day: today,
        foodId: 'water',
        name: 'Water',
        grams: ml,
        photoUri: null,
        source: 'water',
        nutrition: { ...ZERO_NUTRITION, water: ml },
      }).then(confirmLogged);
    },
    [today, confirmLogged],
  );

  const confirmDelete = (id: string, name: string) => {
    Alert.alert('Remove entry', `Remove "${name}" from today?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void removeEntry(id) },
    ]);
  };

  const calProgress = goals.calories > 0 ? totals.calories / goals.calories : 0;
  const calsLeft = goals.calories - totals.calories;
  const over = calsLeft < 0;
  const pctLabel = `${Math.round(clamp01(calProgress) * 100)}%`;
  const foodEntries = entries.filter((e) => e.source !== 'water').length;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Today</Text>
            <Text style={styles.date}>{format(now, 'EEEE, MMMM d')}</Text>
          </View>
          <Tap
            style={styles.streakChip}
            onPress={() => navigation.navigate('Achievements')}
            accessibilityRole="button"
            accessibilityLabel={`${streak} day streak. View achievements`}
          >
            <Icon name="flame" size={15} weight={streak > 0 ? 'fill' : 'regular'} color={streak > 0 ? p.amber : p.textFaint} />
            <Text style={styles.streakNum}>{streak}</Text>
          </Tap>
        </View>

        {/* Week strip */}
        <CalendarStrip
          today={now}
          loggedDays={loggedDays}
          onOpenDay={(day) => navigation.navigate('DayDetail', { day })}
          p={p}
        />

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={[styles.calNumber, over && { color: p.amber }]}>{fmtInt(Math.abs(calsLeft))}</Text>
            <Text style={styles.calLabel}>{over ? 'calories over' : 'calories left'}</Text>
            <Text style={styles.calMeta}>
              {fmtInt(totals.calories)} eaten · {fmtInt(goals.calories)} goal
            </Text>
          </View>
          <Ring
            progress={calProgress}
            size={96}
            strokeWidth={9}
            color={accent}
            label={pctLabel}
            labelColor={over ? p.amber : p.text}
          />
        </View>

        {/* Macros */}
        <View style={styles.macroRow}>
          <MacroStat label="Protein" consumed={totals.protein} goal={goals.protein} color={macroColors.protein} p={p} />
          <MacroStat label="Carbs" consumed={totals.carbs} goal={goals.carbs} color={macroColors.carbs} p={p} />
          <MacroStat label="Fat" consumed={totals.fat} goal={goals.fat} color={macroColors.fat} p={p} />
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Tap
            wrapperStyle={styles.snapWrap}
            style={[styles.snap, { backgroundColor: accent }]}
            onPress={() => navigation.navigate('Camera')}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="Snap a photo of your meal"
          >
            <Icon name="camera" size={20} weight="fill" color={p.onAccent} />
            <Text style={styles.snapText}>Snap a meal</Text>
          </Tap>

          <Tap
            style={styles.iconBtn}
            onPress={() => {
              void ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 })
                .then((result) => {
                  if (!result.canceled && result.assets[0]?.uri) {
                    navigation.navigate('Analyze', { photoUri: result.assets[0].uri });
                  }
                })
                .catch(() => Alert.alert('Photo library unavailable', 'Try opening your photo library again.'));
            }}
            accessibilityRole="button"
            accessibilityLabel="Choose a meal photo from your library"
          >
            <Icon name="images" size={20} color={p.text} />
          </Tap>

          <Tap
            style={styles.iconBtn}
            onPress={() => navigation.navigate('Search')}
            accessibilityRole="button"
            accessibilityLabel="Search for a food to add"
          >
            <Icon name="search" size={20} color={p.text} />
          </Tap>
          <Tap
            style={styles.iconBtn}
            onPress={() => navigation.navigate('BarcodeScan')}
            accessibilityRole="button"
            accessibilityLabel="Scan a barcode"
          >
            <Icon name="barcode" size={21} color={p.text} />
          </Tap>
        </View>

        {/* Quick add */}
        {quickAddItems.length > 0 && (
          <>
            <SectionTitle>Quick add</SectionTitle>
            <QuickAdd
              items={quickAddItems}
              onQuickLog={quickLog}
              onOpen={(item) =>
                navigation.navigate('ConfirmFood', {
                  foodId: item.food.id,
                  source: 'search',
                  suggestedGrams: item.grams,
                })
              }
            />
          </>
        )}

        {/* Smart Coach teaser */}
        {foodEntries > 0 && (
          <Tap
            onPress={() => navigation.navigate('Coach')}
            style={styles.coachRow}
            scaleTo={0.99}
            accessibilityRole="button"
            accessibilityLabel="Open Smart Coach"
          >
            <View style={[styles.coachIcon, { backgroundColor: alpha(accent, 0.12) }]}>
              <Icon name="lightbulb" size={18} weight="duotone" color={accent} />
            </View>
            <View style={styles.coachBody}>
              <Text style={styles.coachTitle}>Smart Coach</Text>
              <Text style={styles.coachSub}>Today's guidance from your log</Text>
            </View>
            <Icon name="chevron-right" size={17} color={p.textFaint} />
          </Tap>
        )}

        {/* Log */}
        <View style={styles.sectionHead}>
          <SectionTitle>Logged today</SectionTitle>
          {entries.length > 0 && (
            <Text style={styles.sectionMeta}>
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            </Text>
          )}
        </View>
        {entries.length === 0 ? (
          loading ? null : (
            <EmptyState
              icon="fork-knife"
              title="Nothing logged yet"
              hint="Snap a photo of your meal or search to add your first entry."
              compact
            />
          )
        ) : (
          <Card style={styles.entryList}>
            {entries.map((entry, i) => (
              <Animated.View
                key={entry.id}
                layout={m.reduced ? undefined : LinearTransition.duration(220)}
                entering={seeded.current && !m.reduced ? FadeInDown.duration(260) : undefined}
                exiting={m.reduced ? undefined : FadeOut.duration(160)}
              >
                {i > 0 && <View style={styles.divider} />}
                <EntryRow
                  entry={entry}
                  onLongPress={() => confirmDelete(entry.id, entry.name)}
                  onPress={() =>
                    entry.foodId
                      ? navigation.navigate('ConfirmFood', {
                          foodId: entry.foodId,
                          source: entry.source,
                          suggestedGrams: entry.grams,
                        })
                      : confirmDelete(entry.id, entry.name)
                  }
                />
              </Animated.View>
            ))}
          </Card>
        )}

        {/* Water */}
        <Card style={styles.water}>
          <WaterTracker consumedMl={totals.water} goalMl={goals.water} onAdd={addWater} />
        </Card>

        {foodEntries > 0 && (
          <>
            <SectionTitle>Micronutrients</SectionTitle>
            <MicrosGrid nutrition={totals} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

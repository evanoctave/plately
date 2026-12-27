// =============================================================================
// SettingsScreen
// =============================================================================
// Grouped list, iOS-style. Every row goes through `ListRow` so the vocabulary
// is identical across Account / Personalize / Goals / Units / Reminders / Data.
// Destructive actions are red and confirm before running.

import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import appConfig from '../../app.json';

import { SectionTitle } from '../components/Card';
import { ListGroup, ListRow } from '../components/ListRow';
import { Switch } from '../components/Switch';
import { Segmented } from '../components/Segmented';
import { Tap } from '../components/Tap';
import { Button } from '../components/Button';
import { spacing, font, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { useDiaryRevision } from '../state/useDiary';
import { clearAllEntries } from '../db/database';
import { exportDiaryCsv } from '../utils/export';
import { isModelReady, getModelStatus, loadModel } from '../ml/recognizer';
import { useAuth } from '../auth/useAuth';
import { signOut, deleteAccount } from '../auth/actions';
import { applyReminderSchedule } from '../notifications/notifications';
import { showToast } from '../state/useToast';
import type { Goals } from '../data/nutrients';
import type { TabScreenProps } from '../navigation/types';

const GOAL_FIELDS: { key: keyof Goals; label: string; unit: string }[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'water', label: 'Water', unit: 'mL' },
];

export function SettingsScreen({ navigation }: TabScreenProps<'Settings'>) {
  const p = useTheme();
  const { goals, setGoals, waterUnit, setWaterUnit, weightUnit, setWeightUnit, accent, plusActive } = useSettings();
  const reminders = useSettings((s) => s.reminders);
  const setReminders = useSettings((s) => s.setReminders);
  const { account, signedIn } = useAuth();
  const bump = useDiaryRevision((s) => s.bump);
  const [modelStatus, setModelStatus] = useState(getModelStatus());
  const [deletingAccount, setDeletingAccount] = useState(false);

  const styles = useMemo(() => makeStyles(p), [p]);

  const toggleReminder = (patch: Partial<typeof reminders>) => {
    const next = { ...reminders, ...patch };
    setReminders(patch);
    void applyReminderSchedule(next);
  };

  const onSignOut = () => {
    Alert.alert('Sign out?', 'Your data stays on this device. Sign back in anytime to sync.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const onDeleteAccount = () => {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your account and everything backed up to the cloud: your diary, weights, custom foods and plans. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            const { error } = await deleteAccount();
            setDeletingAccount(false);
            if (error) {
              Alert.alert('Could not delete account', error);
              return;
            }
            await clearAllEntries();
            bump();
            Alert.alert('Account deleted', 'Your account and cloud data have been removed.');
          },
        },
      ],
    );
  };

  const updateGoal = (key: keyof Goals, text: string) => {
    const n = parseInt(text.replace(/[^0-9]/g, ''), 10);
    setGoals({ [key]: Number.isFinite(n) ? n : 0 } as Partial<Goals>);
  };

  const refreshModel = async () => {
    setModelStatus('loading');
    await loadModel();
    setModelStatus(getModelStatus());
  };

  const onExport = async () => {
    const result = await exportDiaryCsv();
    if (result.status === 'empty') {
      Alert.alert('Nothing to export', 'Log some meals first, then export your diary.');
    } else if (result.status === 'unavailable') {
      Alert.alert('Export unavailable', 'Sharing is not available on this device.');
    }
  };

  const eraseAll = () => {
    Alert.alert(
      'Erase all data?',
      'This permanently deletes every logged meal and day on this device. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Erase everything',
          style: 'destructive',
          onPress: async () => {
            await clearAllEntries();
            bump();
            showToast({ title: 'All data erased', icon: 'trash' });
          },
        },
      ],
    );
  };

  const modelReady = isModelReady();
  const modelLabel = modelReady
    ? 'Ready. Runs on this device.'
    : modelStatus === 'downloading'
      ? 'Downloading…'
      : modelStatus === 'loading'
        ? 'Loading…'
        : 'Not downloaded yet';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Tap
            onPress={() => navigation.navigate('PlatelyPlus')}
            style={[styles.plusChip, { backgroundColor: plusActive ? alpha(accent, 0.14) : p.text }]}
            accessibilityRole="button"
            accessibilityLabel="EvoEat Plus"
          >
            <Icon name={plusActive ? 'check' : 'sparkle'} size={13} weight={plusActive ? 'bold' : 'fill'} color={plusActive ? accent : p.bg} />
            <Text style={[styles.plusChipText, { color: plusActive ? accent : p.bg }]}>EvoEat+</Text>
          </Tap>
        </View>

        <SectionTitle>Account</SectionTitle>
        <ListGroup>
          {signedIn ? (
            <ListRow
              icon="user-circle"
              iconColor={accent}
              title={account?.email ?? account?.name ?? 'Signed in'}
              subtitle="Syncing across your devices"
            />
          ) : (
            <ListRow
              icon="cloud"
              title="Sign in or create account"
              subtitle="Back up and sync your diary across devices"
              onPress={() => navigation.navigate('Auth', { mode: 'signin' })}
            />
          )}
          {signedIn && <ListRow icon="sign-out" title="Sign out" tone="danger" onPress={onSignOut} chevron={false} />}
          {signedIn && (
            <ListRow
              icon="trash"
              title={deletingAccount ? 'Deleting account…' : 'Delete account'}
              tone="danger"
              onPress={onDeleteAccount}
              disabled={deletingAccount}
              chevron={false}
            />
          )}
        </ListGroup>

        <SectionTitle>Personalize</SectionTitle>
        <ListGroup>
          <ListRow icon="trophy" title="Achievements" onPress={() => navigation.navigate('Achievements')} />
          <ListRow icon="palette" title="Appearance" onPress={() => navigation.navigate('Appearance')} />
          <ListRow icon="scale" title="Weight tracking" onPress={() => navigation.navigate('Weight')} />
        </ListGroup>

        <SectionTitle>Daily goals</SectionTitle>
        <ListGroup>
          <ListRow
            icon="calculator"
            iconColor={accent}
            title="Calculate from my body metrics"
            subtitle="Age, height, weight, activity, and goal"
            onPress={() => navigation.navigate('GoalCalculator')}
          />
          {GOAL_FIELDS.map((field) => (
            <View key={field.key} style={styles.goalRow}>
              <Text style={styles.goalLabel}>{field.label}</Text>
              <View style={styles.goalInputWrap}>
                <TextInput
                  key={`${field.key}-${goals[field.key]}`}
                  style={styles.goalInput}
                  keyboardType="number-pad"
                  defaultValue={String(goals[field.key])}
                  onChangeText={(t) => updateGoal(field.key, t)}
                  maxLength={6}
                  selectTextOnFocus
                  placeholderTextColor={p.textFaint}
                  accessibilityLabel={`${field.label} goal in ${field.unit}`}
                />
                <Text style={styles.goalUnit}>{field.unit}</Text>
              </View>
            </View>
          ))}
        </ListGroup>

        <SectionTitle>Units</SectionTitle>
        <ListGroup>
          <View style={styles.unitRow}>
            <Text style={styles.unitLabel}>Water</Text>
            <Segmented
              style={styles.unitControl}
              options={[
                { value: 'ml', label: 'mL' },
                { value: 'oz', label: 'fl oz' },
              ]}
              value={waterUnit}
              onChange={setWaterUnit}
            />
          </View>
          <View style={styles.unitRow}>
            <Text style={styles.unitLabel}>Weight</Text>
            <Segmented
              style={styles.unitControl}
              options={[
                { value: 'kg', label: 'kg' },
                { value: 'lb', label: 'lb' },
              ]}
              value={weightUnit}
              onChange={setWeightUnit}
            />
          </View>
        </ListGroup>

        <SectionTitle>Food recognition</SectionTitle>
        <ListGroup>
          <ListRow
            icon={modelReady ? 'check-circle' : 'cloud-download'}
            iconColor={modelReady ? accent : p.textMuted}
            title="On-device model"
            subtitle={modelLabel}
            trailing={
              modelReady ? undefined : (
                <Button label="Download" size="sm" variant="secondary" onPress={() => void refreshModel()} />
              )
            }
          />
          <ListRow
            icon="sparkle"
            title="AI analysis with your own key"
            subtitle="Optional. Sends photos to the provider you choose."
            onPress={() => navigation.navigate('AiProvider')}
          />
        </ListGroup>
        <Text style={styles.note}>
          Recognition runs entirely on your phone. The model downloads once, then works offline.
        </Text>

        <SectionTitle>Reminders</SectionTitle>
        <ListGroup>
          <ListRow
            icon="bell"
            title="Daily reminders"
            subtitle="Nudges to log meals and water"
            trailing={
              <Switch
                value={reminders.enabled}
                onValueChange={(v) => toggleReminder({ enabled: v })}
                accessibilityLabel="Daily reminders"
              />
            }
          />
          {reminders.enabled && (
            <ListRow
              title="Meals"
              subtitle="Breakfast, lunch, and dinner"
              trailing={<Switch value={reminders.meals} onValueChange={(v) => toggleReminder({ meals: v })} accessibilityLabel="Meal reminders" />}
            />
          )}
          {reminders.enabled && (
            <ListRow
              title="Water"
              subtitle="A mid-afternoon check"
              trailing={<Switch value={reminders.water} onValueChange={(v) => toggleReminder({ water: v })} accessibilityLabel="Water reminder" />}
            />
          )}
          {reminders.enabled && (
            <ListRow
              title="Streak"
              subtitle="Evening reminder if nothing is logged"
              trailing={<Switch value={reminders.streak} onValueChange={(v) => toggleReminder({ streak: v })} accessibilityLabel="Streak reminder" />}
            />
          )}
        </ListGroup>

        <SectionTitle>Your data</SectionTitle>
        <ListGroup>
          <ListRow icon="fork-knife" title="My foods" onPress={() => navigation.navigate('MyFoods')} />
          <ListRow icon="pencil" title="Create a recipe" onPress={() => navigation.navigate('RecipeBuilder')} />
          <ListRow icon="download" title="Export diary as CSV" onPress={() => void onExport()} chevron={false} trailing={<Icon name="share" size={18} color={p.textFaint} />} />
        </ListGroup>

        <SectionTitle>Privacy</SectionTitle>
        <ListGroup>
          <ListRow icon="shield-check" title="Privacy Policy" onPress={() => navigation.navigate('PrivacyPolicy')} />
          <ListRow icon="file-text" title="Terms of Service" onPress={() => navigation.navigate('Terms')} />
          <ListRow icon="trash" title="Erase all data on this device" tone="danger" onPress={eraseAll} chevron={false} />
        </ListGroup>

        <Text style={styles.disclaimer}>
          EvoEat provides approximate estimates for general wellness and is not a medical device.
          It does not provide medical, dietary, or nutritional advice. Consult a qualified
          professional for health decisions.
        </Text>
        <Text style={styles.version}>
          {appConfig.expo.name} {appConfig.expo.version} ({appConfig.expo.ios.buildNumber})
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing.sm },
    title: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, letterSpacing: -0.8 },
    plusChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.md,
      height: 32,
      borderRadius: radius.pill,
    },
    plusChipText: { fontSize: font.size.sm, fontFamily: font.family.uiSemibold },

    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      minHeight: 52,
    },
    goalLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiMedium },
    goalInputWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    goalInput: {
      color: p.text,
      fontSize: font.size.md,
      fontFamily: font.family.monoSemibold,
      textAlign: 'right',
      minWidth: 76,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 2,
    },
    goalUnit: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono, width: 32 },

    unitRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm + 2,
      gap: spacing.md,
    },
    unitLabel: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiMedium },
    unitControl: { width: 150 },

    note: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 17, marginTop: spacing.sm, paddingHorizontal: spacing.xs },
    disclaimer: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 17, marginTop: spacing.xxl, paddingHorizontal: spacing.xs },
    version: { color: p.textFaint, fontSize: font.size.xs, fontFamily: font.family.mono, textAlign: 'center', marginTop: spacing.lg },
  });
}

// =============================================================================
// PlatelyPlusScreen — EvoEat+ (route name kept for history)
// =============================================================================
// What's included, the price, and the legal bits App Review expects. Features
// are a divided list, not a grid of identical cards.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Icon, type IconName } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PurchasesPackage } from 'react-native-purchases';

import { Card, SectionTitle } from '../components/Card';
import { ListGroup, ListRow } from '../components/ListRow';
import { Logo } from '../components/Logo';
import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { spacing, font, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { isPurchasesConfigured } from '../config/env';
import { getCurrentOffering, isPurchasesReady, purchasePackage, restorePurchases } from '../iap/purchases';
import { subscriptionOptions } from '../iap/offering';
import { showToast } from '../state/useToast';
import type { RootStackScreenProps } from '../navigation/types';

interface PlusFeature {
  icon: IconName;
  title: string;
  description: string;
}

const FEATURES: PlusFeature[] = [
  { icon: 'timer', title: 'Fasting timer', description: '16:8, OMAD, or custom windows with a live countdown.' },
  { icon: 'trend-up', title: 'Goal phases', description: 'Cut, maintain, and bulk presets. Activate one and your targets follow.' },
  { icon: 'lightbulb', title: 'Smart Coach', description: 'Daily, on-device notes on protein gaps, hydration, and balance.' },
  { icon: 'calendar', title: 'Meal planner', description: 'Plan days ahead, preview the nutrition, log it all in one tap.' },
  { icon: 'cloud-upload', title: 'Cloud sync', description: 'Your diary follows you to a new phone.' },
];

const PLUS_EXTRAS: { route: 'Fasting' | 'GoalPhases' | 'Coach' | 'MealPlanner'; label: string; icon: IconName }[] = [
  { route: 'Fasting', label: 'Fasting timer', icon: 'timer' },
  { route: 'GoalPhases', label: 'Goal phases', icon: 'trend-up' },
  { route: 'Coach', label: 'Smart Coach', icon: 'lightbulb' },
  { route: 'MealPlanner', label: 'Meal planner', icon: 'calendar' },
];

export function PlatelyPlusScreen({ navigation }: RootStackScreenProps<'PlatelyPlus'>) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const plusActive = useSettings((s) => s.plusActive);
  const setPlusActive = useSettings((s) => s.setPlusActive);
  const configured = isPurchasesConfigured();

  const styles = useMemo(() => makeStyles(p), [p]);

  const [offering, setOffering] = useState<{ monthly: PurchasesPackage | null; annual: PurchasesPackage | null } | null>(null);
  const [loading, setLoading] = useState(configured);
  const [offeringAttempt, setOfferingAttempt] = useState(0);
  const [offeringError, setOfferingError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    setLoading(true);
    setOfferingError(null);
    void (async () => {
      try {
        if (!isPurchasesReady()) {
          if (active) setOfferingError('The App Store connection did not initialize.');
          return;
        }
        const current = await getCurrentOffering();
        const options = subscriptionOptions(current ? { monthly: current.monthly, annual: current.annual } : null);
        if (!active) return;
        setOffering(options);
        if (!options) setOfferingError('The App Store returned no subscription options.');
      } catch {
        if (active) setOfferingError('Could not load subscription options from the App Store.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [configured, offeringAttempt]);

  const buy = async (pkg: PurchasesPackage | null) => {
    if (!pkg) return;
    setBusy(true);
    setError(null);
    const result = await purchasePackage(pkg);
    setBusy(false);
    if (result.cancelled) return;
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.active) showToast({ title: 'Welcome to EvoEat+', detail: 'All extras are unlocked', icon: 'sparkle' });
  };

  const restore = async () => {
    setBusy(true);
    setError(null);
    const result = await restorePurchases();
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    Alert.alert(
      result.active ? 'Restored' : 'Nothing to restore',
      result.active ? 'Your EvoEat+ subscription is active.' : 'No previous purchase was found for this Apple ID.',
    );
  };

  const devUnlock = () => {
    Alert.alert('Dev unlock', 'Unlock EvoEat+ locally for testing (no charge). Development builds only.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unlock', onPress: () => setPlusActive(true) },
    ]);
  };

  const primaryPackage = offering?.monthly ?? offering?.annual ?? null;
  const primaryPrice = primaryPackage?.product.priceString;
  const primaryPeriod = offering?.monthly ? 'month' : 'year';
  const annualPrice = offering?.monthly ? offering.annual?.product.priceString : undefined;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.hero}>
          <Logo size={64} />
          <View style={[styles.badge, { backgroundColor: alpha(accent, 0.12) }]}>
            <Icon name="sparkle" size={12} weight="fill" color={accent} />
            <Text style={[styles.badgeText, { color: accent }]}>EvoEat+</Text>
          </View>
          <Text style={styles.heroTitle}>More tools, when you want them</Text>
          <Text style={styles.heroSub}>
            Everything you use today stays free. EvoEat+ adds the extras below and cloud sync.
          </Text>
        </View>

        {/* Included */}
        <SectionTitle>What's included</SectionTitle>
        <Card style={styles.featureList}>
          {FEATURES.map((f, i) => (
            <View key={f.title}>
              {i > 0 && <View style={styles.divider} />}
              <View style={styles.feature}>
                <Icon name={f.icon} size={22} weight="duotone" color={accent} style={styles.featureIcon} />
                <View style={styles.featureBody}>
                  <Text style={styles.featureTitle}>{f.title}</Text>
                  <Text style={styles.featureDesc}>{f.description}</Text>
                </View>
              </View>
            </View>
          ))}
        </Card>

        {/* Paywall */}
        {error && (
          <View style={styles.errorBox}>
            <Icon name="warning" size={16} color={p.red} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <SectionTitle>{plusActive ? 'Your plan' : 'Price'}</SectionTitle>
        <Card style={styles.priceCard}>
          {plusActive ? (
            <>
              <View style={styles.activeRow}>
                <Icon name="check-circle" size={20} weight="fill" color={accent} />
                <Text style={[styles.activeText, { color: accent }]}>EvoEat+ is active</Text>
              </View>
              <Text style={styles.fineprint}>
                Manage or cancel anytime in the App Store under your Apple ID, Subscriptions.
              </Text>
            </>
          ) : loading ? (
            <ActivityIndicator color={accent} />
          ) : configured && offering && primaryPackage && primaryPrice ? (
            <>
              <Text style={styles.price}>
                {primaryPrice}
                <Text style={styles.priceUnit}> / {primaryPeriod}</Text>
              </Text>
              {annualPrice && <Text style={styles.priceAlt}>or {annualPrice} / year</Text>}
              <Button
                label={`Subscribe for ${primaryPrice}/${primaryPeriod === 'month' ? 'mo' : 'yr'}`}
                onPress={() => void buy(primaryPackage)}
                loading={busy}
                style={styles.cta}
              />
              {offering.monthly && offering.annual && (
                <Button
                  label={`Annual, ${annualPrice}/yr`}
                  variant="secondary"
                  onPress={() => void buy(offering.annual)}
                  disabled={busy}
                  style={styles.cta}
                />
              )}
              <Text style={styles.fineprint}>
                Auto-renews until cancelled. Photo recognition, custom foods, insights, and export stay free, always.
              </Text>
              <View style={styles.legalRow}>
                <Tap onPress={() => navigation.navigate('Terms')} hitSlop={8} scaleTo={1} dimTo={0.6}>
                  <Text style={styles.legalLink}>Terms of Use (EULA)</Text>
                </Tap>
                <Text style={styles.legalDot}>·</Text>
                <Tap onPress={() => navigation.navigate('PrivacyPolicy')} hitSlop={8} scaleTo={1} dimTo={0.6}>
                  <Text style={styles.legalLink}>Privacy Policy</Text>
                </Tap>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.unavailable}>{offeringError ?? 'Subscriptions are unavailable in this build.'}</Text>
              {configured && (
                <Button label="Try again" variant="secondary" style={styles.cta}
                  onPress={() => setOfferingAttempt((attempt) => attempt + 1)}
                />
              )}
              {__DEV__ && <Button label="Dev unlock (local)" variant="ghost" onPress={devUnlock} style={styles.cta} />}
            </>
          )}
          {configured && !plusActive && (
            <Tap onPress={() => void restore()} disabled={busy} hitSlop={8} scaleTo={1} dimTo={0.6}>
              <Text style={styles.restore}>Restore purchases</Text>
            </Tap>
          )}
        </Card>

        {/* Extras */}
        <SectionTitle>Open</SectionTitle>
        <ListGroup>
          {PLUS_EXTRAS.map((extra) => (
            <ListRow
              key={extra.route}
              icon={extra.icon}
              iconColor={plusActive ? accent : p.textFaint}
              title={extra.label}
              onPress={() => navigation.navigate(extra.route)}
              trailing={!plusActive ? <Icon name="lock" size={14} color={p.textFaint} /> : undefined}
              chevron
            />
          ))}
        </ListGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.bg },
    content: { padding: spacing.lg, paddingBottom: spacing.xxl },
    hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.sm },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 4,
      borderRadius: radius.pill,
      marginTop: spacing.xs,
    },
    badgeText: { fontSize: font.size.xs, fontFamily: font.family.uiBold, letterSpacing: 0.3 },
    heroTitle: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, textAlign: 'center', letterSpacing: -0.6 },
    heroSub: { color: p.textMuted, fontSize: font.size.md, lineHeight: 22, textAlign: 'center', maxWidth: 320 },

    featureList: { paddingVertical: spacing.xs },
    feature: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md },
    featureIcon: { width: 22, textAlign: 'center', marginTop: 1 },
    featureBody: { flex: 1, gap: 2 },
    featureTitle: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    featureDesc: { color: p.textMuted, fontSize: font.size.sm, lineHeight: 19 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginLeft: 22 + spacing.md },

    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: p.redSoft,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      marginTop: spacing.md,
    },
    errorText: { flex: 1, color: p.red, fontSize: font.size.sm, lineHeight: 18 },
    priceCard: { alignItems: 'center', gap: spacing.xs },
    price: { color: p.text, fontSize: 34, fontFamily: font.family.uiBold, letterSpacing: -1 },
    priceUnit: { color: p.textMuted, fontSize: font.size.md, fontFamily: font.family.ui, letterSpacing: 0 },
    priceAlt: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    cta: { alignSelf: 'stretch', marginTop: spacing.sm },
    restore: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.uiMedium, marginTop: spacing.md },
    unavailable: { color: p.textMuted, fontSize: font.size.sm, textAlign: 'center', lineHeight: 19 },
    activeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
    activeText: { fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    fineprint: { color: p.textFaint, fontSize: font.size.xs, lineHeight: 16, textAlign: 'center', marginTop: spacing.sm },
    legalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
    legalLink: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiMedium },
    legalDot: { color: p.textFaint, fontSize: font.size.xs },
  });
}

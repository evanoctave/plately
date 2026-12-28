// =============================================================================
// AnalyzeScreen — Identify the meal in a photo
// =============================================================================
// Shows the captured photo with a scanning sweep while the recognizer (BYOK
// provider first, then the on-device model) works. Results slide in as a
// ranked list; the user picks one or falls through to search.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { Icon } from '../components/Icon';

import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { spacing, font, radius, shadow, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';
import { classifyImage, getModelStatus, loadModel, type Prediction } from '../ml/recognizer';
import { analyzeMeal } from '../ai/analyze';
import { AiError, PROVIDER_LABELS, type AiErrorCode, type AiProvider } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';
import type { RootStackScreenProps } from '../navigation/types';

const PHOTO_H = 260;

function bannerFor(code: AiErrorCode, provider: string): string {
  switch (code) {
    case 'invalid_key':
      return `${provider} rejected your API key. Check it in Settings.`;
    case 'quota':
      return `Your ${provider} quota is exhausted. Using the on-device model instead.`;
    case 'no_vision':
      return `That ${provider} model can't read images. Pick a vision model in Settings.`;
    default:
      return `${provider} analysis was unavailable. Using the on-device model.`;
  }
}

/** A soft band that sweeps down the photo while analysis runs. */
function ScanSweep({ color }: { color: string }) {
  const m = useMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (m.reduced) return;
    y.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(y);
  }, [m.reduced, y]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value * (PHOTO_H - 56) }],
  }));
  if (m.reduced) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: radius.lg }]}>
      <Animated.View style={[styles.sweep, style]}>
        <View style={[styles.sweepLine, { backgroundColor: color }]} />
        <View style={[styles.sweepGlow, { backgroundColor: alpha(color, 0.16) }]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute', left: 0, right: 0, top: 0, height: 56 },
  sweepLine: { height: 2, opacity: 0.9 },
  sweepGlow: { flex: 1 },
});

export function AnalyzeScreen({ route, navigation }: RootStackScreenProps<'Analyze'>) {
  const theme = useTheme();
  const m = useMotion();
  const accent = useSettings((s) => s.accent);
  const s = useMemo(() => makeStyles(theme), [theme]);
  const { photoUri } = route.params;
  const provider = useAiProvider((st) => st.provider);
  const providerLabel = provider ? PROVIDER_LABELS[provider] : '';

  const [loading, setLoading] = useState(true);
  const [usingAi, setUsingAi] = useState(false);
  const [choice, setChoice] = useState<{ photoUri: string; provider: AiProvider; upload: boolean } | null>(null);
  const choiceMatches = choice?.photoUri === photoUri && choice.provider === provider;
  const awaitingConsent = provider !== null && !choiceMatches;
  const approvedProvider = choiceMatches && choice.upload ? provider : null;
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [modelMissing, setModelMissing] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const runOnDevice = useCallback(async () => {
    const results = await classifyImage(photoUri, 3);
    setPredictions(results);
    setModelMissing(results.length === 0 && getModelStatus() !== 'ready');
    setLoading(false);
  }, [photoUri]);

  const downloadAndRetry = useCallback(async () => {
    setModelMissing(false);
    setDownloadPct(0);
    await loadModel((f) => setDownloadPct(Math.round(f * 100)));
    setDownloadPct(null);
    setLoading(true);
    await runOnDevice();
  }, [runOnDevice]);

  useEffect(() => {
    if (awaitingConsent) return;
    let active = true;
    setLoading(true);
    setUsingAi(approvedProvider !== null);
    setBanner(null);

    void (async () => {
      if (approvedProvider) {
        try {
          const estimate = await analyzeMeal(photoUri, approvedProvider);
          if (!active) return;
          navigation.replace('ConfirmFood', { aiEstimate: estimate, photoUri, source: 'photo' });
          return;
        } catch (error) {
          if (!active) return;
          const code = error instanceof AiError ? error.code : 'bad_response';
          setBanner(bannerFor(code, PROVIDER_LABELS[approvedProvider]));
        }
      }
      if (!active) return;
      setUsingAi(false);
      await runOnDevice();
    })();

    return () => {
      active = false;
    };
  }, [photoUri, approvedProvider, awaitingConsent, navigation, runOnDevice]);

  const busy = !awaitingConsent && (loading || downloadPct !== null);
  const enter = (i: number) => (m.reduced ? undefined : FadeInDown.delay(i * 60).duration(280));

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.photoWrap}>
        <Image source={{ uri: photoUri }} style={s.photo} contentFit="cover" transition={150} />
        {busy && <ScanSweep color={accent} />}
      </View>

      {banner && (
        <Animated.View style={s.banner} entering={m.reduced ? undefined : FadeIn}>
          <Icon name="warning" size={18} color={theme.amber} />
          <Text style={s.bannerText}>{banner}</Text>
        </Animated.View>
      )}

      {awaitingConsent && provider ? (
        <View style={s.notice}>
          <Text style={s.noticeTitle}>Send this photo to {providerLabel}?</Text>
          <Text style={s.statusMeta}>
            {providerLabel} will receive this meal photo to estimate food, portions, and nutrition.
            Its privacy terms and API charges may apply.
          </Text>
          <Button label={`Send to ${providerLabel}`} onPress={() => setChoice({ photoUri, provider, upload: true })} />
          <Button label="Analyze on this device" variant="secondary" onPress={() => setChoice({ photoUri, provider, upload: false })} />
        </View>
      ) : downloadPct !== null ? (
        <View style={s.status}>
          <Text style={s.statusTitle}>Downloading the recognition model</Text>
          <View style={s.track}>
            <View style={[s.fill, { width: `${downloadPct}%`, backgroundColor: accent }]} />
          </View>
          <Text style={s.statusMeta}>
            {downloadPct}% · one-time download, then it works offline
          </Text>
        </View>
      ) : loading ? (
        <Animated.View style={s.status} exiting={m.reduced ? undefined : FadeOut.duration(120)}>
          <Text style={s.statusTitle}>{usingAi ? `Reading the plate with ${providerLabel}` : 'Looking at your plate'}</Text>
          <Text style={s.statusMeta}>{usingAi ? 'Food, portions, and nutrition from the photo.' : 'Runs on this device. Nothing is uploaded.'}</Text>
        </Animated.View>
      ) : modelMissing ? (
        <Animated.View style={s.notice} entering={enter(0)}>
          <Icon name="cloud-download" size={28} color={theme.amber} />
          <Text style={s.noticeTitle}>The recognition model isn't on this phone yet</Text>
          <Text style={s.noticeBody}>
            It downloads once, then every photo is analyzed offline. Download it now, or add this meal by searching.
          </Text>
          <Button label="Download and retry" onPress={() => void downloadAndRetry()} />
          <Button label="Search instead" variant="secondary" onPress={() => navigation.replace('Search')} />
        </Animated.View>
      ) : predictions.length === 0 ? (
        <Animated.View style={s.notice} entering={enter(0)}>
          <Icon name="question" size={28} color={theme.textMuted} />
          <Text style={s.noticeTitle}>Couldn't identify this one</Text>
          <Text style={s.noticeBody}>No confident match. Search for it and we'll remember it next time.</Text>
          <Button label="Search for this food" onPress={() => navigation.replace('Search')} />
        </Animated.View>
      ) : (
        <View style={s.results}>
          <Animated.Text style={s.heading} entering={enter(0)}>Is it one of these?</Animated.Text>
          {predictions.map((pred, i) => {
            const pct = Math.round(pred.confidence * 100);
            return (
              <Animated.View key={pred.label} entering={enter(i + 1)}>
                <Tap
                  onPress={() => {
                    if (pred.food) {
                      navigation.replace('ConfirmFood', {
                        foodId: pred.food.id,
                        photoUri,
                        source: 'photo',
                        suggestedGrams: pred.food.servingGrams,
                      });
                    } else {
                      navigation.replace('Search');
                    }
                  }}
                  haptic="light"
                  scaleTo={0.985}
                  style={[s.prediction, i === 0 && { borderColor: alpha(accent, 0.5) }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${pred.food?.name ?? pred.displayName}, ${pct} percent match`}
                >
                  <View style={s.predLeft}>
                    <Text style={s.predName}>{pred.food?.name ?? pred.displayName}</Text>
                    <Text style={s.predMeta}>{pred.food ? 'Tap to set the portion' : 'Not in the catalog yet. Tap to search.'}</Text>
                  </View>
                  <View style={s.predRight}>
                    <Text style={[s.predPct, i === 0 && { color: accent }]}>{pct}%</Text>
                    <Icon name="chevron-right" size={18} color={theme.textFaint} />
                  </View>
                </Tap>
              </Animated.View>
            );
          })}
          <Animated.View entering={enter(predictions.length + 1)}>
            <Button label="None of these" variant="secondary" onPress={() => navigation.replace('Search')} />
          </Animated.View>
        </View>
      )}

      {!busy && (
        <Text style={s.disclaimer}>
          Estimates are approximate. You can adjust the portion on the next screen.
        </Text>
      )}
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
    photoWrap: { width: '100%', height: PHOTO_H, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: theme.surfaceAlt },
    photo: { width: '100%', height: '100%' },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.amberSoft,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    bannerText: { flex: 1, color: theme.text, fontSize: font.size.sm, lineHeight: 18 },

    status: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
    statusTitle: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold, textAlign: 'center' },
    statusMeta: { color: theme.textMuted, fontSize: font.size.sm, textAlign: 'center', lineHeight: 19 },
    track: { alignSelf: 'stretch', height: 6, borderRadius: radius.pill, backgroundColor: theme.surfaceAlt, overflow: 'hidden', marginTop: spacing.xs },
    fill: { height: '100%', borderRadius: radius.pill },

    notice: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    noticeTitle: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold, textAlign: 'center' },
    noticeBody: { color: theme.textMuted, fontSize: font.size.md, textAlign: 'center', lineHeight: 21, maxWidth: 320 },

    results: { gap: spacing.sm },
    heading: { color: theme.text, fontSize: font.size.xl, fontFamily: font.family.uiBold, letterSpacing: -0.5, marginBottom: spacing.xs },
    prediction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: theme.border,
      gap: spacing.md,
      ...shadow.card,
    },
    predLeft: { flex: 1, gap: 2 },
    predName: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    predMeta: { color: theme.textMuted, fontSize: font.size.sm },
    predRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    predPct: { color: theme.textMuted, fontSize: font.size.md, fontFamily: font.family.monoSemibold },
    disclaimer: { color: theme.textFaint, fontSize: font.size.xs, textAlign: 'center', lineHeight: 16 },
  });
}

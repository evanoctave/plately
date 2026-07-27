import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { classifyImage, getModelStatus, loadModel, type Prediction } from '../ml/recognizer';
import { analyzeMeal } from '../ai/analyze';
import { AiError, PROVIDER_LABELS, type AiErrorCode } from '../ai/types';
import { useAiProvider } from '../state/useAiProvider';
import type { RootStackScreenProps } from '../navigation/types';

// Only the codes the user can act on get a banner. Network blips and
// unparseable replies fall back silently rather than interrupting the log.
function bannerFor(code: AiErrorCode, provider: string): string | null {
  switch (code) {
    case 'invalid_key':
      return `${provider} rejected your API key. Check it in Settings.`;
    case 'quota':
      return `Your ${provider} quota is exhausted. Using the on-device model.`;
    case 'no_vision':
      return `That ${provider} model can't read images. Pick a vision model in Settings.`;
    default:
      return null;
  }
}

export function AnalyzeScreen({ route, navigation }: RootStackScreenProps<'Analyze'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { photoUri } = route.params;
  const provider = useAiProvider((s) => s.provider);
  const providerLabel = provider ? PROVIDER_LABELS[provider] : '';

  const [loading, setLoading] = useState(true);
  const [usingAi, setUsingAi] = useState(provider !== null);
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
    let active = true;

    void (async () => {
      if (provider) {
        try {
          const estimate = await analyzeMeal(photoUri);
          if (!active) return;
          navigation.replace('ConfirmFood', { aiEstimate: estimate, photoUri, source: 'photo' });
          return;
        } catch (error) {
          if (!active) return;
          const code = error instanceof AiError ? error.code : 'bad_response';
          setBanner(bannerFor(code, PROVIDER_LABELS[provider]));
        }
      }
      if (!active) return;
      setUsingAi(false);
      await runOnDevice();
    })();

    return () => {
      active = false;
    };
  }, [photoUri, provider, navigation, runOnDevice]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" transition={150} />

      {banner && (
        <View style={styles.banner}>
          <Ionicons name="alert-circle-outline" size={18} color={theme.amber} />
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      )}

      {downloadPct !== null ? (
        <Card style={styles.loadingCard}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.loadingText}>Downloading model… {downloadPct}%</Text>
          <Text style={styles.noticeBody}>One-time download. Then it works fully offline.</Text>
        </Card>
      ) : loading ? (
        <Card style={styles.loadingCard}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.loadingText}>
            {usingAi ? `Analyzing with ${providerLabel}…` : 'Analyzing on your device…'}
          </Text>
        </Card>
      ) : modelMissing ? (
        <Card style={styles.notice}>
          <Ionicons name="cloud-download-outline" size={28} color={theme.amber} />
          <Text style={styles.noticeTitle}>On-device model not ready</Text>
          <Text style={styles.noticeBody}>
            The recognition model fetches once over the network, then works offline and private.
            Download it now to identify this meal, or add it by searching.
          </Text>
          <Button label="Download model & retry" onPress={() => void downloadAndRetry()} />
          <Button
            label="Search instead"
            variant="secondary"
            onPress={() => navigation.replace('Search')}
          />
        </Card>
      ) : predictions.length === 0 ? (
        <Card style={styles.notice}>
          <Ionicons name="help-circle-outline" size={28} color={theme.textMuted} />
          <Text style={styles.noticeTitle}>Couldn’t identify the food</Text>
          <Text style={styles.noticeBody}>No confident match. Try searching for it instead.</Text>
          <Button label="Search for this food" onPress={() => navigation.replace('Search')} />
        </Card>
      ) : (
        <View style={styles.results}>
          <Text style={styles.heading}>Is this your meal?</Text>
          {predictions.map((p) => (
            <Pressable
              key={p.label}
              onPress={() => {
                if (p.food) {
                  navigation.replace('ConfirmFood', {
                    foodId: p.food.id,
                    photoUri,
                    source: 'photo',
                    suggestedGrams: p.food.servingGrams,
                  });
                } else {
                  navigation.replace('Search');
                }
              }}
              style={({ pressed }) => [styles.prediction, pressed && styles.pressed]}
            >
              <View style={styles.predLeft}>
                <Text style={styles.predName}>{p.food?.name ?? p.displayName}</Text>
                <Text style={styles.predMeta}>
                  {Math.round(p.confidence * 100)}% match
                  {p.food ? '' : ' · tap to search'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.textFaint} />
            </Pressable>
          ))}
          <Button
            label="None of these — search"
            variant="secondary"
            onPress={() => navigation.replace('Search')}
          />
        </View>
      )}

      <Text style={styles.disclaimer}>
        Estimates are approximate. Adjust the portion on the next screen for accuracy.
      </Text>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.lg },
    photo: { width: '100%', height: 240, borderRadius: radius.lg, backgroundColor: theme.surfaceAlt },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    bannerText: { flex: 1, color: theme.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    loadingCard: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
    loadingText: { color: theme.textMuted, fontSize: font.size.md },
    notice: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
    noticeTitle: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    noticeBody: { color: theme.textMuted, fontSize: font.size.md, textAlign: 'center', lineHeight: 20 },
    results: { gap: spacing.md },
    heading: { color: theme.text, fontSize: font.size.xl, fontFamily: font.family.uiBold },
    prediction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    pressed: { opacity: 0.7 },
    predLeft: { gap: 2 },
    predName: { color: theme.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    predMeta: { color: theme.textMuted, fontSize: font.size.sm },
    disclaimer: { color: theme.textFaint, fontSize: font.size.xs, textAlign: 'center', lineHeight: 16 },
  });
}

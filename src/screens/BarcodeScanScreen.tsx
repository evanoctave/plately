// =============================================================================
// BarcodeScanScreen — Fullscreen barcode scanner
// =============================================================================
// Same chrome as the camera (close button, hint, corner guides). Lookups go to
// Open Food Facts; a hit routes straight to ConfirmFood, a miss offers a
// rescan or a custom food.

import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { cameraPermissionAction } from '../permissions/cameraRequest';
import { spacing, font, radius } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { lookupBarcode } from '../data/openFoodFacts';
import { registerTransientFood } from '../data/catalog';
import type { RootStackScreenProps } from '../navigation/types';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'] as const;
const WHITE = '#FFFFFF';
const INK = '#0B0B0E';

type Phase = 'scanning' | 'looking_up' | 'not_found' | 'error';

export function BarcodeScanScreen({ navigation }: RootStackScreenProps<'BarcodeScan'>) {
  const p = useTheme();
  const m = useMotion();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>('scanning');
  const [lastCode, setLastCode] = useState<string | null>(null);
  const busy = useRef(false);

  const handleScan = async (result: BarcodeScanningResult) => {
    if (busy.current || phase === 'looking_up') return;
    const code = result.data?.trim();
    if (!code) return;

    busy.current = true;
    setLastCode(code);
    setPhase('looking_up');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    const lookup = await lookupBarcode(code);
    if (lookup.status === 'found') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      registerTransientFood(lookup.food);
      navigation.replace('ConfirmFood', {
        foodId: lookup.food.id,
        source: 'search',
        suggestedGrams: lookup.food.servingGrams,
      });
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    setPhase(lookup.status === 'not_found' ? 'not_found' : 'error');
    busy.current = false;
  };

  const rescan = () => {
    busy.current = false;
    setLastCode(null);
    setPhase('scanning');
  };

  if (!permission) {
    return <View style={styles.blank} />;
  }

  if (!permission.granted) {
    const permissionAction = cameraPermissionAction(permission.canAskAgain);
    const continueToScanner = () => {
      if (permissionAction.kind === 'settings') {
        void Linking.openSettings();
        return;
      }
      void requestPermission();
    };

    return (
      <SafeAreaView style={styles.permission}>
        <View style={styles.permBody}>
          <View style={styles.permIcon}>
            <Icon name="barcode" size={32} color={p.textMuted} />
          </View>
          <Text style={styles.permTitle}>Camera access</Text>
          <Text style={styles.permText}>
            {permissionAction.kind === 'settings'
              ? 'Camera access is off for EvoEat. Turn it on in Settings to scan a barcode.'
              : 'EvoEat uses the camera to read product barcodes and look up their nutrition.'}
          </Text>
        </View>
        <View style={styles.permFooter}>
          <Button label={permissionAction.label} onPress={continueToScanner} />
          <Button label="Not now" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const enter = m.reduced ? undefined : FadeInDown.duration(220);
  const exit = m.reduced ? undefined : FadeOut.duration(120);

  return (
    <View style={styles.root}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={phase === 'scanning' ? (r) => void handleScan(r) : undefined}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Tap onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close scanner">
            <Icon name="close" size={26} color={WHITE} />
          </Tap>
          <Animated.View style={styles.hintPill} entering={m.reduced ? undefined : FadeIn.delay(300).duration(300)}>
            <Text style={styles.hintText}>Line up the barcode</Text>
          </Animated.View>
          <View style={{ width: 52 }} />
        </View>

        <View pointerEvents="none" style={styles.frame}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>

        <View style={styles.bottom}>
          {phase === 'looking_up' && (
            <Animated.View style={styles.statusCard} entering={enter} exiting={exit}>
              <ActivityIndicator color={p.text} />
              <Text style={styles.statusText}>Looking up {lastCode}</Text>
            </Animated.View>
          )}
          {phase === 'not_found' && (
            <Animated.View style={styles.statusCard} entering={enter} exiting={exit}>
              <Text style={styles.statusTitle}>Not in the database yet</Text>
              <Text style={styles.statusText}>
                Open Food Facts doesn't have this product. Scan again, or add it as a custom food.
              </Text>
              <View style={styles.statusButtons}>
                <Button label="Scan again" variant="secondary" size="sm" onPress={rescan} style={styles.statusBtn} />
                <Button label="Add custom food" size="sm" onPress={() => navigation.replace('AddCustomFood')} style={styles.statusBtn} />
              </View>
            </Animated.View>
          )}
          {phase === 'error' && (
            <Animated.View style={styles.statusCard} entering={enter} exiting={exit}>
              <Text style={styles.statusTitle}>Couldn't connect</Text>
              <Text style={styles.statusText}>Barcode lookup needs an internet connection.</Text>
              <Button label="Try again" variant="secondary" size="sm" onPress={rescan} />
            </Animated.View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: INK },
    blank: { flex: 1, backgroundColor: p.bg },
    overlay: { flex: 1, justifyContent: 'space-between' },
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg },
    hintPill: {
      backgroundColor: 'rgba(11,11,14,0.55)',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
    },
    hintText: { color: WHITE, fontSize: font.size.sm, fontFamily: font.family.uiMedium },
    iconBtn: {
      width: 52,
      height: 52,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(11,11,14,0.5)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: { alignSelf: 'center', width: '78%', height: 170 },
    corner: { position: 'absolute', width: 26, height: 26, borderColor: 'rgba(255,255,255,0.85)' },
    tl: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 10 },
    tr: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 10 },
    bl: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 10 },
    br: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 10 },
    bottom: { padding: spacing.lg, gap: spacing.md, minHeight: 96 },
    statusCard: {
      backgroundColor: p.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.sm,
      alignItems: 'center',
    },
    statusTitle: { color: p.text, fontSize: font.size.lg, fontFamily: font.family.uiSemibold },
    statusText: { color: p.textMuted, fontSize: font.size.sm, textAlign: 'center', lineHeight: 19, fontFamily: font.family.ui },
    statusButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, alignSelf: 'stretch' },
    statusBtn: { flex: 1 },
    permission: { flex: 1, backgroundColor: p.bg },
    permBody: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm },
    permIcon: {
      width: 72,
      height: 72,
      borderRadius: radius.pill,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    permTitle: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold, letterSpacing: -0.5 },
    permText: { color: p.textMuted, fontSize: font.size.md, textAlign: 'center', lineHeight: 22, maxWidth: 320 },
    permFooter: { padding: spacing.lg, gap: spacing.xs },
  });
}

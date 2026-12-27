// =============================================================================
// CameraScreen — Fullscreen capture
// =============================================================================
// Viewfinder with corner guides for the plate, a sprung shutter, library
// picker, and camera flip. The permission state is a proper screen, not a
// bare alert, and routes to Settings when the OS won't ask again.

import { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Icon } from '../components/Icon';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { cameraPermissionAction } from '../permissions/cameraRequest';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import type { RootStackScreenProps } from '../navigation/types';

const GUIDE = 26;
const WHITE = '#FFFFFF';
const INK = '#0B0B0E';

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: INK },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg },
  hintPill: {
    backgroundColor: 'rgba(11,11,14,0.55)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  hintText: { color: WHITE, fontSize: font.size.sm, fontFamily: font.family.uiMedium },
  guide: {
    position: 'absolute',
    left: spacing.xl,
    right: spacing.xl,
    top: '22%',
    bottom: '28%',
  },
  corner: {
    position: 'absolute',
    width: GUIDE,
    height: GUIDE,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  tl: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 10 },
  tr: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 10 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 10 },
  br: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 10 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xxl + spacing.sm,
    paddingBottom: spacing.lg,
  },
  iconBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(11,11,14,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: WHITE },
  flash: { ...StyleSheet.absoluteFillObject, backgroundColor: WHITE },
});

function Shutter({ onPress, busy }: { onPress: () => void; busy: boolean }) {
  const m = useMotion();
  const pressed = useSharedValue(0);
  const inner = useAnimatedStyle(() => ({ transform: [{ scale: 1 - pressed.value * 0.18 }] }));
  return (
    <Animated.View>
      <Tap
        onPress={onPress}
        onPressIn={() => {
          pressed.value = withTiming(1, { duration: m.ms('fast') });
        }}
        onPressOut={() => {
          pressed.value = withSpring(0, m.spring('press'));
        }}
        disabled={busy}
        scaleTo={1}
        dimTo={1}
        style={styles.shutterOuter}
        accessibilityRole="button"
        accessibilityLabel="Take photo"
        accessibilityState={{ busy }}
      >
        <Animated.View style={[styles.shutterInner, inner, busy && { opacity: 0.5 }]} />
      </Tap>
    </Animated.View>
  );
}

export function CameraScreen({ navigation }: RootStackScreenProps<'Camera'>) {
  const p = useTheme();
  const m = useMotion();
  const permStyles = useMemo(() => makePermStyles(p), [p]);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [busy, setBusy] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  const goAnalyze = (uri: string) => navigation.replace('Analyze', { photoUri: uri });

  const capture = async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      if (!m.reduced) {
        flash.value = 0.7;
        flash.value = withTiming(0, { duration: 260 });
      }
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) goAnalyze(photo.uri);
    } finally {
      setBusy(false);
    }
  };

  const pickFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) goAnalyze(result.assets[0].uri);
  };

  if (!permission) {
    return <View style={permStyles.blank} />;
  }

  if (!permission.granted) {
    const permissionAction = cameraPermissionAction(permission.canAskAgain);
    const continueToCamera = () => {
      if (permissionAction.kind === 'settings') {
        void Linking.openSettings();
        return;
      }
      void requestPermission();
    };

    return (
      <SafeAreaView style={permStyles.permission}>
        <View style={permStyles.permBody}>
          <View style={permStyles.permIcon}>
            <Icon name="camera" size={32} color={p.textMuted} />
          </View>
          <Text style={permStyles.permTitle}>Camera access</Text>
          <Text style={permStyles.permText}>
            {permissionAction.kind === 'settings'
              ? 'Camera access is off for EvoEat. Turn it on in Settings to photograph a meal.'
              : 'EvoEat uses the camera to photograph meals and estimate their nutrition on this device.'}
          </Text>
        </View>
        <View style={permStyles.permFooter}>
          <Button label={permissionAction.label} onPress={continueToCamera} />
          <Button label="Choose from library instead" variant="ghost" onPress={() => void pickFromLibrary()} />
          <Button label="Not now" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} />
      <Animated.View pointerEvents="none" style={[styles.flash, flashStyle]} />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Tap onPress={() => navigation.goBack()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close camera">
            <Icon name="close" size={26} color={WHITE} />
          </Tap>
          <Animated.View style={styles.hintPill} entering={m.reduced ? undefined : FadeIn.delay(300).duration(300)}>
            <Text style={styles.hintText}>Frame the whole plate</Text>
          </Animated.View>
          <View style={{ width: 52 }} />
        </View>

        <View pointerEvents="none" style={styles.guide}>
          <Corner style={styles.tl} />
          <Corner style={styles.tr} />
          <Corner style={styles.bl} />
          <Corner style={styles.br} />
        </View>

        <View style={styles.bottomBar}>
          <Tap onPress={() => void pickFromLibrary()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Pick from library">
            <Icon name="images" size={24} color={WHITE} />
          </Tap>

          <Shutter onPress={() => void capture()} busy={busy} />

          <Tap
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
          >
            <Icon name="camera-flip" size={26} color={WHITE} />
          </Tap>
        </View>
      </SafeAreaView>
    </View>
  );
}

function makePermStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    blank: { flex: 1, backgroundColor: p.bg },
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

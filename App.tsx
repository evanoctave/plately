// =============================================================================
// App.tsx — Application root
// =============================================================================
// Top-level mount point. Responsibilities:
//   1. Load the custom fonts (Space Grotesk + JetBrains Mono).
//   2. Wait for the persisted settings store to hydrate from AsyncStorage.
//   3. Set the system default font on `Text` so unstyled text still looks right.
//   4. Warm up the on-device recognizer + the custom-foods catalog in the
//      background so the first user interaction feels instant.
//   5. Render the navigator inside the providers RN needs (gesture root,
//      safe-area, status bar), plus the global toast host.
//
// The Splash → first paint sequence:
//   native splash (assets/splash.png, same mark on the same background)
//     → LaunchScreen (identical composition, drawn in-app while fonts + settings load)
//     → RootNavigator, cross-faded in
//
// Anything async-but-non-blocking (model warmup, catalog load) is fired in
// effects and allowed to fail silently — the UI falls back gracefully.

import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';

import { RootNavigator } from './src/navigation/RootNavigator';
import { ToastHost } from './src/components/Toast';
import { Logo } from './src/components/Logo';
import { useSettings } from './src/state/useSettings';
import { loadModel } from './src/ml/recognizer';
import { refreshCustomFoods } from './src/data/catalog';
import { bootstrapServices } from './src/bootstrap';
import { palette, font } from './src/theme';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { loadScreenshotMode, type ScreenshotMode } from './src/dev/screenshotMode';

// Set the default font on the `Text` component so any unstyled <Text> still
// renders in our UI typeface. RN exposes this through a private `defaultProps`
// surface that's not in the public types — the cast is intentional.
const TextDefaults = Text as unknown as { defaultProps?: { style?: unknown } };
TextDefaults.defaultProps = TextDefaults.defaultProps ?? {};
TextDefaults.defaultProps.style = { fontFamily: font.family.ui };

/** Mirrors the native splash so the hand-off is invisible. Sized to match assets/splash.png. */
function LaunchScreen() {
  const p = useTheme();
  return (
    <Animated.View style={[styles.launch, { backgroundColor: p.bg }]} exiting={FadeOut.duration(220)}>
      <Logo size={100} />
    </Animated.View>
  );
}

function Shell({ screenshot }: { screenshot: ScreenshotMode | null }) {
  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(260)}>
      <RootNavigator initialState={screenshot?.initialState} />
      <ToastHost />
    </Animated.View>
  );
}

export default function App() {
  const hydrated = useSettings((s) => s.hydrated);
  const darkMode = useSettings((s) => s.darkMode);
  const [fontsLoaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
  });

  // Dev-only screenshot harness; resolves to null in release builds.
  const [screenshot, setScreenshot] = useState<ScreenshotMode | null | undefined>(undefined);
  useEffect(() => {
    void loadScreenshotMode().then(setScreenshot);
  }, []);

  useEffect(() => {
    void loadModel().catch(() => undefined);
    void refreshCustomFoods().catch(() => undefined);
    return bootstrapServices();
  }, []);

  const ready = hydrated && fontsLoaded && screenshot !== undefined;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style={darkMode ? 'light' : 'dark'} />
        <ThemeProvider>{ready ? <Shell screenshot={screenshot ?? null} /> : <LaunchScreen />}</ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  launch: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

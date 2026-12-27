// =============================================================================
// dev/screenshotMode — Headless screenshot harness (development builds only)
// =============================================================================
// Lets a script land the app on any screen with a given navigation state and
// no on-screen interaction, so store screenshots can be captured from a
// simulator by writing two AsyncStorage keys before launch:
//
//   evoeat.dev.screenshot   "1"            silences LogBox, enables the harness
//   evoeat.dev.navState     <JSON>         React Navigation InitialState
//
// Everything here is a no-op in release builds (`__DEV__` is false), and a
// no-op in development unless the first key is present.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { LogBox } from 'react-native';
import type { InitialState } from '@react-navigation/native';

export const SCREENSHOT_FLAG_KEY = 'evoeat.dev.screenshot';
export const SCREENSHOT_NAV_KEY = 'evoeat.dev.navState';

export interface ScreenshotMode {
  initialState?: InitialState;
}

export async function loadScreenshotMode(): Promise<ScreenshotMode | null> {
  if (!__DEV__) return null;
  try {
    const flag = await AsyncStorage.getItem(SCREENSHOT_FLAG_KEY);
    if (flag !== '1') return null;
    LogBox.ignoreAllLogs(true);
    const raw = await AsyncStorage.getItem(SCREENSHOT_NAV_KEY);
    return { initialState: raw ? (JSON.parse(raw) as InitialState) : undefined };
  } catch {
    return null;
  }
}

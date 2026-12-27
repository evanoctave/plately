// =============================================================================
// theme/motion — Easing curves + reduced-motion aware timing
// =============================================================================
// Pairs with the `motion` tokens in `theme/index.ts`. Kept in its own module
// because it imports reanimated, which the pure token file (and its tests)
// must not depend on.
//
//   ease.out      — exponential ease-out. The default for anything that
//                   reveals or settles (fills, fades, slides in).
//   ease.inOut    — symmetric. Only for things that move and come back.
//   useMotion()   — returns durations that collapse to 0 when the user has
//                   "Reduce Motion" on, so every animation honors the setting
//                   without a conditional at each call site.

import { Easing, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';

import { motion } from './index';

export const ease = {
  out: Easing.out(Easing.quad),
  outStrong: Easing.bezier(0.16, 1, 0.3, 1), // ease-out-expo
  inOut: Easing.inOut(Easing.quad),
} as const;

type DurationKey = keyof typeof motion.duration;

export interface MotionConfig {
  /** True when the OS "Reduce Motion" switch is on. */
  reduced: boolean;
  /** Pick a duration token; returns 0 when motion is reduced. */
  ms: (key: DurationKey) => number;
  /** `withTiming` preset using a duration token + the standard ease-out curve. */
  timing: (key: DurationKey) => Parameters<typeof withTiming>[1];
  /** `withSpring` preset. Collapses to an instant spring when motion is reduced. */
  spring: (key: keyof typeof motion.spring) => Parameters<typeof withSpring>[1];
}

export function useMotion(): MotionConfig {
  const reduced = useReducedMotion();
  const ms = (key: DurationKey) => (reduced ? 0 : motion.duration[key]);
  return {
    reduced,
    ms,
    timing: (key) => ({ duration: ms(key), easing: ease.outStrong }),
    spring: (key) =>
      reduced ? { mass: 0.1, damping: 100, stiffness: 2000 } : motion.spring[key],
  };
}

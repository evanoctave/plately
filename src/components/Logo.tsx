// =============================================================================
// Logo — The EvoEat mark, as vector
// =============================================================================
// The same character that lives in assets/icon.png (a round eater with three
// tufts, a wedge mouth, and two legs), drawn with react-native-svg so it can
// sit on any background at any size without a raster asset.
//
//   <Logo size={72} />                    — accent tile, white mark (app-icon look)
//   <Logo size={32} variant="mark" />     — just the mark, in `color`
//
// Geometry is authored in a 1024 box to match the icon, then scaled.

import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';

interface LogoProps {
  size?: number;
  variant?: 'tile' | 'mark';
  /** Mark color (variant="mark") or tile color (variant="tile"). */
  color?: string;
  /** Mark color on the tile. Defaults to white. */
  markColor?: string;
}

const BOX = 1024;
const CX = 500;
const CY = 520;
const R = 232;
const MOUTH_DEG = 23;

function polar(deg: number, r: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

// Body: a circle with a wedge cut out on the right (the mouth). Start at the
// upper lip, sweep the long way around through the top/left/bottom, end at
// the lower lip, then close back to the center.
function bodyPath(): string {
  const [ax, ay] = polar(-MOUTH_DEG, R);
  const [bx, by] = polar(MOUTH_DEG, R);
  return `M ${CX} ${CY} L ${ax.toFixed(1)} ${ay.toFixed(1)} A ${R} ${R} 0 1 0 ${bx.toFixed(1)} ${by.toFixed(1)} Z`;
}

export function Logo({ size = 64, variant = 'tile', color, markColor }: LogoProps) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const tile = color ?? accent;
  const mark = variant === 'tile' ? (markColor ?? p.white) : (color ?? p.text);
  const eye = variant === 'tile' ? tile : p.bg;
  const d = useMemo(bodyPath, []);

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel="EvoEat">
      <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
        {variant === 'tile' && <Rect x={0} y={0} width={BOX} height={BOX} rx={BOX * 0.2237} fill={tile} />}
        {/* tufts */}
        <Circle cx={CX - 68} cy={CY - 236} r={30} fill={mark} />
        <Circle cx={CX} cy={CY - 262} r={36} fill={mark} />
        <Circle cx={CX + 68} cy={CY - 236} r={30} fill={mark} />
        {/* body */}
        <Path d={d} fill={mark} />
        {/* eye */}
        <Circle cx={CX + 44} cy={CY - 126} r={27} fill={eye} />
        {/* food */}
        <Circle cx={CX + 150} cy={CY - 22} r={34} fill={mark} />
        <Circle cx={CX + 212} cy={CY + 18} r={17} fill={mark} />
        {/* legs */}
        <Path
          d={`M ${CX - 28} ${CY + 212} L ${CX - 40} ${CY + 290} L ${CX - 6} ${CY + 290}`}
          stroke={mark}
          strokeWidth={26}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d={`M ${CX + 42} ${CY + 212} L ${CX + 60} ${CY + 290} L ${CX + 96} ${CY + 290}`}
          stroke={mark}
          strokeWidth={26}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

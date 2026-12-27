// =============================================================================
// Icon — The app's icon vocabulary (Phosphor)
// =============================================================================
// One component, one set, three weights used on purpose:
//
//   regular   list rows, inline affordances, inactive tab      (default)
//   fill      the active tab, favorites, "done" marks
//   duotone   feature tiles and empty-state discs: the shape in `color`, the
//             fill in the same hue at low opacity. Looks drawn-for-us.
//
// Names are semantic ("flame", "trend-up"), never the vendor's. Each glyph is
// imported from its own file so the bundle only carries what the app uses.
// Phosphor Icons, MIT, https://phosphoricons.com

import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { AppleLogoIcon } from 'phosphor-react-native/src/icons/AppleLogo';
import { AppStoreLogoIcon } from 'phosphor-react-native/src/icons/AppStoreLogo';
import { ArrowDownIcon } from 'phosphor-react-native/src/icons/ArrowDown';
import { ArrowLeftIcon } from 'phosphor-react-native/src/icons/ArrowLeft';
import { ArrowUpIcon } from 'phosphor-react-native/src/icons/ArrowUp';
import { BarbellIcon } from 'phosphor-react-native/src/icons/Barbell';
import { BarcodeIcon } from 'phosphor-react-native/src/icons/Barcode';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { BowlFoodIcon } from 'phosphor-react-native/src/icons/BowlFood';
import { CalculatorIcon } from 'phosphor-react-native/src/icons/Calculator';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CalendarCheckIcon } from 'phosphor-react-native/src/icons/CalendarCheck';
import { CalendarDotsIcon } from 'phosphor-react-native/src/icons/CalendarDots';
import { CameraIcon } from 'phosphor-react-native/src/icons/Camera';
import { CameraRotateIcon } from 'phosphor-react-native/src/icons/CameraRotate';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { ChartBarIcon } from 'phosphor-react-native/src/icons/ChartBar';
import { ChartPieSliceIcon } from 'phosphor-react-native/src/icons/ChartPieSlice';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CheckSquareIcon } from 'phosphor-react-native/src/icons/CheckSquare';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CloudIcon } from 'phosphor-react-native/src/icons/Cloud';
import { CloudArrowDownIcon } from 'phosphor-react-native/src/icons/CloudArrowDown';
import { CloudArrowUpIcon } from 'phosphor-react-native/src/icons/CloudArrowUp';
import { DownloadSimpleIcon } from 'phosphor-react-native/src/icons/DownloadSimple';
import { DropIcon } from 'phosphor-react-native/src/icons/Drop';
import { DropHalfBottomIcon } from 'phosphor-react-native/src/icons/DropHalfBottom';
import { EnvelopeIcon } from 'phosphor-react-native/src/icons/Envelope';
import { ExportIcon } from 'phosphor-react-native/src/icons/Export';
import { FacebookLogoIcon } from 'phosphor-react-native/src/icons/FacebookLogo';
import { FileTextIcon } from 'phosphor-react-native/src/icons/FileText';
import { FireIcon } from 'phosphor-react-native/src/icons/Fire';
import { ForkKnifeIcon } from 'phosphor-react-native/src/icons/ForkKnife';
import { GaugeIcon } from 'phosphor-react-native/src/icons/Gauge';
import { GearSixIcon } from 'phosphor-react-native/src/icons/GearSix';
import { GenderFemaleIcon } from 'phosphor-react-native/src/icons/GenderFemale';
import { GenderMaleIcon } from 'phosphor-react-native/src/icons/GenderMale';
import { GenderNonbinaryIcon } from 'phosphor-react-native/src/icons/GenderNonbinary';
import { GoogleLogoIcon } from 'phosphor-react-native/src/icons/GoogleLogo';
import { HamburgerIcon } from 'phosphor-react-native/src/icons/Hamburger';
import { HourglassIcon } from 'phosphor-react-native/src/icons/Hourglass';
import { IceCreamIcon } from 'phosphor-react-native/src/icons/IceCream';
import { ImagesIcon } from 'phosphor-react-native/src/icons/Images';
import { InstagramLogoIcon } from 'phosphor-react-native/src/icons/InstagramLogo';
import { LeafIcon } from 'phosphor-react-native/src/icons/Leaf';
import { LightbulbIcon } from 'phosphor-react-native/src/icons/Lightbulb';
import { LightningIcon } from 'phosphor-react-native/src/icons/Lightning';
import { ListBulletsIcon } from 'phosphor-react-native/src/icons/ListBullets';
import { LockSimpleIcon } from 'phosphor-react-native/src/icons/LockSimple';
import { MagnifyingGlassIcon } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { MedalIcon } from 'phosphor-react-native/src/icons/Medal';
import { MinusIcon } from 'phosphor-react-native/src/icons/Minus';
import { MoonIcon } from 'phosphor-react-native/src/icons/Moon';
import { PaletteIcon } from 'phosphor-react-native/src/icons/Palette';
import { PencilSimpleIcon } from 'phosphor-react-native/src/icons/PencilSimple';
import { PersonSimpleWalkIcon } from 'phosphor-react-native/src/icons/PersonSimpleWalk';
import { PlusIcon } from 'phosphor-react-native/src/icons/Plus';
import { PlusCircleIcon } from 'phosphor-react-native/src/icons/PlusCircle';
import { QuestionIcon } from 'phosphor-react-native/src/icons/Question';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { SnowflakeIcon } from 'phosphor-react-native/src/icons/Snowflake';
import { SparkleIcon } from 'phosphor-react-native/src/icons/Sparkle';
import { SquaresFourIcon } from 'phosphor-react-native/src/icons/SquaresFour';
import { StarIcon } from 'phosphor-react-native/src/icons/Star';
import { ThumbsDownIcon } from 'phosphor-react-native/src/icons/ThumbsDown';
import { ThumbsUpIcon } from 'phosphor-react-native/src/icons/ThumbsUp';
import { TiktokLogoIcon } from 'phosphor-react-native/src/icons/TiktokLogo';
import { TimerIcon } from 'phosphor-react-native/src/icons/Timer';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { TrendDownIcon } from 'phosphor-react-native/src/icons/TrendDown';
import { TrendUpIcon } from 'phosphor-react-native/src/icons/TrendUp';
import { TrophyIcon } from 'phosphor-react-native/src/icons/Trophy';
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle';
import { UsersIcon } from 'phosphor-react-native/src/icons/Users';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { XLogoIcon } from 'phosphor-react-native/src/icons/XLogo';
import { YoutubeLogoIcon } from 'phosphor-react-native/src/icons/YoutubeLogo';

export type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';

type Glyph = ComponentType<{
  size?: number | string;
  color?: string;
  weight?: IconWeight;
  duotoneColor?: string;
  duotoneOpacity?: number;
  mirrored?: boolean;
  style?: StyleProp<ViewStyle>;
}>;

const GLYPHS = {
  // actions
  'plus': PlusIcon,
  'plus-circle': PlusCircleIcon,
  'minus': MinusIcon,
  'close': XIcon,
  'close-circle': XCircleIcon,
  'check': CheckIcon,
  'check-circle': CheckCircleIcon,
  'check-square': CheckSquareIcon,
  'chevron-right': CaretRightIcon,
  'arrow-left': ArrowLeftIcon,
  'arrow-up': ArrowUpIcon,
  'arrow-down': ArrowDownIcon,
  'search': MagnifyingGlassIcon,
  'share': ExportIcon,
  'download': DownloadSimpleIcon,
  'pencil': PencilSimpleIcon,
  'trash': TrashIcon,
  'sign-out': SignOutIcon,
  // capture
  'camera': CameraIcon,
  'camera-flip': CameraRotateIcon,
  'images': ImagesIcon,
  'barcode': BarcodeIcon,
  // nutrition
  'flame': FireIcon,
  'water': DropIcon,
  'water-half': DropHalfBottomIcon,
  'leaf': LeafIcon,
  'barbell': BarbellIcon,
  'fork-knife': ForkKnifeIcon,
  'bowl': BowlFoodIcon,
  'burger': HamburgerIcon,
  'ice-cream': IceCreamIcon,
  'scale': ScalesIcon,
  // data
  'chart-bar': ChartBarIcon,
  'chart-pie': ChartPieSliceIcon,
  'trend-up': TrendUpIcon,
  'trend-down': TrendDownIcon,
  'calendar': CalendarBlankIcon,
  'calendar-dots': CalendarDotsIcon,
  'today': CalendarCheckIcon,
  'clock': ClockIcon,
  'timer': TimerIcon,
  'hourglass': HourglassIcon,
  'gauge': GaugeIcon,
  'lightning': LightningIcon,
  'walk': PersonSimpleWalkIcon,
  // rewards
  'trophy': TrophyIcon,
  'medal': MedalIcon,
  'star': StarIcon,
  'sparkle': SparkleIcon,
  'snowflake': SnowflakeIcon,
  'lightbulb': LightbulbIcon,
  // system
  'gear': GearSixIcon,
  'bell': BellIcon,
  'moon': MoonIcon,
  'palette': PaletteIcon,
  'lock': LockSimpleIcon,
  'shield-check': ShieldCheckIcon,
  'file-text': FileTextIcon,
  'calculator': CalculatorIcon,
  'list': ListBulletsIcon,
  'grid': SquaresFourIcon,
  'circle': CircleIcon,
  'question': QuestionIcon,
  'warning': WarningCircleIcon,
  'envelope': EnvelopeIcon,
  'cloud': CloudIcon,
  'cloud-upload': CloudArrowUpIcon,
  'cloud-download': CloudArrowDownIcon,
  // people
  'user-circle': UserCircleIcon,
  'users': UsersIcon,
  'male': GenderMaleIcon,
  'female': GenderFemaleIcon,
  'nonbinary': GenderNonbinaryIcon,
  'thumbs-up': ThumbsUpIcon,
  'thumbs-down': ThumbsDownIcon,
  // brands
  'apple': AppleLogoIcon,
  'google': GoogleLogoIcon,
  'facebook': FacebookLogoIcon,
  'instagram': InstagramLogoIcon,
  'tiktok': TiktokLogoIcon,
  'x-logo': XLogoIcon,
  'youtube': YoutubeLogoIcon,
  'app-store': AppStoreLogoIcon,
} satisfies Record<string, Glyph>;

export type IconName = keyof typeof GLYPHS;

export const ICON_NAMES = Object.keys(GLYPHS) as IconName[];

export function isIconName(value: string): value is IconName {
  return value in GLYPHS;
}

interface IconProps {
  /** A semantic name. Unknown strings (from data files) fall back to a circle. */
  name: IconName | string;
  size?: number;
  color?: string;
  weight?: IconWeight;
  /** Duotone only: the secondary fill color. Defaults to `color`. */
  duotoneColor?: string;
  /** Duotone only: opacity of the secondary fill. Defaults to 0.2. */
  duotoneOpacity?: number;
  style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 22, color, weight = 'regular', duotoneColor, duotoneOpacity, style }: IconProps) {
  const Glyph: Glyph = isIconName(name) ? GLYPHS[name] : CircleIcon;
  return (
    <Glyph
      size={size}
      color={color}
      weight={weight}
      duotoneColor={duotoneColor ?? color}
      duotoneOpacity={duotoneOpacity}
      style={style}
    />
  );
}

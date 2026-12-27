// =============================================================================
// ListGroup + ListRow — Settings-style grouped rows
// =============================================================================
// One vocabulary for every "list of things you can tap" in the app: Settings,
// Appearance, the EvoEat+ extras, privacy links. A group is a bordered surface
// with hairline dividers between rows; a row is leading icon + title/subtitle
// + a trailing element (chevron, switch, value text, or nothing).
//
//   <ListGroup>
//     <ListRow icon="trophy" title="Achievements" onPress={...} />
//     <ListRow icon="moon" title="Dark mode" trailing={<Switch … />} />
//   </ListGroup>
//
// Rows with `onPress` get press feedback via `Tap`; rows without stay static.

import { Children, useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from '../components/Icon';

import { Tap } from './Tap';
import { font, radius, shadow, spacing } from '../theme';
import { useTheme } from '../theme/ThemeContext';

interface ListGroupProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ListGroup({ children, style }: ListGroupProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 && <View style={styles.divider} />}
          {child}
        </View>
      ))}
    </View>
  );
}

type Tone = 'default' | 'accent' | 'danger';

interface ListRowProps {
  icon?: IconName;
  /** Overrides the icon color; defaults to the row's tone. */
  iconColor?: string;
  title: string;
  subtitle?: string;
  /** Right-aligned text, e.g. a current value. */
  value?: string;
  /** Custom trailing element; replaces the chevron. */
  trailing?: ReactNode;
  /** Show a disclosure chevron. Defaults to true when `onPress` is set. */
  chevron?: boolean;
  tone?: Tone;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function ListRow({
  icon,
  iconColor,
  title,
  subtitle,
  value,
  trailing,
  chevron,
  tone = 'default',
  onPress,
  disabled,
  accessibilityLabel,
}: ListRowProps) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const toneColor = tone === 'danger' ? p.red : tone === 'accent' ? p.accent : p.text;
  const showChevron = chevron ?? (!!onPress && !trailing);

  const body = (
    <View style={styles.row}>
      {icon && (
        <Icon name={icon} size={20} color={iconColor ?? (tone === 'default' ? p.textMuted : toneColor)} style={styles.icon} />
      )}
      <View style={styles.body}>
        <Text style={[styles.title, { color: toneColor }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle && (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {value && <Text style={styles.value}>{value}</Text>}
      {trailing}
      {showChevron && <Icon name="chevron-right" size={17} color={p.textFaint} />}
    </View>
  );

  if (!onPress) return body;

  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.99}
      dimTo={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {body}
    </Tap>
  );
}

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    group: {
      backgroundColor: p.surface,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      overflow: 'hidden',
      ...shadow.card,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.border,
      marginLeft: spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md + 1,
      minHeight: 52,
    },
    icon: { width: 22, textAlign: 'center' },
    body: { flex: 1, gap: 1 },
    title: { fontSize: font.size.md, fontFamily: font.family.uiMedium },
    subtitle: { color: p.textMuted, fontSize: font.size.sm, lineHeight: 18 },
    value: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
  });
}

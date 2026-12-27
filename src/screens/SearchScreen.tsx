import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, Pressable } from 'react-native';
import { Icon } from '../components/Icon';
import { useFocusEffect } from '@react-navigation/native';

import { Tap } from '../components/Tap';
import { EmptyState } from '../components/EmptyState';
import { spacing, font, radius, alpha } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useSettings } from '../state/useSettings';
import { searchCatalog, refreshCustomFoods } from '../data/catalog';
import { isCustomId } from '../db/customFoods';
import type { FoodItem } from '../data/foods';
import { fmtInt } from '../utils/format';
import type { RootStackScreenProps } from '../navigation/types';

export function SearchScreen({ navigation }: RootStackScreenProps<'Search'>) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p), [p]);
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState(0);

  useFocusEffect(
    useCallback(() => {
      void refreshCustomFoods().then(() => setVersion((v) => v + 1));
    }, []),
  );

  void version;
  const results = searchCatalog(query);

  const pick = (food: FoodItem) =>
    navigation.replace('ConfirmFood', {
      foodId: food.id,
      source: 'search',
      suggestedGrams: food.servingGrams,
    });

  const renderItem = ({ item }: { item: FoodItem }) => (
    <Tap
      onPress={() => pick(item)}
      style={styles.row}
      scaleTo={0.99}
      dimTo={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${fmtInt(item.per100g.calories)} calories per 100 grams`}
    >
      <View style={styles.rowBody}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          {isCustomId(item.id) && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Mine</Text>
            </View>
          )}
        </View>
        <Text style={styles.meta}>
          {item.category} · {fmtInt(item.per100g.calories)} kcal / 100 g
        </Text>
      </View>
      <View style={[styles.addBtn, { backgroundColor: alpha(accent, 0.12) }]}>
        <Icon name="plus" size={18} weight="bold" color={accent} />
      </View>
    </Tap>
  );

  return (
    <View style={styles.root}>
      <View style={styles.searchBar}>
        <Icon name="search" size={18} color={p.textFaint} />
        <TextInput
          style={styles.input}
          placeholder="Search foods"
          placeholderTextColor={p.textFaint}
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessibilityLabel="Search foods"
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
            <Icon name="close-circle" size={18} color={p.textFaint} />
          </Pressable>
        )}
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          query.length === 0 ? (
            <View style={styles.shortcuts}>
              <Tap onPress={() => navigation.navigate('BarcodeScan')} style={styles.shortcut} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Scan a barcode">
                <Icon name="barcode" size={22} color={p.text} />
                <Text style={styles.shortcutText}>Scan barcode</Text>
              </Tap>
              <Tap onPress={() => navigation.navigate('AddCustomFood')} style={styles.shortcut} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Create a custom food">
                <Icon name="plus-circle" size={22} color={p.text} />
                <Text style={styles.shortcutText}>Create food</Text>
              </Tap>
            </View>
          ) : null
        }
        ListEmptyComponent={
          query.length === 0 ? null : (
            <EmptyState
              icon="search"
              title={`No match for "${query}"`}
              hint="Create it once and it will show up in every future search."
              action={{ label: 'Create custom food', onPress: () => navigation.navigate('AddCustomFood') }}
              compact
            />
          )
        }
      />
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: p.bg },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginHorizontal: spacing.lg,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
      paddingHorizontal: spacing.md,
      height: 44,
      backgroundColor: p.surfaceAlt,
      borderRadius: radius.md,
    },
    input: { flex: 1, color: p.text, fontSize: font.size.md, fontFamily: font.family.ui, paddingVertical: 0, height: 44 },
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
    shortcuts: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.sm, marginBottom: spacing.xs },
    shortcut: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      height: 48,
      borderRadius: radius.md,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    shortcutText: { color: p.text, fontSize: font.size.sm, fontFamily: font.family.uiSemibold },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md, gap: spacing.md },
    rowBody: { flex: 1, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    name: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold, flexShrink: 1 },
    badge: { backgroundColor: p.surfaceAlt, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 1 },
    badgeText: { color: p.textMuted, fontSize: font.size.xs, fontFamily: font.family.uiSemibold },
    meta: { color: p.textMuted, fontSize: font.size.sm },
    addBtn: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border },
  });
}

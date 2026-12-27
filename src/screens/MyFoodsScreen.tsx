import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Alert } from 'react-native';
import { Icon } from '../components/Icon';
import { useFocusEffect } from '@react-navigation/native';

import { Button } from '../components/Button';
import { Tap } from '../components/Tap';
import { EmptyState } from '../components/EmptyState';
import { spacing, font, radius } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { getCustomFoods, deleteCustomFood } from '../db/customFoods';
import { refreshCustomFoods } from '../data/catalog';
import type { FoodItem } from '../data/foods';
import { fmtInt } from '../utils/format';
import type { RootStackScreenProps } from '../navigation/types';

function makeStyles(p: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: p.bg },
    list: { padding: spacing.lg, flexGrow: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    rowBody: { flex: 1, gap: 2 },
    name: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    meta: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono },
    delBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: p.border },
    footer: { padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
  });
}

export function MyFoodsScreen({ navigation }: RootStackScreenProps<'MyFoods'>) {
  const p = useTheme();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [foods, setFoods] = useState<FoodItem[]>([]);

  const load = useCallback(async () => {
    setFoods(await getCustomFoods());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const confirmDelete = (food: FoodItem) => {
    Alert.alert('Delete food', `Delete "${food.name}"? Past diary entries are kept.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCustomFood(food.id);
          await refreshCustomFoods();
          await load();
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: FoodItem }) => (
    <View style={styles.row}>
      <View style={styles.rowBody}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.meta}>
          {fmtInt(item.per100g.calories)} kcal / 100 g · serving {fmtInt(item.servingGrams)} g
        </Text>
      </View>
      <Tap
        onPress={() => confirmDelete(item)}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${item.name}`}
        style={styles.delBtn}
        scaleTo={0.9}
      >
        <Icon name="trash" size={19} color={p.red} />
      </Tap>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={foods}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon="fork-knife"
            title="No custom foods yet"
            hint="Create a food once and it shows up in search and quick add."
          />
        }
      />
      <View style={styles.footer}>
        <Button label="Create a food" onPress={() => navigation.navigate('AddCustomFood')} />
      </View>
    </View>
  );
}


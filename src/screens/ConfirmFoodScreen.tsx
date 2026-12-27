import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from '../components/Icon';
import * as Haptics from 'expo-haptics';

import { Button } from '../components/Button';
import { Card, SectionTitle } from '../components/Card';
import { MicrosGrid } from '../components/MicrosGrid';
import { spacing, font, radius, macroColors } from '../theme';
import type { Palette } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { getFood } from '../data/catalog';
import { addCustomFood } from '../db/customFoods';
import {
  estimateToFood,
  componentScale,
  perHundredGrams,
  totalNutrition,
  AI_FOOD_CATEGORY,
} from '../ai/estimate';
import { PROVIDER_LABELS, type AiComponent } from '../ai/types';
import { isFavorite, toggleFavorite } from '../db/favorites';
import { nutritionForGrams } from '../utils/nutrition';
import { fmt, fmtInt } from '../utils/format';
import { logEntry, removeEntry } from '../state/useDiary';
import { showToast } from '../state/useToast';
import { useSettings } from '../state/useSettings';
import { dayKey } from '../utils/date';
import type { RootStackScreenProps } from '../navigation/types';

const STEP_OPTIONS = [0.5, 1, 1.5, 2];

// Stable identity so the component memos below don't re-run every render.
const NO_COMPONENTS: AiComponent[] = [];

/** Two decimals, unpadded: "0.75 cup" rather than fmt's rounded "0.8 cup". */
function fmtAmount(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function ConfirmFoodScreen({ route, navigation }: RootStackScreenProps<'ConfirmFood'>) {
  const p = useTheme();
  const accent = useSettings((s) => s.accent);
  const styles = useMemo(() => makeStyles(p, accent), [p, accent]);
  const params = route.params;
  const { photoUri, source } = params;
  const estimate = 'aiEstimate' in params ? params.aiEstimate : undefined;
  const catalogId = 'foodId' in params ? params.foodId : null;

  const catalogFood = catalogId ? getFood(catalogId) : undefined;
  const aiFood = useMemo(() => (estimate ? estimateToFood(estimate) : undefined), [estimate]);
  const food = aiFood ?? catalogFood;

  const suggestedGrams = 'suggestedGrams' in params ? params.suggestedGrams : undefined;
  const [grams, setGrams] = useState(suggestedGrams ?? food?.servingGrams ?? 100);
  const [name, setName] = useState(food?.name ?? '');

  // When the model broke the plate down, each food is re-portioned on its own
  // and the totals are their sum. The single whole-plate stepper cannot
  // express "more rice, same chicken", so it steps aside.
  const components = estimate?.components ?? NO_COMPONENTS;
  const scales = useMemo(() => components.map(componentScale), [components]);
  const [componentGrams, setComponentGrams] = useState(() => components.map((c) => c.grams));
  const itemized = components.length > 0;

  const [favorite, setFavorite] = useState(false);
  const [savedAsCustom, setSavedAsCustom] = useState(false);

  useEffect(() => {
    if (!catalogId) return;
    let active = true;
    void isFavorite(catalogId).then((v) => active && setFavorite(v));
    return () => {
      active = false;
    };
  }, [catalogId]);

  const onToggleFavorite = async () => {
    if (!catalogId) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFavorite(await toggleFavorite(catalogId));
  };

  const nutrition = useMemo(() => {
    if (itemized) return totalNutrition(components, componentGrams);
    return food ? nutritionForGrams(food, grams) : null;
  }, [itemized, components, componentGrams, food, grams]);

  if (!food || !nutrition) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>This food is no longer available.</Text>
        <Button label="Go back" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const servings = grams / food.servingGrams;
  const totalGrams = itemized ? componentGrams.reduce((sum, g) => sum + g, 0) : grams;

  const setServings = (mult: number) => setGrams(Math.round(food.servingGrams * mult));
  const nudge = (delta: number) => setGrams((g) => Math.max(5, Math.round(g + delta)));

  // Floors at one step so a food can never reach zero or go negative. Grams stay
  // unrounded to keep the displayed amount on exact unit boundaries.
  const nudgeComponent = (index: number, direction: number) =>
    setComponentGrams((prev) =>
      prev.map((g, i) => {
        if (i !== index) return g;
        const step = scales[i]?.stepGrams ?? 10;
        return Math.max(step, g + direction * step);
      }),
    );

  const resolvedName = () => name.trim() || food?.name || 'Meal';

  const save = () => {
    if (!nutrition) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    void logEntry({
      day: dayKey(),
      foodId: catalogId,
      name: estimate ? resolvedName() : (food?.name ?? ''),
      grams: totalGrams,
      photoUri: photoUri ?? null,
      source,
      nutrition,
    }).then((entry) =>
      showToast({
        title: 'Logged',
        detail: `${entry.name} · ${fmtInt(entry.calories)} kcal`,
        action: { label: 'Undo', onPress: () => void removeEntry(entry.id) },
      }),
    );
    navigation.navigate('Tabs');
  };

  const saveAsCustom = async () => {
    if (!food) return;
    await addCustomFood({
      name: resolvedName(),
      category: AI_FOOD_CATEGORY,
      servingGrams: totalGrams,
      servingLabel: `${fmtInt(totalGrams)} g`,
      // Re-portioning a component changes the mix, so the per-100g profile has
      // to come from what is on screen, not from the model's original estimate.
      per100g: itemized ? perHundredGrams(nutrition, totalGrams) : food.per100g,
    });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSavedAsCustom(true);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {photoUri && (
        <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" transition={150} />
      )}

      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          {estimate ? (
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.nameInput}
              placeholder="Name this meal"
              placeholderTextColor={p.textFaint}
              accessibilityLabel="Food name"
              returnKeyType="done"
            />
          ) : (
            <Text style={styles.name}>{food.name}</Text>
          )}
          <Text style={styles.category}>
            {estimate
              ? `AI estimate · ${PROVIDER_LABELS[estimate.provider]} · ${Math.round(estimate.confidence * 100)}% confidence`
              : food.category}
          </Text>
        </View>
        {!estimate && (
          <Pressable
            onPress={() => void onToggleFavorite()}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
            style={({ pressed }) => [styles.starBtn, pressed && { opacity: 0.6 }]}
          >
            <Icon
              name={favorite ? 'star' : 'star'}
              size={24}
              color={favorite ? p.amber : p.textMuted}
            />
          </Pressable>
        )}
      </View>

      {itemized ? (
        <Card style={styles.portionCard}>
          <SectionTitle>What&apos;s on the plate</SectionTitle>
          {components.map((component, i) => {
            const scale = scales[i];
            const current = componentGrams[i] ?? component.grams;
            const factor = component.grams > 0 ? current / component.grams : 0;
            return (
              <View key={`${component.name}-${i}`} style={styles.componentRow}>
                <View style={styles.componentText}>
                  <Text style={styles.componentName} numberOfLines={2}>{component.name}</Text>
                  <Text style={styles.componentMeta}>
                    {scale ? `${fmtAmount(current / scale.gramsPerUnit)} ${scale.unit}` : `${fmtInt(current)} g`}
                    {scale && scale.unit !== 'g' ? ` · ${fmtInt(current)} g` : ''}
                    {' · '}
                    {fmtInt(component.nutrition.calories * factor)} kcal
                  </Text>
                </View>
                <Pressable
                  onPress={() => nudgeComponent(i, -1)}
                  style={styles.componentStepBtn}
                  accessibilityLabel={`Less ${component.name}`}
                >
                  <Icon name="minus" size={20} color={p.text} />
                </Pressable>
                <Pressable
                  onPress={() => nudgeComponent(i, 1)}
                  style={styles.componentStepBtn}
                  accessibilityLabel={`More ${component.name}`}
                >
                  <Icon name="plus" size={20} color={p.text} />
                </Pressable>
              </View>
            );
          })}
          <Text style={styles.componentTotal}>Total {fmtInt(totalGrams)} g</Text>
        </Card>
      ) : (
        <Card style={styles.portionCard}>
          <SectionTitle>Portion</SectionTitle>
          <View style={styles.gramRow}>
            <Pressable onPress={() => nudge(-10)} style={styles.stepBtn} accessibilityLabel="Decrease grams">
              <Icon name="minus" size={22} color={p.text} />
            </Pressable>
            <View style={styles.gramDisplay}>
              <Text style={styles.gramValue}>{fmtInt(grams)} g</Text>
              <Text style={styles.gramServings}>{fmt(servings)}× {food.servingLabel}</Text>
            </View>
            <Pressable onPress={() => nudge(10)} style={styles.stepBtn} accessibilityLabel="Increase grams">
              <Icon name="plus" size={22} color={p.text} />
            </Pressable>
          </View>
          <View style={styles.quickRow}>
            {STEP_OPTIONS.map((mult) => {
              const active = Math.abs(servings - mult) < 0.01;
              return (
                <Pressable
                  key={mult}
                  onPress={() => setServings(mult)}
                  style={[styles.quickChip, active && styles.quickChipActive]}
                >
                  <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>{mult}×</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      <Card>
        <View style={styles.calRow}>
          <Text style={styles.calValue}>{fmtInt(nutrition.calories)}</Text>
          <Text style={styles.calUnit}>kcal</Text>
        </View>
        <View style={styles.macroRow}>
          <Macro label="Protein" value={nutrition.protein} color={macroColors.protein} styles={styles} />
          <Macro label="Carbs" value={nutrition.carbs} color={macroColors.carbs} styles={styles} />
          <Macro label="Fat" value={nutrition.fat} color={macroColors.fat} styles={styles} />
        </View>
        <View style={styles.subRow}>
          <Sub label="Fiber" value={`${fmt(nutrition.fiber)} g`} styles={styles} />
          <Sub label="Sugar" value={`${fmt(nutrition.sugar)} g`} styles={styles} />
          <Sub label="Water" value={`${fmtInt(nutrition.water)} mL`} styles={styles} />
        </View>
      </Card>

      <SectionTitle>Micronutrients</SectionTitle>
      <MicrosGrid nutrition={nutrition} />
      {estimate && (
        <Text style={styles.aiCaveat}>
          Micronutrients are model estimates, not measured values. Macros are usually more accurate.
        </Text>
      )}

      <Button label="Add to diary" onPress={save} style={styles.saveBtn} />
      {estimate && (
        <Button
          label={savedAsCustom ? 'Saved to My Foods' : 'Save as custom food'}
          variant="secondary"
          disabled={savedAsCustom}
          onPress={() => void saveAsCustom()}
        />
      )}
    </ScrollView>
  );
}

type ConfirmStyles = ReturnType<typeof makeStyles>;

function Macro({ label, value, color, styles }: { label: string; value: number; color: string; styles: ConfirmStyles }) {
  return (
    <View style={styles.macro}>
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroValue}>{fmt(value)} g</Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

function Sub({ label, value, styles }: { label: string; value: string; styles: ConfirmStyles }) {
  return (
    <View style={styles.sub}>
      <Text style={styles.subValue}>{value}</Text>
      <Text style={styles.subLabel}>{label}</Text>
    </View>
  );
}

function makeStyles(p: Palette, accent: string) {
  return StyleSheet.create({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    photo: { width: '100%', height: 200, borderRadius: radius.lg, backgroundColor: p.surfaceAlt },
    name: { color: p.text, fontSize: font.size.xxl, fontFamily: font.family.uiBold },
    category: { color: p.textMuted, fontSize: font.size.md, marginTop: 2 },
    nameInput: {
      color: p.text,
      fontSize: font.size.xxl,
      fontFamily: font.family.uiBold,
      padding: 0,
    },
    aiCaveat: {
      color: p.textFaint,
      fontSize: font.size.xs,
      lineHeight: 16,
      marginTop: spacing.xs,
    },
    titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
    titleText: { flex: 1 },
    starBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: p.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    portionCard: { gap: spacing.sm },
    componentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    componentText: { flex: 1 },
    componentName: { color: p.text, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    componentMeta: { color: p.textMuted, fontSize: font.size.sm, fontFamily: font.family.mono, marginTop: 2 },
    componentStepBtn: {
      width: 40, height: 40, borderRadius: radius.md, backgroundColor: p.surfaceAlt,
      alignItems: 'center', justifyContent: 'center',
    },
    componentTotal: {
      color: p.textFaint,
      fontSize: font.size.sm,
      fontFamily: font.family.mono,
      textAlign: 'right',
      marginTop: spacing.xs,
    },
    gramRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    stepBtn: {
      width: 48, height: 48, borderRadius: radius.md, backgroundColor: p.surfaceAlt,
      alignItems: 'center', justifyContent: 'center',
    },
    gramDisplay: { alignItems: 'center' },
    gramValue: { color: p.text, fontSize: font.size.xl, fontFamily: font.family.monoBold },
    gramServings: { color: p.textMuted, fontSize: font.size.sm, marginTop: 2 },
    quickRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    quickChip: {
      flex: 1, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: p.surfaceAlt,
      alignItems: 'center',
    },
    quickChipActive: { backgroundColor: accent },
    quickChipText: { color: p.textMuted, fontSize: font.size.md, fontFamily: font.family.uiSemibold },
    quickChipTextActive: { color: p.onAccent },
    calRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    calValue: { color: p.text, fontSize: font.size.display, fontFamily: font.family.monoBold },
    calUnit: { color: p.textMuted, fontSize: font.size.lg },
    macroRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.md },
    macro: { alignItems: 'center', gap: 4 },
    macroDot: { width: 10, height: 10, borderRadius: 5 },
    macroValue: { color: p.text, fontSize: font.size.lg, fontFamily: font.family.monoSemibold },
    macroLabel: { color: p.textMuted, fontSize: font.size.sm },
    subRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border, paddingTop: spacing.md },
    sub: { alignItems: 'center', gap: 2 },
    subValue: { color: p.text, fontSize: font.size.md, fontFamily: font.family.mono },
    subLabel: { color: p.textFaint, fontSize: font.size.xs },
    saveBtn: { marginTop: spacing.lg },
    missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
    missingText: { color: p.textMuted, fontSize: font.size.lg },
  });
}

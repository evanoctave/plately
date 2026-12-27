// =============================================================================
// RootNavigator — App navigation graph
// =============================================================================
// Defines the full route tree: which screens exist, how they animate in, and
// what's visible before vs. after onboarding.
//
// Structure:
//   NavigationContainer
//     └── Stack.Navigator
//           ├── Onboarding flow (only mounted while `onboardingComplete = false`)
//           │     • Onboarding (landing) → OnboardingFlow (Q&A) → GoalResults → Auth
//           ├── Tabs (always mounted) — bottom tab bar with Home / Insights / History / Settings
//           ├── Camera / BarcodeScan — fullscreen modals pushed from Home
//           └── Detail screens (ConfirmFood, DayDetail, Achievements, etc.)
//
// Custom UI:
//   `AnimatedTabBar` is a hand-rolled bottom tab bar. The active tab gets a
//   filled glyph and a sliding accent pill; inactive tabs use the outline
//   glyph. Stack headers use the app typeface so native chrome matches.
//
// To add a screen: register it in `RootStackParamList` (../navigation/types.ts)
// then add a `<Stack.Screen>` here with the matching name.

import { useEffect, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Icon, type IconName } from '../components/Icon';
import * as Haptics from 'expo-haptics';
import { DarkTheme, DefaultTheme, NavigationContainer, type InitialState } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { font, spacing, radius, alpha } from '../theme';
import { useTheme } from '../theme/ThemeContext';
import { useMotion } from '../theme/motion';
import { useSettings } from '../state/useSettings';
import type { RootStackParamList, TabParamList } from './types';

import { WeightScreen } from '../screens/WeightScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { CameraScreen } from '../screens/CameraScreen';
import { AnalyzeScreen } from '../screens/AnalyzeScreen';
import { AiProviderScreen } from '../screens/AiProviderScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { ConfirmFoodScreen } from '../screens/ConfirmFoodScreen';
import { DayDetailScreen } from '../screens/DayDetailScreen';
import { AddCustomFoodScreen } from '../screens/AddCustomFoodScreen';
import { MyFoodsScreen } from '../screens/MyFoodsScreen';
import { BarcodeScanScreen } from '../screens/BarcodeScanScreen';
import { GoalCalculatorScreen } from '../screens/GoalCalculatorScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { OnboardingFlowScreen } from '../screens/OnboardingFlowScreen';
import { AuthScreen } from '../screens/AuthScreen';
import { GoalResultsScreen } from '../screens/GoalResultsScreen';
import { PrivacyPolicyScreen } from '../screens/PrivacyPolicyScreen';
import { TermsScreen } from '../screens/TermsScreen';
import { AchievementsScreen } from '../screens/AchievementsScreen';
import { RecipeBuilderScreen } from '../screens/RecipeBuilderScreen';
import { AppearanceScreen } from '../screens/AppearanceScreen';
import { PlatelyPlusScreen } from '../screens/PlatelyPlusScreen';
import { FastingScreen } from '../screens/FastingScreen';
import { GoalPhasesScreen } from '../screens/GoalPhasesScreen';
import { CoachScreen } from '../screens/CoachScreen';
import { MealPlannerScreen } from '../screens/MealPlannerScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

// Filled glyph for the focused tab, regular for the rest (the iOS convention).
const TAB_ICONS: Record<string, IconName> = {
  Home: 'today',
  Insights: 'chart-bar',
  History: 'calendar-dots',
  Settings: 'gear',
};

const TAB_LABELS: Record<string, string> = {
  Home: 'Today',
  Insights: 'Insights',
  History: 'History',
  Settings: 'Settings',
};

const PILL_W = 60;
const PILL_H = 32;

function AnimatedTabBar({ state, navigation }: BottomTabBarProps) {
  const p = useTheme();
  const m = useMotion();
  const accent = useSettings((s) => s.accent);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const tabW = screenWidth / state.routes.length;

  const pillX = useSharedValue(state.index * tabW + tabW / 2 - PILL_W / 2);

  useEffect(() => {
    pillX.value = withSpring(state.index * tabW + tabW / 2 - PILL_W / 2, m.spring('snappy'));
  }, [state.index, tabW, m, pillX]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  return (
    <View
      style={[
        tabStyles.bar,
        { backgroundColor: p.surface, borderTopColor: p.border, paddingBottom: Math.max(insets.bottom, spacing.md) },
      ]}
    >
      <Animated.View style={[tabStyles.pill, pillStyle, { backgroundColor: alpha(accent, 0.14) }]} />

      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const iconName = TAB_ICONS[route.name] ?? 'circle';
        const label = TAB_LABELS[route.name] ?? route.name;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            void Haptics.selectionAsync().catch(() => undefined);
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isFocused }}
            style={tabStyles.tab}
          >
            <View style={tabStyles.iconSlot}>
              <Icon name={iconName} size={24} weight={isFocused ? 'fill' : 'regular'} color={isFocused ? accent : p.textFaint} />
            </View>
            <Text style={[tabStyles.label, { color: isFocused ? accent : p.textFaint }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const tabStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    position: 'relative',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconSlot: { height: PILL_H, alignItems: 'center', justifyContent: 'center' },
  label: {
    fontSize: font.size.xs,
    fontFamily: font.family.uiMedium,
    letterSpacing: 0.1,
  },
  pill: {
    position: 'absolute',
    top: spacing.sm,
    width: PILL_W,
    height: PILL_H,
    borderRadius: radius.pill,
  },
});

function Tabs() {
  return (
    <Tab.Navigator tabBar={(props) => <AnimatedTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Today' }} />
      <Tab.Screen name="Insights" component={InsightsScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator({ initialState }: { initialState?: InitialState }) {
  const onboardingComplete = useSettings((s) => s.onboardingComplete);
  const darkMode = useSettings((s) => s.darkMode);
  const accent = useSettings((s) => s.accent);
  const p = useTheme();

  const navTheme = useMemo(() => {
    const base = darkMode ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: p.bg,
        card: p.surface,
        text: p.text,
        border: p.border,
        primary: accent,
        notification: accent,
      },
    };
  }, [darkMode, p, accent]);

  return (
    <NavigationContainer theme={navTheme} initialState={initialState}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: p.bg },
          headerTintColor: p.text,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: font.family.uiSemibold, fontSize: font.size.lg, color: p.text },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: p.bg },
          animation: 'slide_from_right',
        }}
      >
        {!onboardingComplete && (
          <>
            <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="OnboardingFlow" component={OnboardingFlowScreen} options={{ headerShown: false }} />
            <Stack.Screen name="GoalResults" component={GoalResultsScreen} options={{ headerShown: false, animation: 'fade' }} />
            <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false }} />
          </>
        )}
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false, animation: 'fade' }} />
        {onboardingComplete && (
          <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false, presentation: 'modal' }} />
        )}
        <Stack.Screen
          name="Camera"
          component={CameraScreen}
          options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade_from_bottom' }}
        />
        <Stack.Screen name="Analyze" component={AnalyzeScreen} options={{ title: 'Analyze' }} />
        <Stack.Screen name="AiProvider" component={AiProviderScreen} options={{ title: 'AI analysis' }} />
        <Stack.Screen name="Search" component={SearchScreen} options={{ title: 'Add food' }} />
        <Stack.Screen name="ConfirmFood" component={ConfirmFoodScreen} options={{ title: 'Portion' }} />
        <Stack.Screen name="DayDetail" component={DayDetailScreen} options={{ title: '' }} />
        <Stack.Screen name="AddCustomFood" component={AddCustomFoodScreen} options={{ title: 'New food' }} />
        <Stack.Screen name="MyFoods" component={MyFoodsScreen} options={{ title: 'My foods' }} />
        <Stack.Screen
          name="BarcodeScan"
          component={BarcodeScanScreen}
          options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade_from_bottom' }}
        />
        <Stack.Screen name="GoalCalculator" component={GoalCalculatorScreen} options={{ title: 'Goal calculator' }} />
        <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ title: 'Privacy Policy' }} />
        <Stack.Screen name="Terms" component={TermsScreen} options={{ title: 'Terms of Service' }} />
        <Stack.Screen name="Achievements" component={AchievementsScreen} options={{ title: 'Achievements' }} />
        <Stack.Screen name="RecipeBuilder" component={RecipeBuilderScreen} options={{ title: 'New recipe' }} />
        <Stack.Screen name="Appearance" component={AppearanceScreen} options={{ title: 'Appearance' }} />
        <Stack.Screen name="PlatelyPlus" component={PlatelyPlusScreen} options={{ title: 'EvoEat+' }} />
        <Stack.Screen name="Weight" component={WeightScreen} options={{ title: 'Weight' }} />
        <Stack.Screen name="Fasting" component={FastingScreen} options={{ title: 'Fasting' }} />
        <Stack.Screen name="GoalPhases" component={GoalPhasesScreen} options={{ title: 'Goal phases' }} />
        <Stack.Screen name="Coach" component={CoachScreen} options={{ title: 'Smart Coach' }} />
        <Stack.Screen name="MealPlanner" component={MealPlannerScreen} options={{ title: 'Meal planner' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

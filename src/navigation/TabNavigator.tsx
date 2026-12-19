import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamilies } from '@/constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { FixturesScreen } from '../screens/FixturesScreen';
import HomeScreen from '../screens/HomeScreen';
import LeaguesScreen from '../screens/LeaguesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import StatsScreen from '../screens/StatsScreen';
import type { IoniconsName, TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const TAB_ICONS: Record<keyof TabParamList, { active: IoniconsName; inactive: IoniconsName }> = {
  Home: { active: 'home', inactive: 'home-outline' },
  Fixtures: { active: 'calendar', inactive: 'calendar-outline' },
  Leagues: { active: 'trophy', inactive: 'trophy-outline' },
  Stats: { active: 'stats-chart', inactive: 'stats-chart-outline' },
  Settings: { active: 'settings', inactive: 'settings-outline' },
};

const TabBarIcon: React.FC<{
  routeName: keyof TabParamList;
  focused: boolean;
  color: string;
}> = ({ routeName, focused, color }) => {
  const { colors, radii } = useTheme();
  const icons = TAB_ICONS[routeName];
  const iconName = focused ? icons.active : icons.inactive;

  return (
    <View
      style={[
        styles.iconPill,
        { borderRadius: radii.pill },
        focused && { backgroundColor: colors.primarySoft },
      ]}
    >
      <Ionicons name={iconName} size={22} color={color} />
    </View>
  );
};

const HeaderRightActions: React.FC = () => {
  const { colors, radii, isDark, toggleTheme } = useTheme();
  const { language, toggleLanguage, t } = useLanguage();

  const handleToggleLanguage = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    toggleLanguage();
  };

  const handleToggleTheme = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    toggleTheme();
  };

  return (
    <View style={styles.headerActions}>
      <Pressable
        onPress={handleToggleLanguage}
        accessibilityRole="button"
        accessibilityLabel="Toggle language"
        hitSlop={6}
        style={({ pressed }) => [
          styles.langPillButton,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
            borderRadius: radii.pill,
            opacity: pressed ? 0.72 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Text style={[styles.langLabel, { color: colors.headerText }]}>
          {language === 'en' ? 'AR' : 'EN'}
        </Text>
      </Pressable>

      <Pressable
        onPress={handleToggleTheme}
        accessibilityRole="button"
        accessibilityLabel={isDark ? t('switch_to_light') : t('switch_to_dark')}
        hitSlop={6}
        style={({ pressed }) => [
          styles.headerIconButton,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
            borderRadius: radii.pill,
            opacity: pressed ? 0.72 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Ionicons
          name={isDark ? 'sunny-outline' : 'moon-outline'}
          size={18}
          color={colors.headerText}
        />
      </Pressable>
    </View>
  );
};

export const TabNavigator = () => {
  const { colors, shadows } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();

  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenListeners={{
        tabPress: () => {
          if (Platform.OS !== 'web') {
            Haptics.selectionAsync().catch(() => {});
          }
        },
      }}
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color }) => (
          <TabBarIcon routeName={route.name} focused={focused} color={color} />
        ),
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarHideOnKeyboard: true,
        tabBarIconStyle: {
          width: 38,
          height: 24,
          marginBottom: 0,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
          paddingHorizontal: 0,
          alignItems: 'center',
          justifyContent: 'center',
        },
        tabBarLabelStyle: {
          fontFamily: FontFamilies.bodySemiBold,
          fontSize: 10,
          lineHeight: 14,
          letterSpacing: 0,
          marginTop: 1,
        },
        tabBarStyle: {
          backgroundColor: colors.tabBarBackground,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.tabBarBorder,
          minHeight: 68 + bottomPadding,
          height: 68 + bottomPadding,
          paddingTop: 4,
          paddingBottom: bottomPadding,
          ...shadows.sm,
          elevation: 0,
        },
        headerStyle: {
          backgroundColor: colors.headerBackground,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
          elevation: 0,
          shadowOpacity: 0,
        },
        headerTintColor: colors.headerText,
        headerTitleAlign: 'left',
        headerTitleStyle: {
          fontFamily: FontFamilies.headingBold,
          fontSize: 20,
          letterSpacing: -0.3,
          color: colors.headerText,
        },
        headerRight: () => <HeaderRightActions />,
        sceneStyle: {
          backgroundColor: colors.background,
        },
        animation: 'fade',
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarLabel: t('home'), headerTitle: t('home') }}
      />
      <Tab.Screen
        name="Fixtures"
        component={FixturesScreen}
        options={{ tabBarLabel: t('fixtures'), headerTitle: t('fixtures') }}
      />
      <Tab.Screen
        name="Leagues"
        component={LeaguesScreen}
        options={{ tabBarLabel: t('leagues'), headerTitle: t('leagues') }}
      />
      <Tab.Screen
        name="Stats"
        component={StatsScreen}
        options={{ tabBarLabel: t('stats'), headerTitle: t('stats_hub_title') }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ tabBarLabel: t('settings'), headerTitle: t('settings') }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  iconPill: {
    minWidth: 36,
    height: 24,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginEnd: 16,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langPillButton: {
    height: 36,
    paddingHorizontal: 11,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langLabel: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 12,
    letterSpacing: 0.4,
  },
});

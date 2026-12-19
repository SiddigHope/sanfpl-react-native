import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';

export default function TabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          backgroundColor: colors.tabBarBackground,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.tabBarBorder,
        },
        headerStyle: {
          backgroundColor: colors.headerBackground,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
        },
        headerTintColor: colors.headerText,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: IoniconsName;

          switch (route.name) {
            case 'index':
              iconName = focused ? 'home' : 'home-outline';
              break;
            case 'transfers':
              iconName = focused ? 'swap-horizontal' : 'swap-horizontal-outline';
              break;
            case 'price-changes':
              iconName = focused ? 'trending-up' : 'trending-up-outline';
              break;
            case 'fixtures':
              iconName = focused ? 'football' : 'football-outline';
              break;
            case 'predictions':
              iconName = focused ? 'stats-chart' : 'stats-chart-outline';
              break;
            default:
              iconName = focused ? 'list' : 'list-outline';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
        }}
      />
      <Tabs.Screen
        name="transfers"
        options={{
          title: t('transfers'),
        }}
      />
      <Tabs.Screen
        name="price-changes"
        options={{
          title: t('price_changes'),
        }}
      />
      <Tabs.Screen
        name="fixtures"
        options={{
          title: t('fixtures'),
        }}
      />
      <Tabs.Screen
        name="predictions"
        options={{
          title: t('predictions'),
        }}
      />
    </Tabs>
  );
}

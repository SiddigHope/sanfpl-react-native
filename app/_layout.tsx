import {
  NotoKufiArabic_600SemiBold,
  NotoKufiArabic_700Bold,
} from '@expo-google-fonts/noto-kufi-arabic';
import {
  NotoSansArabic_400Regular,
  NotoSansArabic_500Medium,
  NotoSansArabic_600SemiBold,
} from '@expo-google-fonts/noto-sans-arabic';
import { ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { InAppNotificationToast } from '@/src/components/InAppNotificationToast';
import { LanguageProvider, useLanguage } from '@/src/context/LanguageContext';
import { ThemeProvider, useTheme } from '@/src/context/ThemeContext';
import { navigateGlobal } from '@/src/navigation/navigationRef';
import { StackNavigator } from '@/src/navigation/StackNavigator';
import {
  attachNotificationListeners,
  getCurrentPermissionStatus,
  syncScheduledNotifications,
} from '@/src/services/notificationService';
import { useFPLStore } from '@/src/stores/fplStore';
import { useNotificationStore } from '@/src/stores/notificationStore';

function RootLayoutContent() {
  const { isDark, colors, navigationTheme } = useTheme();
  const { language } = useLanguage();
  const {
    teamId,
    currentGameweek,
    events,
    fixtures,
    players,
    userTeam,
    managerHistory,
    freeTransfers,
    hydrateUserData,
    fetchGlobalData,
    fetchUserTeam,
    fetchManagerEntry,
  } = useFPLStore();
  const { prefs, hydrated: prefsHydrated, hydratePreferences } =
    useNotificationStore();

  useEffect(() => {
    hydrateUserData();
    hydratePreferences();
    getCurrentPermissionStatus();
    fetchGlobalData();
  }, [hydrateUserData, hydratePreferences, fetchGlobalData]);

  // Silent background team & profile sync once hydrated + global GW ready
  useEffect(() => {
    if (!teamId || !currentGameweek) return;
    fetchUserTeam(currentGameweek, { silent: true });
    fetchManagerEntry();
  }, [teamId, currentGameweek, fetchUserTeam, fetchManagerEntry]);

  // Attach foreground & deep-link notification listeners
  useEffect(() => {
    return attachNotificationListeners(navigateGlobal);
  }, []);

  // Reschedule local notifications whenever teamId, prefs, language, or GW data updates
  useEffect(() => {
    if (!prefsHydrated || events.length === 0) return;
    syncScheduledNotifications({
      prefs,
      language,
      teamId,
      events,
      fixtures,
      players,
      userTeam,
      managerHistory,
      freeTransfers,
    });
  }, [
    prefsHydrated,
    prefs,
    language,
    teamId,
    events,
    fixtures,
    players,
    userTeam,
    managerHistory,
    freeTransfers,
  ]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar
        style={isDark ? 'light' : 'dark'}
        backgroundColor={colors.headerBackground}
      />
      <StackNavigator />
      <InAppNotificationToast />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  useFonts({
    NotoKufiArabic_600SemiBold,
    NotoKufiArabic_700Bold,
    NotoSansArabic_400Regular,
    NotoSansArabic_500Medium,
    NotoSansArabic_600SemiBold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <LanguageProvider>
          <RootLayoutContent />
        </LanguageProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

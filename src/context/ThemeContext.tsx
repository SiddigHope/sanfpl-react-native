import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import * as SystemUI from 'expo-system-ui';
import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { Platform, useColorScheme as useRNColorScheme } from 'react-native';
import {
  createTheme,
  type AppTheme,
  type IconSizes,
  type Radii,
  type ResolvedTheme,
  type Spacing,
  type ThemeMode,
  type ThemePalette,
  type ThemeShadows,
  type Typography,
} from '@/constants/theme';
import { useThemeStore } from '@/src/stores/themeStore';

export interface ThemeContextValue {
  theme: AppTheme;
  colors: ThemePalette;
  spacing: typeof Spacing;
  radii: typeof Radii;
  typography: typeof Typography;
  shadows: ThemeShadows;
  icons: typeof IconSizes;
  mode: ResolvedTheme;
  preference: ThemeMode;
  isDark: boolean;
  navigationTheme: NavigationTheme;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

function buildNavigationTheme(appTheme: AppTheme): NavigationTheme {
  const base = appTheme.isDark ? NavigationDarkTheme : NavigationDefaultTheme;
  return {
    ...base,
    dark: appTheme.isDark,
    colors: {
      ...base.colors,
      primary: appTheme.colors.primary,
      background: appTheme.colors.background,
      card: appTheme.colors.surface,
      text: appTheme.colors.text,
      border: appTheme.colors.border,
      notification: appTheme.colors.accent,
    },
  };
}

function buildContextValue(
  mode: ResolvedTheme,
  preference: ThemeMode,
  setThemeMode: (mode: ThemeMode) => void,
  toggleTheme: () => void
): ThemeContextValue {
  const appTheme = createTheme(mode, preference);
  return {
    theme: appTheme,
    colors: appTheme.colors,
    spacing: appTheme.spacing,
    radii: appTheme.radii,
    typography: appTheme.typography,
    shadows: appTheme.shadows,
    icons: appTheme.icons,
    mode,
    preference,
    isDark: appTheme.isDark,
    navigationTheme: buildNavigationTheme(appTheme),
    setThemeMode,
    toggleTheme,
  };
}

const fallbackContextValue: ThemeContextValue = buildContextValue(
  'light',
  'system',
  () => {},
  () => {}
);

const ThemeContext = createContext<ThemeContextValue>(fallbackContextValue);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useRNColorScheme();
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const toggleStoreTheme = useThemeStore((state) => state.toggleTheme);

  const resolvedMode: ResolvedTheme =
    preference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : preference;

  const setThemeMode = useCallback(
    (nextMode: ThemeMode) => {
      setPreference(nextMode);
    },
    [setPreference]
  );

  const toggleTheme = useCallback(() => {
    toggleStoreTheme(resolvedMode);
  }, [resolvedMode, toggleStoreTheme]);

  const value = useMemo(
    () => buildContextValue(resolvedMode, preference, setThemeMode, toggleTheme),
    [resolvedMode, preference, setThemeMode, toggleTheme]
  );

  useEffect(() => {
    if (Platform.OS !== 'web') {
      SystemUI.setBackgroundColorAsync(value.colors.background).catch(() => {});
      return;
    }

    if (typeof document !== 'undefined') {
      document.documentElement.style.backgroundColor = value.colors.background;
      document.documentElement.style.colorScheme = resolvedMode;
      if (document.body) {
        document.body.style.backgroundColor = value.colors.background;
      }
    }
  }, [resolvedMode, value.colors.background]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function useThemedStyles<T>(factory: (theme: AppTheme) => T): T {
  const { theme } = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}

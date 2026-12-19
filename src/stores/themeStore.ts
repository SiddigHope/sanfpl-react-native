import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ResolvedTheme, ThemeMode } from '@/constants/theme';

export interface ThemeState {
  preference: ThemeMode;
  theme: ResolvedTheme;
  setPreference: (preference: ThemeMode) => void;
  setTheme: (theme: ResolvedTheme) => void;
  toggleTheme: (currentResolved?: ResolvedTheme) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      preference: 'system',
      theme: 'light',
      setPreference: (preference) =>
        set((state) => ({
          preference,
          theme: preference === 'system' ? state.theme : preference,
        })),
      setTheme: (theme) => set({ theme, preference: theme }),
      toggleTheme: (currentResolved) =>
        set((state) => {
          const base = currentResolved ?? state.theme;
          const next: ResolvedTheme = base === 'dark' ? 'light' : 'dark';
          return { theme: next, preference: next };
        }),
    }),
    {
      name: 'theme-storage',
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<ThemeState> | undefined;
        if (!persisted) return currentState;

        const hydratedTheme: ResolvedTheme =
          persisted.theme === 'dark' || persisted.theme === 'light'
            ? persisted.theme
            : currentState.theme;

        const hydratedPreference: ThemeMode =
          persisted.preference === 'system' ||
          persisted.preference === 'light' ||
          persisted.preference === 'dark'
            ? persisted.preference
            : persisted.theme === 'dark' || persisted.theme === 'light'
              ? persisted.theme
              : currentState.preference;

        return {
          ...currentState,
          ...persisted,
          theme: hydratedTheme,
          preference: hydratedPreference,
        };
      },
    }
  )
);

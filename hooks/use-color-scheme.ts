import { useColorScheme as useRNColorScheme } from 'react-native';
import type { ResolvedTheme } from '@/constants/theme';
import { useThemeStore } from '@/src/stores/themeStore';

export function useColorScheme(): ResolvedTheme {
  const systemScheme = useRNColorScheme();
  const preference = useThemeStore((state) => state.preference);

  if (preference === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }

  return preference;
}

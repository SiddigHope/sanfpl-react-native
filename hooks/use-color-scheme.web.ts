import { useEffect, useState } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import type { ResolvedTheme } from '@/constants/theme';
import { useThemeStore } from '@/src/stores/themeStore';

/**
 * To support static rendering, this value needs to be re-calculated on the client side for web
 */
export function useColorScheme(): ResolvedTheme {
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const colorScheme = useRNColorScheme();
  const preference = useThemeStore((state) => state.preference);

  if (!hasHydrated) {
    return 'light';
  }

  if (preference === 'system') {
    return colorScheme === 'dark' ? 'dark' : 'light';
  }

  return preference;
}

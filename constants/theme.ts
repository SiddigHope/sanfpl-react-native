import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type FdrLevel = 1 | 2 | 3 | 4 | 5;
export type PositionCode = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface FdrColors {
  background: string;
  text: string;
  border: string;
}

export interface PositionColors {
  background: string;
  text: string;
}

export interface ThemePalette {
  // Surfaces
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  surfaceMuted: string;
  overlay: string;

  // Borders
  border: string;
  borderStrong: string;
  hairline: string;

  // Text
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;

  // Brand / Interactive
  primary: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  accentSoft: string;

  // Expo template compatibility keys
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;

  // Navigation chrome
  tabBarBackground: string;
  tabBarBorder: string;
  headerBackground: string;
  headerText: string;

  // Semantic status
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;

  // FPL-specific semantic colors
  live: string;
  liveSoft: string;
  captain: string;
  captainText: string;
  viceCaptain: string;
  viceCaptainText: string;
  priceRise: string;
  priceRiseSoft: string;
  priceFall: string;
  priceFallSoft: string;
  transferIn: string;
  transferOut: string;
  chip: string;
  chipSoft: string;
  pitchSurface: string;
  pitchStripe: string;
  pitchLine: string;
  benchSurface: string;
  skeletonBase: string;
  skeletonHighlight: string;

  // Structured FPL mappings
  fdr: Record<FdrLevel, FdrColors>;
  position: Record<PositionCode, PositionColors>;
}

export type ThemeColorKey = Exclude<keyof ThemePalette, 'fdr' | 'position'>;

export type ShadowStyle = Pick<
  ViewStyle,
  'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius' | 'elevation'
>;

export interface ThemeShadows {
  none: ShadowStyle;
  sm: ShadowStyle;
  md: ShadowStyle;
  lg: ShadowStyle;
}

const lightPalette: ThemePalette = {
  // Surfaces
  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#EEF2F6',
  surfaceMuted: '#E6ECF2',
  overlay: 'rgba(15, 23, 42, 0.48)',

  // Borders
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  hairline: '#E8EDF3',

  // Text
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',

  // Brand / Interactive
  primary: '#2563EB',
  primarySoft: 'rgba(37, 99, 235, 0.10)',
  primaryText: '#FFFFFF',
  accent: '#059669',
  accentSoft: 'rgba(5, 150, 105, 0.12)',

  // Expo template compatibility keys
  tint: '#2563EB',
  icon: '#475569',
  tabIconDefault: '#64748B',
  tabIconSelected: '#2563EB',

  // Navigation chrome
  tabBarBackground: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
  headerBackground: '#F5F7FA',
  headerText: '#0F172A',

  // Semantic status
  success: '#059669',
  successSoft: 'rgba(5, 150, 105, 0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.12)',
  info: '#0284C7',
  infoSoft: 'rgba(2, 132, 199, 0.12)',

  // FPL-specific semantic colors
  live: '#10B981',
  liveSoft: 'rgba(16, 185, 129, 0.14)',
  captain: '#F59E0B',
  captainText: '#0B0F19',
  viceCaptain: '#475569',
  viceCaptainText: '#FFFFFF',
  priceRise: '#059669',
  priceRiseSoft: 'rgba(5, 150, 105, 0.12)',
  priceFall: '#DC2626',
  priceFallSoft: 'rgba(220, 38, 38, 0.12)',
  transferIn: '#059669',
  transferOut: '#DC2626',
  chip: '#7C3AED',
  chipSoft: 'rgba(124, 58, 237, 0.12)',
  pitchSurface: '#156537',
  pitchStripe: '#197540',
  pitchLine: 'rgba(255, 255, 255, 0.30)',
  benchSurface: '#E9EEF5',
  skeletonBase: '#E2E8F0',
  skeletonHighlight: '#F1F5F9',

  fdr: {
    1: { background: '#DCFCE7', text: '#166534', border: '#BBF7D0' },
    2: { background: '#D1FAE5', text: '#065F46', border: '#A7F3D0' },
    3: { background: '#FEF3C7', text: '#92400E', border: '#FDE68A' },
    4: { background: '#FFE4E6', text: '#9F1239', border: '#FECDD3' },
    5: { background: '#FEE2E2', text: '#991B1B', border: '#FCA5A5' },
  },
  position: {
    GK: { background: '#FEF3C7', text: '#92400E' },
    DEF: { background: '#DBEAFE', text: '#1E40AF' },
    MID: { background: '#D1FAE5', text: '#065F46' },
    FWD: { background: '#FFE4E6', text: '#9F1239' },
  },
};

const darkPalette: ThemePalette = {
  // Surfaces
  background: '#0B0F19',
  surface: '#131A2A',
  surfaceElevated: '#1C2538',
  surfaceSubtle: '#162033',
  surfaceMuted: '#0F1624',
  overlay: 'rgba(4, 7, 15, 0.72)',

  // Borders
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  hairline: 'rgba(255, 255, 255, 0.06)',

  // Text
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textInverse: '#0B0F19',

  // Brand / Interactive
  primary: '#3B82F6',
  primarySoft: 'rgba(59, 130, 246, 0.16)',
  primaryText: '#FFFFFF',
  accent: '#10B981',
  accentSoft: 'rgba(16, 185, 129, 0.16)',

  // Expo template compatibility keys
  tint: '#3B82F6',
  icon: '#94A3B8',
  tabIconDefault: '#64748B',
  tabIconSelected: '#3B82F6',

  // Navigation chrome
  tabBarBackground: '#0F1624',
  tabBarBorder: 'rgba(255, 255, 255, 0.08)',
  headerBackground: '#0B0F19',
  headerText: '#F1F5F9',

  // Semantic status
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.16)',

  // FPL-specific semantic colors
  live: '#34D399',
  liveSoft: 'rgba(52, 211, 153, 0.18)',
  captain: '#F59E0B',
  captainText: '#0B0F19',
  viceCaptain: '#CBD5E1',
  viceCaptainText: '#0B0F19',
  priceRise: '#34D399',
  priceRiseSoft: 'rgba(52, 211, 153, 0.16)',
  priceFall: '#F87171',
  priceFallSoft: 'rgba(248, 113, 113, 0.16)',
  transferIn: '#34D399',
  transferOut: '#F87171',
  chip: '#A78BFA',
  chipSoft: 'rgba(167, 139, 250, 0.18)',
  pitchSurface: '#0E3B23',
  pitchStripe: '#13492B',
  pitchLine: 'rgba(255, 255, 255, 0.18)',
  benchSurface: '#131A2A',
  skeletonBase: '#1C2538',
  skeletonHighlight: '#27334D',

  fdr: {
    1: { background: 'rgba(16, 185, 129, 0.22)', text: '#6EE7B7', border: 'rgba(16, 185, 129, 0.35)' },
    2: { background: 'rgba(52, 211, 153, 0.16)', text: '#A7F3D0', border: 'rgba(52, 211, 153, 0.28)' },
    3: { background: 'rgba(245, 158, 11, 0.18)', text: '#FCD34D', border: 'rgba(245, 158, 11, 0.32)' },
    4: { background: 'rgba(244, 63, 94, 0.20)', text: '#FDA4AF', border: 'rgba(244, 63, 94, 0.34)' },
    5: { background: 'rgba(220, 38, 38, 0.26)', text: '#FCA5A5', border: 'rgba(239, 68, 68, 0.42)' },
  },
  position: {
    GK: { background: 'rgba(245, 158, 11, 0.18)', text: '#FCD34D' },
    DEF: { background: 'rgba(59, 130, 246, 0.20)', text: '#93C5FD' },
    MID: { background: 'rgba(16, 185, 129, 0.18)', text: '#6EE7B7' },
    FWD: { background: 'rgba(244, 63, 94, 0.20)', text: '#FDA4AF' },
  },
};

export const Colors: Record<ResolvedTheme, ThemePalette> = {
  light: lightPalette,
  dark: darkPalette,
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 9999,
} as const;

export const IconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
} as const;

export const FontFamilies = {
  headingSemiBold: 'NotoKufiArabic_600SemiBold',
  headingBold: 'NotoKufiArabic_700Bold',
  bodyRegular: 'NotoSansArabic_400Regular',
  bodyMedium: 'NotoSansArabic_500Medium',
  bodySemiBold: 'NotoSansArabic_600SemiBold',
} as const;

export const TabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const Typography = {
  display: {
    fontFamily: FontFamilies.headingBold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  h1: {
    fontFamily: FontFamilies.headingBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FontFamilies.headingBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  h3: {
    fontFamily: FontFamilies.headingSemiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: FontFamilies.headingSemiBold,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 15,
    lineHeight: 21,
  },
  bodyMedium: {
    fontFamily: FontFamilies.bodyMedium,
    fontSize: 15,
    lineHeight: 21,
  },
  bodySemibold: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 15,
    lineHeight: 21,
  },
  caption: {
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  captionMedium: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  micro: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.2,
  },
  statHero: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  statValue: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
} satisfies Record<string, TextStyle>;

export const Shadows: Record<ResolvedTheme, ThemeShadows> = {
  light: {
    none: {
      shadowColor: 'transparent',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
    },
    sm: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 1,
    },
    md: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.07,
      shadowRadius: 10,
      elevation: 3,
    },
    lg: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.1,
      shadowRadius: 20,
      elevation: 6,
    },
  },
  dark: {
    none: {
      shadowColor: 'transparent',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0,
      shadowRadius: 0,
      elevation: 0,
    },
    sm: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 3,
      elevation: 1,
    },
    md: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 3,
    },
    lg: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.38,
      shadowRadius: 20,
      elevation: 6,
    },
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "'NotoSansArabic_400Regular', 'Noto Sans Arabic', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export interface AppTheme {
  mode: ResolvedTheme;
  preference: ThemeMode;
  isDark: boolean;
  colors: ThemePalette;
  spacing: typeof Spacing;
  radii: typeof Radii;
  typography: typeof Typography;
  shadows: ThemeShadows;
  icons: typeof IconSizes;
  fonts: typeof Fonts;
}

export function getFdrColors(difficulty: number, palette: ThemePalette): FdrColors {
  const clamped = Math.min(5, Math.max(1, Math.round(difficulty || 3))) as FdrLevel;
  return palette.fdr[clamped];
}

export function getPositionColors(position: string, palette: ThemePalette): PositionColors {
  const normalized = position.trim().toUpperCase();
  if (normalized === 'GKP' || normalized === 'GK') return palette.position.GK;
  if (normalized === 'DEF') return palette.position.DEF;
  if (normalized === 'MID') return palette.position.MID;
  if (normalized === 'FWD') return palette.position.FWD;
  return { background: palette.surfaceSubtle, text: palette.textSecondary };
}

export function createTheme(
  mode: ResolvedTheme,
  preference: ThemeMode = mode
): AppTheme {
  return {
    mode,
    preference,
    isDark: mode === 'dark',
    colors: Colors[mode],
    spacing: Spacing,
    radii: Radii,
    typography: Typography,
    shadows: Shadows[mode],
    icons: IconSizes,
    fonts: Fonts,
  };
}

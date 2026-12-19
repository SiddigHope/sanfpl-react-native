import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

export const APP_CONFIG = {
  APP_NAME: 'San FPL',
  VERSION: '1.0.0',
  API_BASE_URL: 'https://fantasy.premierleague.com/api',
  CACHE_CONFIG: {
    EXPIRY_TIME: 5 * 60 * 1000, // 5 minutes
    STORAGE_PREFIX: '@sanfpl:cache:',
  },
  STORAGE_KEYS: {
    TEAM_ID: '@sanfpl:team_id',
    THEME: '@sanfpl:theme',
    LANGUAGE: '@sanfpl:language',
    CACHED_PRICES: '@sanfpl:cached_prices',
  },
  THEME: {
    LIGHT: {
      background: Colors.light.background,
      text: Colors.light.text,
      primary: Colors.light.primary,
      accent: Colors.light.accent,
      card: Colors.light.surface,
      border: Colors.light.border,
      success: Colors.light.success,
      warning: Colors.light.warning,
      error: Colors.light.danger,
    },
    DARK: {
      background: Colors.dark.background,
      text: Colors.dark.text,
      primary: Colors.dark.primary,
      accent: Colors.dark.accent,
      card: Colors.dark.surface,
      border: Colors.dark.border,
      success: Colors.dark.success,
      warning: Colors.dark.warning,
      error: Colors.dark.danger,
    },
  },
  POSITIONS: {
    1: 'GK',
    2: 'DEF',
    3: 'MID',
    4: 'FWD',
  },
  REFRESH_INTERVALS: {
    LIVE_POINTS: 60 * 1000, // 1 minute
    PRICE_CHANGES: 5 * 60 * 1000, // 5 minutes
    FIXTURES: 5 * 60 * 1000, // 5 minutes
    GENERAL_DATA: 5 * 60 * 1000, // 5 minutes
  },
  DEFAULT_SETTINGS: {
    THEME: 'system',
    LANGUAGE: 'en',
    AUTO_REFRESH: true,
  },
  UI: {
    CARD_BORDER_RADIUS: Radii.md,
    BUTTON_BORDER_RADIUS: Radii.sm,
    INPUT_BORDER_RADIUS: Radii.sm,
    SPACING: {
      xs: Spacing.xs,
      sm: Spacing.sm,
      md: Spacing.lg,
      lg: Spacing.xxl,
      xl: Spacing.xxxl,
    },
    TYPOGRAPHY: {
      h1: Typography.h1.fontSize,
      h2: Typography.h2.fontSize,
      h3: Typography.h3.fontSize,
      body: Typography.body.fontSize,
      small: Typography.caption.fontSize,
      tiny: Typography.micro.fontSize,
    },
  },
};

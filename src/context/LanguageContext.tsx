import * as Updates from 'expo-updates';
import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { Alert, I18nManager, Platform } from 'react-native';
import {
  translations,
  type Language,
  type TranslationKey,
} from '@/src/i18n/translations';
import { useLanguageStore } from '@/src/stores/languageStore';

export type TranslationParams = Record<string, string | number>;

export interface LanguageContextValue {
  language: Language;
  isRTL: boolean;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
}

function formatTranslation(
  language: Language,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dict = translations[language] ?? translations.en;
  let template: string = dict[key] ?? translations.en[key] ?? String(key);

  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      template = template.replace(
        new RegExp(`\\{\\{${paramKey}\\}\\}`, 'g'),
        String(paramValue)
      );
    }
  }

  return template;
}

function applyRTL(nextLang: Language, allowReload: boolean): void {
  const shouldBeRTL = nextLang === 'ar';

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = shouldBeRTL ? 'rtl' : 'ltr';
      document.documentElement.lang = nextLang;
    }
    return;
  }

  I18nManager.allowRTL(true);
  I18nManager.forceRTL(shouldBeRTL);

  if (allowReload && I18nManager.isRTL !== shouldBeRTL) {
    Updates.reloadAsync().catch(() => {
      Alert.alert(
        formatTranslation(nextLang, 'rtl_reload_title'),
        formatTranslation(nextLang, 'rtl_reload_body')
      );
    });
  }
}

const fallbackContextValue: LanguageContextValue = {
  language: 'en',
  isRTL: false,
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key, params) => formatTranslation('en', key, params),
};

const LanguageContext = createContext<LanguageContextValue>(fallbackContextValue);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const language = useLanguageStore((state) => state.language);
  const setStoreLanguage = useLanguageStore((state) => state.setLanguage);

  const isRTL = language === 'ar';

  const setLanguage = useCallback(
    (nextLanguage: Language) => {
      setStoreLanguage(nextLanguage);
      applyRTL(nextLanguage, true);
    },
    [setStoreLanguage]
  );

  const toggleLanguage = useCallback(() => {
    const nextLanguage: Language = language === 'en' ? 'ar' : 'en';
    setStoreLanguage(nextLanguage);
    applyRTL(nextLanguage, true);
  }, [language, setStoreLanguage]);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      formatTranslation(language, key, params),
    [language]
  );

  useEffect(() => {
    applyRTL(language, false);
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      isRTL,
      setLanguage,
      toggleLanguage,
      t,
    }),
    [language, isRTL, setLanguage, toggleLanguage, t]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

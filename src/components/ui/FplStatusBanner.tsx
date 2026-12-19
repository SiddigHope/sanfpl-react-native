import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { useFPLStore } from '@/src/stores/fplStore';
import { ScalePressable } from './ScalePressable';

export interface FplStatusBannerProps {
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const FplStatusBanner: React.FC<FplStatusBannerProps> = ({
  onRetry,
  style,
}) => {
  const { colors, radii, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const { errorCode, isUsingCache, isLoading, fetchGlobalData } = useFPLStore();

  if (!errorCode && !isUsingCache) return null;

  const isWarning =
    errorCode === 'maintenance' ||
    errorCode === 'rate_limit' ||
    isUsingCache;

  const bg = isWarning ? colors.warningSoft : colors.dangerSoft;
  const fg = isWarning ? colors.warning : colors.danger;
  const iconName =
    errorCode === 'maintenance'
      ? 'construct-outline'
      : errorCode === 'rate_limit'
        ? 'time-outline'
        : errorCode === 'network'
          ? 'cloud-offline-outline'
          : 'alert-circle-outline';

  const message =
    errorCode === 'maintenance'
      ? t('fpl_maintenance_msg')
      : errorCode === 'rate_limit'
        ? t('fpl_rate_limit_msg')
        : errorCode === 'network'
          ? t('fpl_offline_msg')
          : errorCode
            ? t('error_generic')
            : t('showing_cached_data');

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: bg,
          borderColor: fg,
          borderRadius: radii.md,
        },
        style,
      ]}
    >
      <View style={styles.left}>
        <Ionicons name={iconName} size={17} color={fg} />
        <Text
          style={[
            typography.caption,
            {
              color: colors.text,
              flex: 1,
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
          ]}
        >
          {message}
        </Text>
      </View>

      {errorCode ? (
        <ScalePressable
          onPress={onRetry ?? fetchGlobalData}
          disabled={isLoading}
          haptic="selection"
          scaleTo={0.95}
        >
          <View
            style={[
              styles.retryBtn,
              {
                backgroundColor: colors.surface,
                borderColor: fg,
                borderRadius: radii.pill,
                opacity: isLoading ? 0.6 : 1,
              },
            ]}
          >
            <Ionicons name="refresh" size={13} color={fg} />
            <Text style={[typography.micro, { color: fg }]}>
              {t('try_again')}
            </Text>
          </View>
        </ScalePressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginVertical: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

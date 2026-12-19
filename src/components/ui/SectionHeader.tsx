import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: IoniconsName;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  icon,
  rightAction,
  style,
}) => {
  const { colors, typography } = useTheme();
  const { isRTL } = useLanguage();

  return (
    <View style={[styles.container, style]}>
      <View style={styles.left}>
        <View style={styles.titleRow}>
          {icon ? (
            <Ionicons name={icon} size={18} color={colors.primary} style={styles.icon} />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              typography.h3,
              { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
          >
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[
              typography.caption,
              {
                color: colors.textSecondary,
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightAction ? <View style={styles.right}>{rightAction}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  icon: {
    marginTop: 1,
  },
  right: {
    flexShrink: 0,
  },
});

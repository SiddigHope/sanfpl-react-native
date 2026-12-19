import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { navigateGlobal } from '@/src/navigation/navigationRef';
import { useNotificationStore } from '@/src/stores/notificationStore';

export const InAppNotificationToast: React.FC = () => {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const { activeToast, dismissInAppToast } = useNotificationStore();

  const translateY = useRef(new Animated.Value(-140)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!activeToast) return;

    translateY.setValue(-120);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      dismissInAppToast();
    }, 6500);

    return () => clearTimeout(timer);
  }, [activeToast, dismissInAppToast, translateY, opacity]);

  if (!activeToast) return null;

  const handleOpen = () => {
    const target = activeToast.data;
    dismissInAppToast();
    if (target?.route) {
      navigateGlobal(target.route, target.params);
    }
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.overlayWrap,
        {
          top: Math.max(insets.top, 8) + 6,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={[
          styles.toastCard,
          shadows.lg,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.primary,
            borderRadius: radii.lg,
          },
        ]}
      >
        <Pressable
          onPress={handleOpen}
          accessibilityRole="button"
          accessibilityLabel={activeToast.title}
          style={({ pressed }) => [
            styles.toastMainAction,
            { opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <View
            style={[
              styles.iconBox,
              { backgroundColor: colors.primarySoft, borderRadius: radii.md },
            ]}
          >
            <Ionicons name="notifications" size={18} color={colors.primary} />
          </View>

          <View style={styles.textWrap}>
            <Text
              numberOfLines={1}
              style={[
                typography.captionMedium,
                {
                  color: colors.text,
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {activeToast.title}
            </Text>
            <Text
              numberOfLines={2}
              style={[
                typography.caption,
                {
                  color: colors.textSecondary,
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {activeToast.body}
            </Text>
            <Text style={[typography.micro, { color: colors.primary }]}>
              {t('tap_to_open')}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={dismissInAppToast}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlayWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9999,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderWidth: 1.2,
    gap: 8,
  },
  toastMainAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minWidth: 0,
  },
  iconBox: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  closeBtn: {
    padding: 4,
  },
});

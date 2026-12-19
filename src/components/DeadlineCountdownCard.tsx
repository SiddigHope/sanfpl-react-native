import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import {
  computeDeadlineSnapshot,
  padTwo,
  type FPLEventRaw,
} from '@/src/utils/deadlineUtils';

export interface DeadlineCountdownCardProps {
  events: FPLEventRaw[];
}

export const DeadlineCountdownCard: React.FC<DeadlineCountdownCardProps> = ({
  events,
}) => {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setNowMs(Date.now());
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          setNowMs(Date.now());
        }
      }
    );

    return () => {
      clearInterval(intervalId);
      subscription.remove();
    };
  }, []);

  const snapshot = useMemo(
    () => computeDeadlineSnapshot(events, nowMs),
    [events, nowMs]
  );

  const shouldPulse =
    snapshot?.urgency === 'critical' || Boolean(snapshot?.isLiveGameweek);

  useEffect(() => {
    if (!shouldPulse) {
      pulseAnim.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    return () => loop.stop();
  }, [shouldPulse, pulseAnim]);

  if (!snapshot) return null;

  const urgencyPalette =
    snapshot.urgency === 'critical'
      ? {
          border: colors.danger,
          badgeBg: colors.dangerSoft,
          badgeText: colors.danger,
          cellBg: colors.dangerSoft,
        }
      : snapshot.urgency === 'warning'
        ? {
            border: colors.warning,
            badgeBg: colors.warningSoft,
            badgeText: colors.warning,
            cellBg: colors.warningSoft,
          }
        : snapshot.urgency === 'live'
          ? {
              border: colors.live,
              badgeBg: colors.liveSoft,
              badgeText: colors.live,
              cellBg: colors.surfaceSubtle,
            }
          : {
              border: colors.border,
              badgeBg: colors.primarySoft,
              badgeText: colors.primary,
              cellBg: colors.surfaceSubtle,
            };

  const timeSegments = [
    { value: padTwo(snapshot.days), label: t('days') },
    { value: padTwo(snapshot.hours), label: t('hours') },
    { value: padTwo(snapshot.minutes), label: t('minutes') },
    { value: padTwo(snapshot.seconds), label: t('seconds') },
  ];

  const badgeText = snapshot.isDeadlinePassedLive
    ? t('deadline_passed_live')
    : snapshot.urgency === 'critical'
      ? t('hurry_deadline')
      : snapshot.urgency === 'warning'
        ? t('closing_soon')
        : snapshot.isLiveGameweek
          ? t('live_gw_badge', { gw: snapshot.currentGameweek })
          : t('gw_short', { gw: snapshot.targetGameweek });

  return (
    <View
      style={[
        styles.card,
        shadows.sm,
        {
          backgroundColor: colors.surface,
          borderColor: urgencyPalette.border,
          borderWidth:
            snapshot.urgency === 'normal' ? StyleSheet.hairlineWidth : 1.5,
          borderRadius: radii.lg,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleCluster}>
          <Ionicons
            name="timer-outline"
            size={18}
            color={urgencyPalette.badgeText}
          />
          <Text
            style={[
              typography.subtitle,
              TabularNums,
              {
                color: colors.text,
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {snapshot.isDeadlinePassedLive
              ? t('deadline_passed_live')
              : t('gw_deadline', { gw: snapshot.targetGameweek })}
          </Text>
        </View>

        <View
          style={[
            styles.badgePill,
            {
              backgroundColor: urgencyPalette.badgeBg,
              borderRadius: radii.pill,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.dot,
              {
                backgroundColor: urgencyPalette.badgeText,
                opacity: shouldPulse ? pulseAnim : 1,
              },
            ]}
          />
          <Text
            style={[
              typography.micro,
              TabularNums,
              { color: urgencyPalette.badgeText },
            ]}
          >
            {badgeText}
          </Text>
        </View>
      </View>

      {!snapshot.isDeadlinePassedLive && (
        <View style={styles.segmentsRow}>
          {timeSegments.map((seg, index) => (
            <React.Fragment key={seg.label}>
              <View
                style={[
                  styles.segmentBox,
                  {
                    backgroundColor: urgencyPalette.cellBg,
                    borderColor: colors.hairline,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.digitText,
                    TabularNums,
                    { color: colors.text },
                  ]}
                >
                  {seg.value}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    typography.micro,
                    { color: colors.textSecondary },
                  ]}
                >
                  {seg.label}
                </Text>
              </View>
              {index < timeSegments.length - 1 && (
                <Text
                  style={[
                    styles.colon,
                    TabularNums,
                    { color: colors.textMuted },
                  ]}
                >
                  :
                </Text>
              )}
            </React.Fragment>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  segmentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  segmentBox: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  digitText: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  colon: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
});

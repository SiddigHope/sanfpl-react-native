import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import useNav from '../utils/navigationHelper';
import PlayerImage from './PlayerImage';
import { AvailabilityFlag, PositionBadge, ScalePressable } from './ui';

export interface PlayerCardStatsProps {
  name: string;
  team: string;
  position: string | number;
  price: number;
  points: number;
  form: string;
  onPress?: () => void;
  selected?: boolean;
  player?: any;
  photo?: string | object;
  opta_code?: string | number;
  showPhoto?: boolean;
  statusColor?: string;
  disabled?: boolean;
  progress?: number;
  height?: number;
}

export const PlayerCardStats: React.FC<PlayerCardStatsProps> = ({
  player,
  name,
  team,
  position,
  price,
  points,
  form,
  onPress,
  disabled = false,
  selected = false,
  showPhoto = false,
  statusColor,
  height,
}) => {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const { navigate } = useNav();

  const handlePress = () => {
    if (player?.id) {
      navigate('PlayerInfo', { playerId: player.id, playerName: name });
    }
  };

  return (
    <ScalePressable
      onPress={onPress ?? handlePress}
      disabled={disabled}
      scaleTo={0.98}
      haptic="selection"
      style={styles.pressable}
    >
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: selected ? colors.primary : colors.border,
            borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
            borderRadius: radii.md,
          },
          height ? { height, overflow: 'hidden' } : undefined,
        ]}
      >
        {statusColor ? (
          <View style={[styles.accentBar, { backgroundColor: statusColor }]} />
        ) : null}

        {showPhoto && (
          <View
            style={[
              styles.avatarFrame,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.hairline,
                borderRadius: radii.sm,
              },
            ]}
          >
            <PlayerImage width={44} height={54} image={player?.code} />
          </View>
        )}

        <View style={styles.content}>
          <View style={styles.topRow}>
            <View style={styles.identity}>
              <Text
                numberOfLines={1}
                style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}
              >
                {name}
              </Text>
              <AvailabilityFlag
                status={player?.status}
                chance={player?.chance_of_playing_next_round}
                compact
              />
            </View>

            <View style={styles.badges}>
              <Text style={[typography.captionMedium, { color: colors.textSecondary }]}>
                {team}
              </Text>
              <PositionBadge position={position} compact />
            </View>
          </View>

          <View style={[styles.metricsRow, { borderTopColor: colors.hairline }]}>
            <View style={styles.metricCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('price')}
              </Text>
              <Text style={[styles.metricValue, TabularNums, { color: colors.text }]}>
                £{(price / 10).toFixed(1)}m
              </Text>
            </View>

            <View style={styles.metricCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('pts_short')}
              </Text>
              <Text style={[styles.metricValue, TabularNums, { color: colors.primary }]}>
                {points}
              </Text>
            </View>

            <View style={styles.metricCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('form')}
              </Text>
              <Text style={[styles.metricValue, TabularNums, { color: colors.text }]}>
                {form}
              </Text>
            </View>
          </View>
        </View>

        {!disabled && (
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={16}
            color={colors.textMuted}
            style={styles.chevron}
          />
        )}
      </View>
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  pressable: {
    marginVertical: 5,
    marginHorizontal: 16,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  accentBar: {
    position: 'absolute',
    start: 0,
    top: 0,
    bottom: 0,
    width: 3.5,
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 3,
    paddingHorizontal: 2,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricCell: {
    gap: 2,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  chevron: {
    marginStart: 2,
  },
});

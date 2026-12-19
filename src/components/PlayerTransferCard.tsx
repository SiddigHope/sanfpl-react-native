import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import PlayerImage from './PlayerImage';
import { AvailabilityFlag, PositionBadge, ScalePressable } from './ui';

export interface PlayerTransferCardProps {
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
  showPhoto?: boolean;
  statusColor?: string;
  progress?: number;
}

export const PlayerTransferCard: React.FC<PlayerTransferCardProps> = ({
  player,
  name,
  team,
  position,
  price,
  points,
  form,
  onPress,
  selected = false,
  showPhoto = false,
}) => {
  const { colors, radii, shadows, typography } = useTheme();
  const { t } = useLanguage();
  const positionMapping =
    typeof position === 'number'
      ? ['GK', 'DEF', 'MID', 'FWD'][position - 1] ?? ''
      : position;

  return (
    <ScalePressable
      onPress={onPress}
      disabled={!onPress}
      scaleTo={0.98}
      haptic="selection"
      style={styles.pressable}
    >
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: selected ? colors.primarySoft : colors.surface,
            borderColor: selected ? colors.primary : colors.border,
            borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
            borderRadius: radii.md,
          },
        ]}
      >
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
          <View style={styles.header}>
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
              <PositionBadge position={positionMapping} compact />
            </View>
          </View>

          <View style={[styles.metrics, { borderTopColor: colors.hairline }]}>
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

        <Ionicons
          name={selected ? 'checkmark-circle' : 'add-circle-outline'}
          size={22}
          color={selected ? colors.primary : colors.textMuted}
        />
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
    padding: 12,
    gap: 12,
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
  header: {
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
  metrics: {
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
});

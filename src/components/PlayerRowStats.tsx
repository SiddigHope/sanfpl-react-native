import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import useNav from '../utils/navigationHelper';
import PlayerImage from './PlayerImage';
import { PositionBadge, PriceDeltaBadge, ScalePressable } from './ui';

export interface PlayerRowStatsProps {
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
  disabled?: boolean;
  progress?: number;
  height?: number;
  status?: string;
}

export const PlayerRowStats: React.FC<PlayerRowStatsProps> = ({
  player,
  name,
  team,
  position,
  price,
  onPress,
  disabled = false,
  selected = false,
  showPhoto = false,
  status,
}) => {
  const { colors, radii, typography } = useTheme();
  const { t } = useLanguage();
  const { navigate } = useNav();

  const direction: 'rise' | 'fall' | 'neutral' = useMemo(() => {
    const text = String(status ?? '').toLowerCase();
    if (text.includes('drop') || text.includes('fall')) return 'fall';
    if (text.includes('rise')) return 'rise';
    return 'neutral';
  }, [status]);

  const handlePress = () => {
    if (player?.id) {
      navigate('PlayerInfo', { playerId: player.id, playerName: name });
    }
  };

  const derivedStats = useMemo(() => {
    if (!player) return { xg: '0.00', xga: '0.00', xgi: '0.00' };
    const xg = Number(player.threat || 0) / 200;
    const xga = Number(player.creativity || 0) / 200;
    const xgi = xg + xga;
    return {
      xg: xg.toFixed(2),
      xga: xga.toFixed(2),
      xgi: xgi.toFixed(2),
    };
  }, [player]);

  const ownership = player?.selected_by_percent ?? '0.0';

  return (
    <ScalePressable
      onPress={onPress ?? handlePress}
      disabled={disabled}
      scaleTo={0.985}
      haptic="selection"
      style={styles.pressable}
    >
      <View
        style={[
          styles.rowCard,
          {
            backgroundColor: colors.surface,
            borderColor: selected ? colors.primary : colors.border,
            borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
            borderRadius: radii.md,
          },
        ]}
      >
        {showPhoto && (
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderRadius: radii.sm,
              },
            ]}
          >
            <PlayerImage width={40} height={46} image={player?.code} />
          </View>
        )}

        <View style={styles.identity}>
          <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
            {name}
          </Text>
          <View style={styles.subMeta}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {team}
            </Text>
            <PositionBadge position={position} compact />
          </View>
        </View>

        <View style={styles.statsCluster}>
          <View style={styles.statCol}>
            <Text style={[styles.statHead, { color: colors.textMuted }]}>£</Text>
            <Text style={[styles.statVal, TabularNums, { color: colors.text }]}>
              {(price / 10).toFixed(1)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text style={[styles.statHead, { color: colors.textMuted }]}>xG</Text>
            <Text style={[styles.statVal, TabularNums, { color: colors.text }]}>
              {derivedStats.xg}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text style={[styles.statHead, { color: colors.textMuted }]}>xGA</Text>
            <Text style={[styles.statVal, TabularNums, { color: colors.text }]}>
              {derivedStats.xga}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text style={[styles.statHead, { color: colors.textMuted }]}>
              {t('ownership')}
            </Text>
            <Text style={[styles.statVal, TabularNums, { color: colors.textSecondary }]}>
              {ownership}%
            </Text>
          </View>
        </View>

        <PriceDeltaBadge direction={direction} />
      </View>
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  pressable: {
    marginVertical: 4,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  avatar: {
    paddingTop: 2,
    overflow: 'hidden',
  },
  identity: {
    flex: 1.25,
    gap: 3,
    minWidth: 84,
  },
  subMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statCol: {
    alignItems: 'flex-end',
    minWidth: 32,
  },
  statHead: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  statVal: {
    fontSize: 12,
    fontWeight: '700',
  },
});

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { PlayerCard } from './PlayerCard';

export interface TeamPitchPlayer {
  id: number;
  web_name: string;
  team_short_name: string;
  position: string | number;
  now_cost: number;
  total_points?: number;
  form?: string | number;
  opta_code?: string;
  isBenchGoalkeeper?: boolean;
  isBenched?: boolean;
  event_points?: number;
  is_captain?: boolean;
  is_vice_captain?: boolean;
  element_type?: number;
  next_opponent_label?: string;
  next_opponent_fdr?: number;
  provisionalBonus?: number;
  autoSubStatus?: 'subbed_in' | 'subbed_out' | null;
  [key: string]: any;
}

export interface TeamPitchProps {
  goalkeepers: TeamPitchPlayer[];
  defenders: TeamPitchPlayer[];
  midfielders: TeamPitchPlayer[];
  forwards: TeamPitchPlayer[];
  onPlayerPress?: (player: TeamPitchPlayer) => void;
  selectedPlayer?: number;
  showBench?: boolean;
  bench: TeamPitchPlayer[];
  cardMode?: 'points' | 'opponent';
}

const STRIPE_COUNT = 8;

export const TeamPitch: React.FC<TeamPitchProps> = ({
  goalkeepers = [],
  defenders = [],
  midfielders = [],
  forwards = [],
  onPlayerPress,
  selectedPlayer,
  showBench = false,
  bench = [],
  cardMode = 'points',
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const { colors, radii, typography } = useTheme();
  const { t } = useLanguage();

  const pitchWidth = Math.min(Math.max(windowWidth - 24, 300), 560);
  const pitchHeight = Math.max(430, Math.round(pitchWidth * 1.18));

  const getCardWidth = (rowLength: number) => {
    const count = Math.max(rowLength, 4);
    return Math.min(80, Math.max(60, Math.floor((pitchWidth - 16) / count) - 4));
  };

  const renderRow = (players: TeamPitchPlayer[]) => {
    const safePlayers = players ?? [];
    const cardWidth = getCardWidth(safePlayers.length);

    return (
      <View style={styles.row}>
        {safePlayers.map((player) => (
          <PlayerCard
            key={player.id}
            shirt
            type={cardMode === 'opponent' ? '' : 'points'}
            hideBottomStat={cardMode === 'opponent'}
            opponentBadgeLabel={
              cardMode === 'opponent' ? player.next_opponent_label : undefined
            }
            opponentFdr={
              cardMode === 'opponent' ? player.next_opponent_fdr : undefined
            }
            provisionalBonus={
              cardMode === 'points' ? player.provisionalBonus : undefined
            }
            autoSubStatus={
              cardMode === 'points' ? player.autoSubStatus : undefined
            }
            compact={cardWidth < 70}
            cardWidth={cardWidth}
            isBenchGoalkeeper={Boolean(player.isBenchGoalkeeper)}
            isBenched={Boolean(player.isBenched)}
            opta_code={player.opta_code}
            name={player.web_name}
            team={player.team_short_name}
            position={player.position}
            price={player.now_cost}
            points={player.event_points ?? 0}
            form={String(player.form ?? '0')}
            player={player}
            isCaptain={Boolean(player.is_captain)}
            isViceCaptain={Boolean(player.is_vice_captain)}
            onPress={onPlayerPress ? () => onPlayerPress(player) : undefined}
            selected={selectedPlayer === player.id}
          />
        ))}
      </View>
    );
  };

  const safeBench = bench ?? [];
  const benchGk = safeBench.filter(
    (p) => p.isBenchGoalkeeper || p.element_type === 1
  );
  const benchOutfield = safeBench.filter(
    (p) => !p.isBenchGoalkeeper && p.element_type !== 1
  );
  const benchCardWidth = getCardWidth(Math.max(safeBench.length, 4));

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.pitch,
          {
            width: pitchWidth,
            height: pitchHeight,
            backgroundColor: colors.pitchSurface,
            borderRadius: radii.lg,
            borderColor: colors.pitchLine,
          },
        ]}
      >
        {/* Grass stripes */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {Array.from({ length: STRIPE_COUNT }).map((_, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                backgroundColor:
                  index % 2 === 0 ? colors.pitchSurface : colors.pitchStripe,
              }}
            />
          ))}
        </View>

        {/* Field markings */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* Top penalty box & 6-yard box */}
          <View
            style={[
              styles.penaltyBoxTop,
              {
                width: pitchWidth * 0.56,
                height: pitchHeight * 0.16,
                borderColor: colors.pitchLine,
                marginLeft: -(pitchWidth * 0.28),
              },
            ]}
          />
          <View
            style={[
              styles.sixYardTop,
              {
                width: pitchWidth * 0.28,
                height: pitchHeight * 0.065,
                borderColor: colors.pitchLine,
                marginLeft: -(pitchWidth * 0.14),
              },
            ]}
          />

          {/* Center line, circle & spot */}
          <View
            style={[
              styles.centerLine,
              { backgroundColor: colors.pitchLine },
            ]}
          />
          <View
            style={[
              styles.centerCircle,
              {
                width: pitchWidth * 0.24,
                height: pitchWidth * 0.24,
                borderRadius: pitchWidth * 0.12,
                borderColor: colors.pitchLine,
                marginLeft: -(pitchWidth * 0.12),
                marginTop: -(pitchWidth * 0.12),
              },
            ]}
          />
          <View
            style={[
              styles.centerSpot,
              { backgroundColor: colors.pitchLine },
            ]}
          />

          {/* Bottom penalty box & 6-yard box */}
          <View
            style={[
              styles.penaltyBoxBottom,
              {
                width: pitchWidth * 0.56,
                height: pitchHeight * 0.16,
                borderColor: colors.pitchLine,
                marginLeft: -(pitchWidth * 0.28),
              },
            ]}
          />
          <View
            style={[
              styles.sixYardBottom,
              {
                width: pitchWidth * 0.28,
                height: pitchHeight * 0.065,
                borderColor: colors.pitchLine,
                marginLeft: -(pitchWidth * 0.14),
              },
            ]}
          />
        </View>

        {/* Squad rows */}
        <View style={styles.rowsContainer}>
          {renderRow(goalkeepers)}
          {renderRow(defenders)}
          {renderRow(midfielders)}
          {renderRow(forwards)}
        </View>
      </View>

      {showBench && safeBench.length > 0 && (
        <View
          style={[
            styles.benchTray,
            {
              width: pitchWidth,
              backgroundColor: colors.benchSurface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <View style={styles.benchHeader}>
            <Ionicons name="people-outline" size={14} color={colors.textSecondary} />
            <Text style={[typography.statLabel, { color: colors.textSecondary }]}>
              {t('substitutes')}
            </Text>
          </View>

          <View style={styles.benchRow}>
            {benchGk.map((player) => (
              <PlayerCard
                key={player.id}
                shirt
                type={cardMode === 'opponent' ? '' : 'points'}
                hideBottomStat={cardMode === 'opponent'}
                opponentBadgeLabel={
                  cardMode === 'opponent' ? player.next_opponent_label : undefined
                }
                opponentFdr={
                  cardMode === 'opponent' ? player.next_opponent_fdr : undefined
                }
                provisionalBonus={
                  cardMode === 'points' ? player.provisionalBonus : undefined
                }
                autoSubStatus={
                  cardMode === 'points' ? player.autoSubStatus : undefined
                }
                compact={benchCardWidth < 70}
                cardWidth={benchCardWidth}
                isBenchGoalkeeper
                isBenched
                opta_code={player.opta_code}
                name={player.web_name}
                team={player.team_short_name}
                position={player.position}
                price={player.now_cost}
                points={player.event_points ?? 0}
                form={String(player.form ?? '0')}
                player={player}
                isCaptain={Boolean(player.is_captain)}
                isViceCaptain={Boolean(player.is_vice_captain)}
                onPress={onPlayerPress ? () => onPlayerPress(player) : undefined}
                selected={selectedPlayer === player.id}
              />
            ))}

            {benchGk.length > 0 && benchOutfield.length > 0 && (
              <View
                style={[
                  styles.benchDivider,
                  { backgroundColor: colors.borderStrong },
                ]}
              />
            )}

            {benchOutfield.map((player) => (
              <PlayerCard
                key={player.id}
                shirt
                type={cardMode === 'opponent' ? '' : 'points'}
                hideBottomStat={cardMode === 'opponent'}
                opponentBadgeLabel={
                  cardMode === 'opponent' ? player.next_opponent_label : undefined
                }
                opponentFdr={
                  cardMode === 'opponent' ? player.next_opponent_fdr : undefined
                }
                provisionalBonus={
                  cardMode === 'points' ? player.provisionalBonus : undefined
                }
                autoSubStatus={
                  cardMode === 'points' ? player.autoSubStatus : undefined
                }
                compact={benchCardWidth < 70}
                cardWidth={benchCardWidth}
                isBenched
                opta_code={player.opta_code}
                name={player.web_name}
                team={player.team_short_name}
                position={player.position}
                price={player.now_cost}
                points={player.event_points ?? 0}
                form={String(player.form ?? '0')}
                player={player}
                isCaptain={Boolean(player.is_captain)}
                isViceCaptain={Boolean(player.is_vice_captain)}
                onPress={onPlayerPress ? () => onPlayerPress(player) : undefined}
                selected={selectedPlayer === player.id}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 12,
  },
  pitch: {
    overflow: 'hidden',
    borderWidth: 1.5,
    position: 'relative',
  },
  rowsContainer: {
    flex: 1,
    justifyContent: 'space-evenly',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    width: '100%',
  },
  centerLine: {
    position: 'absolute',
    width: '100%',
    height: 1.5,
    top: '50%',
  },
  centerCircle: {
    position: 'absolute',
    borderWidth: 1.5,
    top: '50%',
    left: '50%',
  },
  centerSpot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    top: '50%',
    left: '50%',
    marginLeft: -3,
    marginTop: -3,
  },
  penaltyBoxTop: {
    position: 'absolute',
    top: 0,
    left: '50%',
    borderWidth: 1.5,
    borderTopWidth: 0,
  },
  sixYardTop: {
    position: 'absolute',
    top: 0,
    left: '50%',
    borderWidth: 1.5,
    borderTopWidth: 0,
  },
  penaltyBoxBottom: {
    position: 'absolute',
    bottom: 0,
    left: '50%',
    borderWidth: 1.5,
    borderBottomWidth: 0,
  },
  sixYardBottom: {
    position: 'absolute',
    bottom: 0,
    left: '50%',
    borderWidth: 1.5,
    borderBottomWidth: 0,
  },
  benchTray: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 8,
  },
  benchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  benchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    width: '100%',
  },
  benchDivider: {
    width: 1,
    height: 64,
    marginHorizontal: 2,
  },
});

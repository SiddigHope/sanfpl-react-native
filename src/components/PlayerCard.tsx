import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getFdrColors, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import PlayerImage from './PlayerImage';
import TeamLogo from './TeamLogo';
import TeamShirt from './TeamShirt';
import { AvailabilityFlag, CaptainBadge, ScalePressable } from './ui';

export interface PlayerCardProps {
  name: string;
  team: string;
  position: string | number;
  price: number;
  points?: number;
  form: string;
  onPress?: () => void;
  selected?: boolean;
  type?: string;
  shirt?: boolean;
  logo?: boolean;
  player?: any;
  opta_code?: string;
  isBenchGoalkeeper?: boolean;
  isBenched?: boolean;
  player_image?: boolean;
  statusColor?: string;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  opponent_short_name?: string;
  opponentBadgeLabel?: string;
  opponentFdr?: number;
  provisionalBonus?: number;
  autoSubStatus?: 'subbed_in' | 'subbed_out' | null;
  hideBottomStat?: boolean;
  cardWidth?: number;
  compact?: boolean;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  name,
  team,
  price,
  points,
  onPress,
  selected = false,
  type = 'price',
  logo = false,
  shirt = false,
  player_image = false,
  statusColor,
  isCaptain = false,
  isViceCaptain = false,
  opponent_short_name,
  opponentBadgeLabel,
  opponentFdr,
  provisionalBonus = 0,
  autoSubStatus = null,
  hideBottomStat = false,
  cardWidth,
  compact = false,
}) => {
  const { colors, radii, shadows } = useTheme();
  const { t } = useLanguage();

  const resolvedWidth = cardWidth ?? (compact ? 68 : 78);
  const visualSize = Math.max(28, Math.min(40, Math.round(resolvedWidth * 0.48)));

  const borderColor = selected
    ? colors.primary
    : isCaptain
      ? colors.captain
      : statusColor || colors.border;

  const borderWidth = selected || isCaptain ? 2 : statusColor ? 1.5 : StyleSheet.hairlineWidth;

  const hasFlag = Boolean(player?.status && player.status !== 'a');

  const bottomValue = hideBottomStat
    ? null
    : type === 'points'
      ? `${points ?? 0}`
      : type === 'price'
        ? `£${(price / 10).toFixed(1)}m`
        : null;

  const isBlankOpponent =
    opponentBadgeLabel === 'BGW' || opponentFdr === 0;
  const fdrStyle =
    opponentBadgeLabel && !isBlankOpponent
      ? getFdrColors(opponentFdr ?? 3, colors)
      : {
          background: colors.surfaceMuted,
          text: colors.textSecondary,
          border: colors.borderStrong,
        };

  return (
    <ScalePressable
      onPress={onPress}
      disabled={!onPress}
      scaleTo={0.96}
      haptic="selection"
      style={styles.pressable}
    >
      <View
        style={[
          styles.container,
          shadows.sm,
          {
            width: resolvedWidth,
            backgroundColor: colors.surface,
            borderColor,
            borderWidth,
            borderRadius: radii.sm + 2,
            opacity: autoSubStatus === 'subbed_out' ? 0.68 : 1,
          },
          selected && {
            backgroundColor: colors.surfaceElevated,
          },
        ]}
      >
        {opponentBadgeLabel ? (
          <View
            style={[
              styles.opponentCornerBadge,
              {
                backgroundColor: fdrStyle.background,
                borderColor: fdrStyle.border,
                borderRadius: radii.xs,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.opponentCornerText, { color: fdrStyle.text }]}
            >
              {opponentBadgeLabel}
            </Text>
          </View>
        ) : autoSubStatus ? (
          <View
            style={[
              styles.liveCornerBadge,
              {
                backgroundColor:
                  autoSubStatus === 'subbed_in'
                    ? colors.successSoft
                    : colors.dangerSoft,
                borderColor:
                  autoSubStatus === 'subbed_in' ? colors.success : colors.danger,
                borderRadius: radii.xs,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.liveCornerText,
                {
                  color:
                    autoSubStatus === 'subbed_in'
                      ? colors.success
                      : colors.danger,
                },
              ]}
            >
              {autoSubStatus === 'subbed_in'
                ? `↑ ${t('auto_sub_in')}`
                : `↓ ${t('auto_sub_out')}`}
            </Text>
          </View>
        ) : provisionalBonus > 0 ? (
          <View
            style={[
              styles.liveCornerBadge,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderRadius: radii.xs,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.liveCornerText,
                TabularNums,
                { color: colors.warning, writingDirection: 'ltr' },
              ]}
            >
              {t('provisional_bps_badge', { bps: provisionalBonus })}
            </Text>
          </View>
        ) : null}

        {!opponentBadgeLabel && autoSubStatus && provisionalBonus > 0 ? (
          <View
            style={[
              styles.bpsSecondaryBadge,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderRadius: radii.xs,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.liveCornerText,
                TabularNums,
                { color: colors.warning, writingDirection: 'ltr' },
              ]}
            >
              +{provisionalBonus}
            </Text>
          </View>
        ) : null}

        {hasFlag && (
          <View
            style={
              opponentBadgeLabel || autoSubStatus || provisionalBonus > 0
                ? styles.flagBottomRightPosition
                : styles.flagTopLeftPosition
            }
          >
            <AvailabilityFlag
              status={player?.status}
              chance={player?.chance_of_playing_next_round}
              compact
            />
          </View>
        )}

        {isCaptain && (
          <View style={styles.captainPosition}>
            <CaptainBadge type="C" size={18} />
          </View>
        )}
        {!isCaptain && isViceCaptain && (
          <View style={styles.captainPosition}>
            <CaptainBadge type="V" size={18} />
          </View>
        )}

        <View
          style={[
            styles.visualWrap,
            opponentBadgeLabel ? { marginTop: 6 } : undefined,
          ]}
        >
          {shirt && (
            <TeamShirt
              size={visualSize}
              image={player?.element_type === 1 ? `${player?.team_code}_1` : player?.team_code}
            />
          )}
          {player_image && (
            <PlayerImage
              width={visualSize}
              height={Math.round(visualSize * 1.15)}
              image={player?.code}
            />
          )}
          {logo && <TeamLogo size={visualSize} code={team} />}
        </View>

        <View
          style={[
            styles.namePill,
            {
              backgroundColor: colors.surfaceSubtle,
              borderTopColor: colors.hairline,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={[styles.name, { color: colors.text }]}
          >
            {name}
          </Text>
        </View>

        {(opponent_short_name || bottomValue !== null) && (
          <View style={styles.footer}>
            {opponent_short_name ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.opponent, { color: colors.textSecondary }]}
              >
                {opponent_short_name}
              </Text>
            ) : null}

            {bottomValue !== null ? (
              <View
                style={[
                  styles.statPill,
                  {
                    backgroundColor:
                      type === 'points' ? colors.primarySoft : colors.surfaceMuted,
                    borderRadius: radii.xs,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.statText,
                    TabularNums,
                    {
                      color: type === 'points' ? colors.primary : colors.text,
                    },
                  ]}
                >
                  {bottomValue}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  pressable: {
    marginHorizontal: 2,
    marginVertical: 3,
  },
  container: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 5,
    position: 'relative',
  },
  opponentCornerBadge: {
    position: 'absolute',
    top: -7,
    left: -5,
    zIndex: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderWidth: 1,
    maxWidth: 58,
  },
  opponentCornerText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  liveCornerBadge: {
    position: 'absolute',
    top: -7,
    left: -5,
    zIndex: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderWidth: 1,
    maxWidth: 60,
  },
  bpsSecondaryBadge: {
    position: 'absolute',
    bottom: 22,
    left: -5,
    zIndex: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 1,
  },
  liveCornerText: {
    fontSize: 8.5,
    lineHeight: 10.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  flagTopLeftPosition: {
    position: 'absolute',
    top: -6,
    left: -6,
    zIndex: 4,
  },
  flagBottomRightPosition: {
    position: 'absolute',
    bottom: 22,
    right: -5,
    zIndex: 4,
  },
  captainPosition: {
    position: 'absolute',
    top: -7,
    right: -7,
    zIndex: 5,
  },
  visualWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  namePill: {
    width: '100%',
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  name: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 3,
    gap: 2,
  },
  opponent: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  statPill: {
    width: '100%',
    paddingVertical: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statText: {
    fontSize: 11,
    fontWeight: '700',
  },
});

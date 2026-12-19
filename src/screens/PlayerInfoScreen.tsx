import { Ionicons } from '@expo/vector-icons';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import PlayerImage from '../components/PlayerImage';
import {
  AvailabilityFlag,
  FdrPill,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useWatchlistStore } from '../stores/watchlistStore';
import { useEnrichedPlayers } from '../utils/fplCalculations';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';

type RouteParams = {
  playerId: number;
};

export const PlayerInfoScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<{ params: RouteParams }, 'params'>>();
  const { playerId } = route.params;
  const { colors, radii, shadows, typography } = useTheme();
  const { t } = useLanguage();
  const { watchedIds, hydrateWatchlist, toggleWatchlist } = useWatchlistStore();

  useEffect(() => {
    hydrateWatchlist();
  }, [hydrateWatchlist]);

  const {
    players,
    teams,
    events,
    fixtures,
    currentGameweek,
    nextGameweek,
    isLoading,
    error,
  } = useFPLStore();

  const targetGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const enrichedPlayers = useEnrichedPlayers(
    players,
    teams,
    fixtures,
    targetGw
  );

  const playerInfo: any = useMemo(() => {
    return enrichedPlayers.find((p: any) => p.id === playerId);
  }, [enrichedPlayers, playerId]);

  const team = useMemo(() => {
    return teams.find((tm) => tm.id === playerInfo?.team);
  }, [teams, playerInfo]);

  const nextFixtures = useMemo(() => {
    if (!playerInfo) return [];
    return (fixtures || [])
      .filter(
        (f: any) =>
          (f.team_h === playerInfo.team || f.team_a === playerInfo.team) &&
          f.event >= targetGw
      )
      .slice(0, 5)
      .map((f: any) => {
        const isHome = f.team_h === playerInfo.team;
        const opponent = teams.find((tm) => tm.id === (isHome ? f.team_a : f.team_h));
        return {
          event: f.event,
          opponent: opponent?.short_name || '',
          isHome,
          difficulty: isHome ? f.team_h_difficulty : f.team_a_difficulty,
        };
      });
  }, [fixtures, playerInfo, teams, targetGw]);

  const officialStats = useMemo(() => {
    if (!playerInfo) return { xg: '0.00', xa: '0.00', xgi: '0.00' };
    const xg = parseFloat(String(playerInfo.expected_goals ?? '0')) || 0;
    const xa = parseFloat(String(playerInfo.expected_assists ?? '0')) || 0;
    const xgi =
      parseFloat(String(playerInfo.expected_goal_involvements ?? xg + xa)) || 0;
    return {
      xg: xg.toFixed(2),
      xa: xa.toFixed(2),
      xgi: xgi.toFixed(2),
    };
  }, [playerInfo]);

  const renderStatTile = (label: string, value: string | number, accent?: string) => (
    <View
      key={label}
      style={[
        styles.statTile,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.hairline,
          borderRadius: radii.md,
        },
      ]}
    >
      <Text numberOfLines={1} style={[typography.statLabel, { color: colors.textMuted }]}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        style={[
          typography.statValue,
          TabularNums,
          { color: accent ?? colors.text },
        ]}
      >
        {value}
      </Text>
    </View>
  );

  if (isLoading && !playerInfo) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 16 }]}>
        <SkeletonList count={5} />
      </View>
    );
  }

  if (error || !playerInfo) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Ionicons name="alert-circle-outline" size={32} color={colors.danger} />
        <Text style={[typography.bodyMedium, { color: colors.danger }]}>
          {error || t('player_not_found')}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.heroCard,
          shadows.md,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View
          style={[
            styles.avatarFrame,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.hairline,
              borderRadius: radii.md,
            },
          ]}
        >
          <PlayerImage width={92} height={116} image={playerInfo?.code} />
        </View>

        <View style={styles.heroInfo}>
          <View style={styles.badgeRow}>
            <PositionBadge position={playerInfo.position} />
            <AvailabilityFlag
              status={playerInfo.status}
              chance={playerInfo.chance_of_playing_next_round}
            />
          </View>

          <Text style={[typography.h1, { color: colors.text }]}>
            {playerInfo.web_name}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {team?.name}
          </Text>

          <View style={styles.heroPills}>
            <View
              style={[
                styles.heroPill,
                { backgroundColor: colors.surfaceSubtle, borderRadius: radii.sm },
              ]}
            >
              <Text style={[typography.captionMedium, TabularNums, { color: colors.text }]}>
                £{(playerInfo.now_cost / 10).toFixed(1)}m
              </Text>
            </View>
            <View
              style={[
                styles.heroPill,
                { backgroundColor: colors.primarySoft, borderRadius: radii.sm },
              ]}
            >
              <Text style={[typography.captionMedium, TabularNums, { color: colors.primary }]}>
                {playerInfo.total_points} {t('pts_short')}
              </Text>
            </View>
            <ScalePressable
              onPress={() =>
                navigation.navigate('PlayerCompare', {
                  initialPlayerId: playerInfo.id,
                })
              }
              haptic="selection"
              scaleTo={0.95}
            >
              <View
                style={[
                  styles.comparePillBtn,
                  {
                    backgroundColor: colors.primary,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Ionicons
                  name="git-compare-outline"
                  size={13}
                  color={colors.primaryText}
                />
                <Text style={[typography.micro, { color: colors.primaryText }]}>
                  {t('compare_action')}
                </Text>
              </View>
            </ScalePressable>
            <ScalePressable
              onPress={() => toggleWatchlist(playerInfo.id)}
              haptic="selection"
              scaleTo={0.95}
            >
              <View
                style={[
                  styles.comparePillBtn,
                  {
                    backgroundColor: watchedIds.includes(playerInfo.id)
                      ? colors.warningSoft
                      : colors.surfaceSubtle,
                    borderColor: watchedIds.includes(playerInfo.id)
                      ? colors.warning
                      : colors.border,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Ionicons
                  name={watchedIds.includes(playerInfo.id) ? 'star' : 'star-outline'}
                  size={13}
                  color={
                    watchedIds.includes(playerInfo.id)
                      ? colors.warning
                      : colors.textSecondary
                  }
                />
                <Text
                  style={[
                    typography.micro,
                    {
                      color: watchedIds.includes(playerInfo.id)
                        ? colors.warning
                        : colors.textSecondary,
                    },
                  ]}
                >
                  {watchedIds.includes(playerInfo.id)
                    ? t('watchlist_saved')
                    : t('watchlist_add')}
                </Text>
              </View>
            </ScalePressable>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('key_stats')} icon="pulse-outline" />
        <View style={styles.tilesGrid}>
          {renderStatTile(t('price'), `£${(playerInfo.now_cost / 10).toFixed(1)}m`)}
          {renderStatTile(t('form'), playerInfo.form)}
          {renderStatTile(t('points'), playerInfo.total_points, colors.primary)}
          {renderStatTile(t('ownership'), `${playerInfo.selected_by_percent}%`)}
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('predictions_section')} icon="sparkles-outline" />
        <View style={styles.tilesGrid}>
          {renderStatTile(
            t('predicted'),
            Number(playerInfo.predicted_points || 0).toFixed(1),
            colors.primary
          )}
          {renderStatTile(
            t('capt_score'),
            Number(playerInfo.captain_score || 0).toFixed(2)
          )}
          {renderStatTile(
            t('play_chance'),
            `${playerInfo.chance_of_playing_next_round ?? 100}%`
          )}
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('performance')} icon="stats-chart-outline" />
        <View style={styles.tilesGrid}>
          {renderStatTile(t('minutes_played'), playerInfo.minutes)}
          {renderStatTile(t('goals'), playerInfo.goals_scored)}
          {renderStatTile(t('assists'), playerInfo.assists)}
          {renderStatTile(t('clean_sheets'), playerInfo.clean_sheets)}
          {renderStatTile(t('bonus'), playerInfo.bonus)}
          {renderStatTile(t('bps'), playerInfo.bps)}
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('advanced_stats')} icon="analytics-outline" />
        <View style={styles.tilesGrid}>
          {renderStatTile(t('ict_index'), playerInfo.ict_index)}
          {renderStatTile(t('xg_label'), officialStats.xg)}
          {renderStatTile(t('xa_label'), officialStats.xa)}
          {renderStatTile(t('xgi_label'), officialStats.xgi)}
          {renderStatTile(t('influence'), playerInfo.influence)}
          {renderStatTile(t('creativity'), playerInfo.creativity)}
          {renderStatTile(t('threat'), playerInfo.threat)}
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('next_5_fixtures')} icon="calendar-outline" />
        <View style={styles.fixturesList}>
          {nextFixtures.map((fixture: any, index: number) => (
            <View
              key={index}
              style={[
                styles.fixtureRow,
                index < nextFixtures.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <Text style={[typography.captionMedium, TabularNums, { color: colors.textSecondary, width: 52 }]}>
                GW{fixture.event}
              </Text>
              <Text style={[typography.bodyMedium, { color: colors.text, flex: 1 }]}>
                {fixture.isHome ? t('vs') : t('at')} {fixture.opponent}
              </Text>
              <FdrPill difficulty={fixture.difficulty} size="md" />
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 16,
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  heroInfo: {
    flex: 1,
    gap: 5,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  heroPills: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  heroPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  comparePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sectionCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  tilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '31.5%',
    flexGrow: 1,
    minWidth: 94,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 4,
  },
  fixturesList: {
    gap: 2,
  },
  fixtureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
});

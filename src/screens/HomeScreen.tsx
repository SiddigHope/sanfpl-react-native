import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { TranslationKey } from '@/src/i18n/translations';
import type { IoniconsName } from '@/src/navigation/types';
import { DeadlineCountdownCard } from '../components/DeadlineCountdownCard';
import { PlayerCardStats } from '../components/PlayerCardStats';
import {
  AvailabilityFlag,
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useWatchlistStore } from '../stores/watchlistStore';
import {
  formatCompactTransfers,
  resolveDefaultFixturesGameweek,
} from '../utils/fplHelpers';
import { calculatePriceChangeInfo } from '../utils/priceChangeUtils';
import { extractManagerIdentity } from '../utils/userTeamSync';
import {
  buildXPContext,
  calculatePlayerXP,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from '../utils/xpEngine';

interface QuickActionItem {
  id: number;
  nameKey: TranslationKey;
  subtitleKey: TranslationKey;
  navigate: string;
  icon: IoniconsName;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 1,
    nameKey: 'my_team',
    subtitleKey: 'quick_my_team_sub',
    navigate: 'MyTeam',
    icon: 'shirt-outline',
  },
  {
    id: 2,
    nameKey: 'points_tab',
    subtitleKey: 'quick_points_sub',
    navigate: 'Points',
    icon: 'trophy-outline',
  },
  {
    id: 3,
    nameKey: 'drafts_chips',
    subtitleKey: 'quick_drafts_sub',
    navigate: 'DraftsAndChips',
    icon: 'layers-outline',
  },
  {
    id: 4,
    nameKey: 'transfers_recommendation',
    subtitleKey: 'quick_transfers_sub',
    navigate: 'Transfers',
    icon: 'swap-horizontal-outline',
  },
  {
    id: 5,
    nameKey: 'price_changes',
    subtitleKey: 'quick_prices_sub',
    navigate: 'Price Changes',
    icon: 'trending-up-outline',
  },
  {
    id: 6,
    nameKey: 'captaincy',
    subtitleKey: 'quick_captaincy_sub',
    navigate: 'Captaincy',
    icon: 'ribbon-outline',
  },
  {
    id: 7,
    nameKey: 'predictions',
    subtitleKey: 'quick_predictions_sub',
    navigate: 'Predictions',
    icon: 'analytics-outline',
  },
  {
    id: 8,
    nameKey: 'team_rating',
    subtitleKey: 'quick_team_rating_sub',
    navigate: 'TeamRating',
    icon: 'star-outline',
  },
  {
    id: 9,
    nameKey: 'fixture_ticker',
    subtitleKey: 'quick_fixture_ticker_sub',
    navigate: 'FixtureTicker',
    icon: 'apps-outline',
  },
  {
    id: 10,
    nameKey: 'compare_players',
    subtitleKey: 'quick_compare_sub',
    navigate: 'PlayerCompare',
    icon: 'git-compare-outline',
  },
];

export default function HomeScreen({ navigation }: any) {
  const { t, isRTL } = useLanguage();
  const { colors, radii, shadows, typography } = useTheme();
  const {
    players,
    teams,
    events,
    fixtures,
    managerEntry,
    currentGameweek,
    nextGameweek,
    isLoading,
    fetchGlobalData,
  } = useFPLStore();
  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );
  const { watchedIds, hydrateWatchlist, removeFromWatchlist } =
    useWatchlistStore();

  useEffect(() => {
    fetchGlobalData();
    hydrateWatchlist();
  }, [fetchGlobalData, hydrateWatchlist]);

  const targetGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const watchlistItems = useMemo(() => {
    if (watchedIds.length === 0 || players.length === 0) return [];
    const byId = new Map<number, any>();
    for (const p of players) byId.set(Number(p.id), p);
    const teamById = new Map<number, any>();
    for (const tm of teams) teamById.set(Number(tm.id), tm);

    const xpContext = buildXPContext(
      teams as FPLTeamRaw[],
      (fixtures || []) as FPLFixtureRaw[],
      targetGw
    );

    const posLabels = ['GK', 'DEF', 'MID', 'FWD'] as const;
    return watchedIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((player) => {
        const team = teamById.get(Number(player.team));
        const xp = calculatePlayerXP(
          player as FPLPlayerRaw,
          targetGw,
          xpContext
        ).xp;
        const priceInfo = calculatePriceChangeInfo(player);
        const posCode =
          posLabels[Number(player.element_type ?? 3) - 1] ?? 'MID';

        return {
          player,
          teamShortName: String(team?.short_name ?? ''),
          position: posCode,
          nextGwXP: xp,
          priceInfo,
        };
      });
  }, [watchedIds, players, teams, fixtures, targetGw]);

  const topPerformers = useMemo(() => {
    return [...players]
      .sort((a, b) => b.total_points - a.total_points)
      .slice(0, 3);
  }, [players]);

  const topTransferredIn = useMemo(() => {
    return [...players]
      .sort((a, b) => (b.transfers_in_event || 0) - (a.transfers_in_event || 0))
      .slice(0, 5);
  }, [players]);

  const topTransferredOut = useMemo(() => {
    return [...players]
      .sort((a, b) => (b.transfers_out_event || 0) - (a.transfers_out_event || 0))
      .slice(0, 5);
  }, [players]);

  const getPositionName = (elementType: number) => {
    switch (elementType) {
      case 1:
        return 'GK';
      case 2:
        return 'DEF';
      case 3:
        return 'MID';
      case 4:
        return 'FWD';
      default:
        return '';
    }
  };

  const getTeamShortName = (teamId: number) => {
    return teams.find((team) => team.id === teamId)?.short_name ?? String(teamId);
  };

  const renderTransferPulseCard = (config: {
    kind: 'in' | 'out';
    title: string;
    subtitle: string;
    list: typeof players;
    initialTab: 'rises' | 'falls';
  }) => {
    const isIn = config.kind === 'in';
    const accentColor = isIn ? colors.priceRise : colors.priceFall;
    const softColor = isIn ? colors.priceRiseSoft : colors.priceFallSoft;

    return (
      <View style={styles.sectionBlock}>
        <SectionHeader
          title={config.title}
          subtitle={config.subtitle}
          icon={isIn ? 'trending-up-outline' : 'trending-down-outline'}
          rightAction={
            <ScalePressable
              onPress={() =>
                navigation.navigate('Price Changes', {
                  initialTab: config.initialTab,
                  sortBy: 'transfers',
                })
              }
              haptic="selection"
              scaleTo={0.95}
            >
              <View
                style={[
                  styles.seeMorePill,
                  {
                    backgroundColor: colors.primarySoft,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[typography.micro, { color: colors.primary }]}>
                  {t('see_more_action')}
                </Text>
                <Ionicons
                  name={isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={13}
                  color={colors.primary}
                />
              </View>
            </ScalePressable>
          }
        />

        <View
          style={[
            styles.pulseCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          {isLoading && players.length === 0 ? (
            <SkeletonList count={3} />
          ) : (
            config.list.map((player, index) => {
              const transferVal = isIn
                ? player.transfers_in_event || 0
                : player.transfers_out_event || 0;
              const formattedTransfers = `${isIn ? '+' : '-'}${formatCompactTransfers(
                transferVal
              )}`;
              const isLast = index === config.list.length - 1;

              return (
                <ScalePressable
                  key={player.id}
                  onPress={() =>
                    navigation.navigate('PlayerInfo', {
                      playerId: player.id,
                      playerName: player.web_name,
                    })
                  }
                  haptic="selection"
                  scaleTo={0.985}
                >
                  <View
                    style={[
                      styles.pulseRow,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.rankBadge,
                        {
                          backgroundColor: softColor,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.micro,
                          TabularNums,
                          { color: accentColor },
                        ]}
                      >
                        {index + 1}
                      </Text>
                    </View>

                    <View style={styles.pulseIdentity}>
                      <Text
                        numberOfLines={1}
                        style={[typography.bodySemibold, { color: colors.text }]}
                      >
                        {player.web_name}
                      </Text>
                      <View style={styles.pulseMeta}>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {getTeamShortName(player.team)}
                        </Text>
                        <PositionBadge
                          position={getPositionName(player.element_type) as 'GK' | 'DEF' | 'MID' | 'FWD'}
                        />
                      </View>
                    </View>

                    <View style={styles.pulseMetrics}>
                      <Text
                        style={[
                          typography.bodySemibold,
                          TabularNums,
                          { color: colors.text },
                        ]}
                      >
                        £{((player.now_cost || 0) / 10).toFixed(1)}m
                      </Text>
                      <Text
                        style={[
                          typography.captionMedium,
                          TabularNums,
                          { color: accentColor },
                        ]}
                      >
                        {formattedTransfers}
                      </Text>
                    </View>
                  </View>
                </ScalePressable>
              );
            })
          )}
        </View>
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={fetchGlobalData}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {/* Status / Maintenance Banner */}
      <FplStatusBanner onRetry={fetchGlobalData} />

      {/* Next GW Deadline Countdown */}
      <DeadlineCountdownCard events={events} />

      {/* Hero Gameweek Card */}
      <View
        style={[
          styles.heroCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View
            style={[
              styles.gwPill,
              {
                backgroundColor: colors.primarySoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <View style={[styles.liveDot, { backgroundColor: colors.live }]} />
            <Text style={[typography.micro, TabularNums, { color: colors.primary }]}>
              {t('gameweek', { gw: currentGameweek })}
            </Text>
          </View>

          <ScalePressable
            onPress={() => navigation.navigate('MyTeam')}
            haptic="selection"
            scaleTo={0.96}
          >
            <View
              style={[
                styles.heroCta,
                {
                  backgroundColor: colors.primary,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[typography.captionMedium, { color: colors.primaryText }]}>
                {t('view_squad')}
              </Text>
              <Ionicons
                name={isRTL ? 'arrow-back' : 'arrow-forward'}
                size={14}
                color={colors.primaryText}
              />
            </View>
          </ScalePressable>
        </View>

        <View style={styles.heroBody}>
          <Text
            style={[
              typography.h1,
              { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
          >
            {identity
              ? t('welcome_back_user', { name: identity.firstName })
              : t('home')}
          </Text>
          {identity?.teamName ? (
            <View style={styles.heroTeamRow}>
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={colors.primary}
              />
              <Text
                numberOfLines={1}
                style={[
                  typography.captionMedium,
                  { color: colors.primary, writingDirection: 'ltr' },
                ]}
              >
                {identity.teamName}
              </Text>
            </View>
          ) : null}
          <Text
            style={[
              typography.caption,
              {
                color: colors.textSecondary,
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {t('home_tagline')}
          </Text>
        </View>
      </View>

      {/* Quick Actions Grid (Command Center) */}
      <View style={styles.sectionBlock}>
        <SectionHeader
          title={t('command_center')}
          subtitle={t('command_center_sub')}
          icon="grid-outline"
        />

        <View style={styles.quickGrid}>
          {QUICK_ACTIONS.map((action) => (
            <ScalePressable
              key={action.id}
              onPress={() => navigation.navigate(action.navigate)}
              haptic="selection"
              scaleTo={0.97}
              style={styles.quickTileWrap}
            >
              <View
                style={[
                  styles.quickTile,
                  shadows.sm,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <View
                  style={[
                    styles.quickIconBadge,
                    {
                      backgroundColor: colors.primarySoft,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Ionicons name={action.icon} size={20} color={colors.primary} />
                </View>

                <View style={styles.quickTextWrap}>
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.bodySemibold,
                      {
                        color: colors.text,
                        writingDirection: isRTL ? 'rtl' : 'ltr',
                      },
                    ]}
                  >
                    {t(action.nameKey)}
                  </Text>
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
                    {t(action.subtitleKey)}
                  </Text>
                </View>
              </View>
            </ScalePressable>
          ))}
        </View>
      </View>

      {/* GW Dream Team Quick Card */}
      <View style={styles.sectionBlock}>
        <ScalePressable
          onPress={() =>
            navigation.navigate('Stats', { initialTab: 'dream_team' })
          }
          haptic="selection"
          scaleTo={0.98}
        >
          <View
            style={[
              styles.dreamBanner,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
              },
            ]}
          >
            <View
              style={[
                styles.dreamIconBox,
                {
                  backgroundColor: colors.primarySoft,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Ionicons name="sparkles" size={20} color={colors.primary} />
            </View>
            <View style={styles.dreamTextWrap}>
              <Text
                numberOfLines={1}
                style={[
                  typography.subtitle,
                  {
                    color: colors.text,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('dream_team_home_title')}
              </Text>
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
                {t('dream_team_title', { gw: currentGameweek })} •{' '}
                {t('dream_team_sub')}
              </Text>
            </View>
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={18}
              color={colors.textMuted}
            />
          </View>
        </ScalePressable>
      </View>

      {/* My Watchlist */}
      <View style={styles.sectionBlock}>
        <SectionHeader
          title={t('my_watchlist')}
          subtitle={t('watchlist_sub')}
          icon="star-outline"
          rightAction={
            <ScalePressable
              onPress={() => navigation.navigate('Price Changes')}
              haptic="selection"
              scaleTo={0.95}
            >
              <View
                style={[
                  styles.seeMorePill,
                  {
                    backgroundColor: colors.primarySoft,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Ionicons name="add" size={13} color={colors.primary} />
                <Text style={[typography.micro, { color: colors.primary }]}>
                  {t('add_target')}
                </Text>
              </View>
            </ScalePressable>
          }
        />

        <View
          style={[
            styles.pulseCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          {watchlistItems.length === 0 ? (
            <View style={styles.watchlistEmptyRow}>
              <Ionicons name="star-outline" size={20} color={colors.textMuted} />
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.textSecondary,
                    flex: 1,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('watchlist_empty_hint')}
              </Text>
            </View>
          ) : (
            watchlistItems.map(
              (
                { player, teamShortName, position, nextGwXP, priceInfo },
                idx
              ) => {
                const isLast = idx === watchlistItems.length - 1;
                const isRise = priceInfo.direction === 'rise';
                const priceColor = isRise ? colors.priceRise : colors.priceFall;
                const priceSoft = isRise
                  ? colors.priceRiseSoft
                  : colors.priceFallSoft;
                const hasFlag =
                  (player.status && player.status !== 'a') ||
                  (player.chance_of_playing_next_round != null &&
                    player.chance_of_playing_next_round < 100);

                return (
                  <ScalePressable
                    key={player.id}
                    onPress={() =>
                      navigation.navigate('PlayerInfo', {
                        playerId: player.id,
                        playerName: player.web_name,
                      })
                    }
                    haptic="selection"
                    scaleTo={0.985}
                  >
                    <View
                      style={[
                        styles.pulseRow,
                        !isLast && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.hairline,
                        },
                      ]}
                    >
                      <View style={styles.pulseIdentity}>
                        <View style={styles.watchlistNameRow}>
                          <Text
                            numberOfLines={1}
                            style={[
                              typography.bodySemibold,
                              { color: colors.text, writingDirection: 'ltr' },
                            ]}
                          >
                            {player.web_name}
                          </Text>
                          {hasFlag ? (
                            <AvailabilityFlag
                              status={player.status}
                              chance={player.chance_of_playing_next_round}
                              compact
                            />
                          ) : null}
                        </View>
                        <View style={styles.pulseMeta}>
                          <Text
                            style={[
                              typography.caption,
                              {
                                color: colors.textSecondary,
                                writingDirection: 'ltr',
                              },
                            ]}
                          >
                            {teamShortName}
                          </Text>
                          <PositionBadge position={position} compact />
                          <Text
                            style={[
                              typography.captionMedium,
                              TabularNums,
                              { color: colors.textSecondary },
                            ]}
                          >
                            £{((player.now_cost || 0) / 10).toFixed(1)}m
                          </Text>
                        </View>
                      </View>

                      <View style={styles.watchlistMetricsRow}>
                        <View
                          style={[
                            styles.watchBadge,
                            {
                              backgroundColor: colors.primarySoft,
                              borderRadius: radii.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              TabularNums,
                              { color: colors.primary },
                            ]}
                          >
                            {nextGwXP.toFixed(1)} xP
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.watchBadge,
                            {
                              backgroundColor: priceSoft,
                              borderRadius: radii.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              TabularNums,
                              { color: priceColor },
                            ]}
                          >
                            {isRise ? '↑' : '↓'} {priceInfo.targetPercent}%
                          </Text>
                        </View>

                        <Pressable
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            removeFromWatchlist(player.id);
                          }}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel="Remove from watchlist"
                          style={styles.watchRemoveBtn}
                        >
                          <Ionicons
                            name="star"
                            size={16}
                            color={colors.warning}
                          />
                        </Pressable>
                      </View>
                    </View>
                  </ScalePressable>
                );
              }
            )
          )}
        </View>
      </View>

      {/* Top 5 Most Transferred In */}
      {renderTransferPulseCard({
        kind: 'in',
        title: t('top_transferred_in'),
        subtitle: t('top_transferred_in_sub'),
        list: topTransferredIn,
        initialTab: 'rises',
      })}

      {/* Top 5 Most Transferred Out */}
      {renderTransferPulseCard({
        kind: 'out',
        title: t('top_transferred_out'),
        subtitle: t('top_transferred_out_sub'),
        list: topTransferredOut,
        initialTab: 'falls',
      })}

      {/* Top Performers */}
      <View style={styles.performersSection}>
        <View style={styles.sectionHeaderPad}>
          <SectionHeader
            title={t('top_performers')}
            subtitle={t('top_performers_sub')}
            icon="trophy-outline"
          />
        </View>

        {isLoading && players.length === 0 ? (
          <SkeletonList count={3} />
        ) : (
          topPerformers.map((player) => (
            <PlayerCardStats
              key={player.id}
              player={player}
              name={player.web_name}
              team={getTeamShortName(player.team)}
              position={getPositionName(player.element_type)}
              price={player.now_cost}
              points={player.total_points}
              form={player.form}
              showPhoto
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 32,
    gap: 16,
  },
  heroCard: {
    marginHorizontal: 16,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  gwPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  heroBody: {
    gap: 4,
  },
  heroTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionBlock: {
    paddingHorizontal: 16,
    gap: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTileWrap: {
    width: '48.5%',
    flexGrow: 1,
  },
  quickTile: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  quickIconBadge: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTextWrap: {
    gap: 2,
  },
  dreamBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  dreamIconBox: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dreamTextWrap: {
    flex: 1,
    gap: 2,
  },
  watchlistEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  watchlistNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  watchlistMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  watchBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  watchRemoveBtn: {
    padding: 3,
  },
  performersSection: {
    gap: 8,
  },
  sectionHeaderPad: {
    paddingHorizontal: 16,
  },
  seeMorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pulseCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pulseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  rankBadge: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseIdentity: {
    flex: 1,
    gap: 2,
  },
  pulseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pulseMetrics: {
    alignItems: 'flex-end',
    gap: 2,
  },
});

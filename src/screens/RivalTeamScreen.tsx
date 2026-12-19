import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import {
  fetchLiveEventElements,
  fetchRivalInspectorData,
} from '../api/fpl';
import { TeamPitch, type TeamPitchPlayer } from '../components/TeamPitch';
import {
  BottomSheetModal,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { formatRank } from '../utils/fplUtils';
import {
  buildLivePointsMap,
  buildRivalTransferHistory,
  calculateLiveManagerScore,
  computeSquadDifferentials,
  type DifferentialPlayerItem,
  type GwTransferLogEntry,
} from '../utils/leagueUtils';

export default function RivalTeamScreen({ navigation, route }: any) {
  const { rivalId, teamName = '', managerName = '', gameweek } =
    route.params || {};
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    players,
    teams,
    teamId,
    userTeam,
    currentGameweek,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const activeGw = Math.max(1, gameweek || currentGameweek || 1);

  const [picksData, setPicksData] = useState<any | null>(null);
  const [historyData, setHistoryData] = useState<any | null>(null);
  const [transfersData, setTransfersData] = useState<any[]>([]);
  const [liveData, setLiveData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyModalVisible, setHistoryModalVisible] = useState(false);

  const loadRival = useCallback(async () => {
    if (!rivalId) return;
    setLoading(true);
    try {
      const [inspector, live] = await Promise.all([
        fetchRivalInspectorData(rivalId, activeGw),
        fetchLiveEventElements(activeGw).catch(() => null),
      ]);
      setPicksData(inspector.picks);
      setHistoryData(inspector.history);
      setTransfersData(inspector.transfers);
      setLiveData(live);
    } catch (err) {
      console.error('Error loading rival inspector:', err);
    } finally {
      setLoading(false);
    }
  }, [rivalId, activeGw]);

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId && !userTeam?.picks?.length) {
      fetchUserTeam(activeGw);
    }
  }, [teamId, userTeam?.picks?.length, activeGw, fetchUserTeam]);

  useEffect(() => {
    loadRival();
  }, [loadRival]);

  const playersById = useMemo(() => {
    const map = new Map<number, any>();
    for (const p of players) map.set(Number(p.id), p);
    return map;
  }, [players]);

  const teamsById = useMemo(() => {
    const map = new Map<number, any>();
    for (const tm of teams) map.set(Number(tm.id), tm);
    return map;
  }, [teams]);

  const livePointsMap = useMemo(() => buildLivePointsMap(liveData), [liveData]);

  const liveScore = useMemo(() => {
    if (!picksData) return null;
    return calculateLiveManagerScore(picksData, livePointsMap);
  }, [picksData, livePointsMap]);

  const pitchGroups = useMemo(() => {
    const groups: {
      goalkeepers: TeamPitchPlayer[];
      defenders: TeamPitchPlayer[];
      midfielders: TeamPitchPlayer[];
      forwards: TeamPitchPlayer[];
      bench: TeamPitchPlayer[];
    } = {
      goalkeepers: [],
      defenders: [],
      midfielders: [],
      forwards: [],
      bench: [],
    };

    if (!picksData?.picks?.length || !playersById.size) return groups;

    for (const pick of picksData.picks) {
      const raw = playersById.get(Number(pick.element));
      if (!raw) continue;
      const team = teamsById.get(Number(raw.team));
      const liveStats = livePointsMap.get(Number(pick.element));
      const baseGwPts = liveStats ? liveStats.points : Number(raw.event_points ?? 0);
      const isBenched = Number(pick.multiplier ?? 0) === 0;
      const displayPts = isBenched ? baseGwPts : baseGwPts * Number(pick.multiplier || 1);

      const node: TeamPitchPlayer = {
        ...raw,
        team_short_name: team?.short_name || '',
        position: ['GK', 'DEF', 'MID', 'FWD'][Number(raw.element_type) - 1] || 'MID',
        isBenched,
        isBenchGoalkeeper: Number(pick.position) === 12,
        is_captain: Boolean(pick.is_captain),
        is_vice_captain: Boolean(pick.is_vice_captain),
        event_points: displayPts,
      };

      if (isBenched) {
        groups.bench.push(node);
      } else if (raw.element_type === 1) {
        groups.goalkeepers.push(node);
      } else if (raw.element_type === 2) {
        groups.defenders.push(node);
      } else if (raw.element_type === 3) {
        groups.midfielders.push(node);
      } else {
        groups.forwards.push(node);
      }
    }

    return groups;
  }, [picksData, playersById, teamsById, livePointsMap]);

  const differentials = useMemo(() => {
    if (!teamId || !userTeam?.picks?.length || !picksData?.picks?.length) {
      return null;
    }
    return computeSquadDifferentials({
      myPicks: userTeam.picks,
      rivalPicks: picksData.picks,
      playersById,
      teamsById,
      livePointsMap,
    });
  }, [teamId, userTeam?.picks, picksData?.picks, playersById, teamsById, livePointsMap]);

  const transferSummary = useMemo(
    () =>
      buildRivalTransferHistory({
        currentGw: activeGw,
        history: historyData,
        transfers: transfersData,
        playersById,
        teamsById,
        currentEntryHistory: picksData?.entry_history,
        currentActiveChip: picksData?.active_chip ?? null,
      }),
    [
      activeGw,
      historyData,
      transfersData,
      playersById,
      teamsById,
      picksData?.entry_history,
      picksData?.active_chip,
    ]
  );

  const chipLabel = (chipName?: string | null): string | null => {
    const normalized = String(chipName || '').toLowerCase();
    if (normalized === 'wildcard') return t('chip_wildcard');
    if (normalized === 'freehit') return t('chip_freehit');
    if (normalized === 'bboost') return t('chip_bboost');
    if (normalized === '3xc') return t('chip_3xc');
    return null;
  };

  const activeChipText = chipLabel(picksData?.active_chip);
  const gwTransfersCount = transferSummary.currentGwSummary.transferCount;
  const gwHitCost = transferSummary.currentGwSummary.hitCost;
  const gwPoints = liveData && liveScore
    ? liveScore.liveGwPoints
    : Number(picksData?.entry_history?.points ?? 0);
  const overallRank = Number(picksData?.entry_history?.overall_rank ?? 0);
  const totalPoints = Number(picksData?.entry_history?.total_points ?? 0);

  const renderCostStatusBadge = (entry: GwTransferLogEntry) => {
    if (entry.costStatus === 'wildcard') {
      return (
        <View style={[styles.badgePill, { backgroundColor: colors.chipSoft, borderRadius: radii.pill }]}>
          <Text style={[typography.micro, { color: colors.chip }]}>{t('chip_wildcard')}</Text>
        </View>
      );
    }
    if (entry.costStatus === 'freehit') {
      return (
        <View style={[styles.badgePill, { backgroundColor: colors.chipSoft, borderRadius: radii.pill }]}>
          <Text style={[typography.micro, { color: colors.chip }]}>{t('chip_freehit')}</Text>
        </View>
      );
    }
    if (entry.hitCost > 0) {
      return (
        <View style={[styles.badgePill, { backgroundColor: colors.dangerSoft, borderRadius: radii.pill }]}>
          <Text style={[typography.micro, TabularNums, { color: colors.danger }]}>
            {t('hit_pts_badge', { cost: entry.hitCost })}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.badgePill, { backgroundColor: colors.successSoft, borderRadius: radii.pill }]}>
        <Text style={[typography.micro, { color: colors.success }]}>{t('cost_free')}</Text>
      </View>
    );
  };

  const renderSwapRow = (
    swap: GwTransferLogEntry['swaps'][number],
    idx: number
  ) => (
    <View
      key={`${swap.elementOut}-${swap.elementIn}-${idx}`}
      style={[
        styles.swapRow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.hairline,
          borderRadius: radii.md,
        },
      ]}
    >
      <View style={styles.swapSide}>
        <View style={styles.swapDirRow}>
          <Ionicons name="arrow-up-circle" size={14} color={colors.transferOut} />
          <Text style={[typography.micro, { color: colors.transferOut }]}>
            {t('out_label')}
          </Text>
        </View>
        <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
          {swap.outName}
        </Text>
        <Text style={[typography.caption, TabularNums, { color: colors.textSecondary }]}>
          {swap.outTeam} · £{(swap.outCost / 10).toFixed(1)}m
        </Text>
      </View>

      <Ionicons
        name={isRTL ? 'arrow-back' : 'arrow-forward'}
        size={16}
        color={colors.textMuted}
      />

      <View style={[styles.swapSide, { alignItems: 'flex-end' }]}>
        <View style={styles.swapDirRow}>
          <Ionicons name="arrow-down-circle" size={14} color={colors.transferIn} />
          <Text style={[typography.micro, { color: colors.transferIn }]}>
            {t('in_label')}
          </Text>
        </View>
        <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
          {swap.inName}
        </Text>
        <Text style={[typography.caption, TabularNums, { color: colors.textSecondary }]}>
          {swap.inTeam} · £{(swap.inCost / 10).toFixed(1)}m
        </Text>
      </View>
    </View>
  );

  const renderDifferentialGroup = (
    title: string,
    items: DifferentialPlayerItem[],
    accentColor: string,
    softColor: string
  ) => (
    <View
      style={[
        styles.diffCard,
        shadows.sm,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.lg,
        },
      ]}
    >
      <View style={styles.diffHeader}>
        <Text style={[typography.subtitle, { color: colors.text }]}>{title}</Text>
        <View style={[styles.badgePill, { backgroundColor: softColor, borderRadius: radii.pill }]}>
          <Text style={[typography.micro, TabularNums, { color: accentColor }]}>
            {items.length}
          </Text>
        </View>
      </View>

      {items.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {t('no_differentials')}
        </Text>
      ) : (
        items.map((item, idx) => (
          <ScalePressable
            key={item.id}
            onPress={() =>
              navigation.navigate('PlayerInfo', {
                playerId: item.id,
                playerName: item.web_name,
              })
            }
            haptic="selection"
          >
            <View
              style={[
                styles.diffRow,
                idx < items.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <View style={styles.diffLeft}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  {item.web_name}
                </Text>
                <View style={styles.diffMeta}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {item.team_short_name}
                  </Text>
                  <PositionBadge position={item.position} />
                  {item.is_captain ? (
                    <View
                      style={[
                        styles.capMini,
                        { backgroundColor: colors.captain, borderRadius: radii.xs },
                      ]}
                    >
                      <Text style={[typography.micro, { color: colors.captainText }]}>
                        C
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <View style={styles.diffRight}>
                <Text style={[typography.captionMedium, TabularNums, { color: colors.text }]}>
                  £{(item.now_cost / 10).toFixed(1)}m
                </Text>
                <Text style={[typography.captionMedium, TabularNums, { color: accentColor }]}>
                  {item.points} {t('pts_short')}
                </Text>
              </View>
            </View>
          </ScalePressable>
        ))
      )}
    </View>
  );

  if (loading && !picksData) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 14 }]}>
        <SkeletonList count={6} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={loadRival}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {/* Header Summary Card */}
      <View style={styles.sectionPad}>
        <View
          style={[
            styles.summaryCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <View style={styles.summaryTopRow}>
            <View style={styles.titleCol}>
              <Text numberOfLines={1} style={[typography.h2, { color: colors.text }]}>
                {teamName || t('rival_inspector')}
              </Text>
              <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
                {managerName}
              </Text>
            </View>

            <View
              style={[
                styles.gwPill,
                { backgroundColor: colors.primarySoft, borderRadius: radii.pill },
              ]}
            >
              <Text style={[typography.micro, TabularNums, { color: colors.primary }]}>
                {t('gw_short', { gw: activeGw })}
              </Text>
            </View>
          </View>

          {activeChipText && (
            <View
              style={[
                styles.chipBanner,
                { backgroundColor: colors.chipSoft, borderRadius: radii.md },
              ]}
            >
              <Ionicons name="flash" size={14} color={colors.chip} />
              <Text style={[typography.captionMedium, { color: colors.chip }]}>
                {t('active_chip_label')}: {activeChipText}
              </Text>
            </View>
          )}

          <View style={[styles.kpiRow, { borderTopColor: colors.hairline }]}>
            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('points')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.primary }]}>
                {gwPoints}
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('overall')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {overallRank > 0 ? formatRank(overallRank) : '—'}
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('col_total')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {totalPoints}
              </Text>
            </View>
          </View>

          {/* Tappable Transfers & Hits Pill */}
          <ScalePressable
            onPress={() => setHistoryModalVisible(true)}
            haptic="selection"
            scaleTo={0.985}
          >
            <View
              style={[
                styles.transfersPill,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: gwHitCost > 0 ? colors.danger : colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <View style={styles.transfersPillLeft}>
                <Ionicons
                  name="swap-horizontal"
                  size={16}
                  color={gwHitCost > 0 ? colors.danger : colors.primary}
                />
                <Text
                  style={[
                    typography.bodySemibold,
                    TabularNums,
                    { color: colors.text },
                  ]}
                >
                  {gwTransfersCount === 1
                    ? t('transfer_single_label')
                    : t('transfers_count_label', { count: gwTransfersCount })}
                </Text>
                {gwHitCost > 0 && (
                  <View
                    style={[
                      styles.hitBadge,
                      { backgroundColor: colors.dangerSoft, borderRadius: radii.pill },
                    ]}
                  >
                    <Text
                      style={[
                        typography.micro,
                        TabularNums,
                        { color: colors.danger },
                      ]}
                    >
                      {t('hit_pts_badge', { cost: gwHitCost })}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.transfersPillRight}>
                <Text style={[typography.captionMedium, { color: colors.primary }]}>
                  {t('tap_for_history')}
                </Text>
                <Ionicons
                  name={isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={16}
                  color={colors.primary}
                />
              </View>
            </View>
          </ScalePressable>
        </View>
      </View>

      {/* Rival Pitch */}
      {picksData?.picks?.length ? (
        <TeamPitch
          goalkeepers={pitchGroups.goalkeepers}
          defenders={pitchGroups.defenders}
          midfielders={pitchGroups.midfielders}
          forwards={pitchGroups.forwards}
          bench={pitchGroups.bench}
          showBench
          onPlayerPress={(player) =>
            navigation.navigate('PlayerInfo', {
              playerId: player.id,
              playerName: player.web_name,
            })
          }
        />
      ) : null}

      {/* Squad Differentials */}
      <View style={styles.sectionPad}>
        <SectionHeader
          title={t('differentials_title')}
          subtitle={
            differentials
              ? t('shared_players_count', { count: differentials.sharedCount })
              : undefined
          }
          icon="git-compare-outline"
        />

        {!teamId || !differentials ? (
          <View
            style={[
              styles.infoBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {t('connect_team_differentials')}
            </Text>
          </View>
        ) : (
          <View style={styles.diffStack}>
            {renderDifferentialGroup(
              t('your_differentials'),
              differentials.myDifferentials,
              colors.success,
              colors.successSoft
            )}
            {renderDifferentialGroup(
              t('rival_differentials'),
              differentials.rivalDifferentials,
              colors.danger,
              colors.dangerSoft
            )}
          </View>
        )}
      </View>

      {/* Interactive Transfer & Hits History Bottom Sheet */}
      <BottomSheetModal
        visible={historyModalVisible}
        onClose={() => setHistoryModalVisible(false)}
        title={t('transfer_history_title')}
        subtitle={`${teamName} · ${managerName}`}
      >
        <ScrollView
          style={styles.modalScroll}
          contentContainerStyle={styles.modalScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Season Totals */}
          <View
            style={[
              styles.seasonSummaryCard,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.seasonCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('total_transfers_made')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {transferSummary.seasonTotalTransfers}
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.seasonCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('total_hits_deducted')}
              </Text>
              <Text
                style={[
                  typography.statValue,
                  TabularNums,
                  {
                    color:
                      transferSummary.seasonTotalHitCost > 0
                        ? colors.danger
                        : colors.text,
                  },
                ]}
              >
                {transferSummary.seasonTotalHitCost > 0
                  ? `-${transferSummary.seasonTotalHitCost}`
                  : '0'}
              </Text>
            </View>
          </View>

          {/* Current GW Transfers */}
          <View style={styles.logBlock}>
            <View style={styles.logHeaderRow}>
              <Text style={[typography.subtitle, { color: colors.text }]}>
                {t('current_gw_transfers', { gw: activeGw })}
              </Text>
              {renderCostStatusBadge(transferSummary.currentGwSummary)}
            </View>

            {transferSummary.currentGwSummary.swaps.length === 0 ? (
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {t('no_transfers_gw', { gw: activeGw })}
              </Text>
            ) : (
              <View style={styles.swapsList}>
                {transferSummary.currentGwSummary.swaps.map(renderSwapRow)}
              </View>
            )}
          </View>

          {/* Previous Gameweeks Transfer Log */}
          {transferSummary.previousGwLogs.length > 0 && (
            <View style={styles.logBlock}>
              <Text style={[typography.subtitle, { color: colors.text }]}>
                {t('previous_gws_log')}
              </Text>

              {transferSummary.previousGwLogs.map((gwLog) => (
                <View
                  key={gwLog.event}
                  style={[
                    styles.prevGwCard,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.hairline,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.logHeaderRow}>
                    <View style={styles.prevGwLeft}>
                      <View
                        style={[
                          styles.gwMiniPill,
                          { backgroundColor: colors.primarySoft, borderRadius: radii.sm },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            TabularNums,
                            { color: colors.primary },
                          ]}
                        >
                          {t('gw_short', { gw: gwLog.event })}
                        </Text>
                      </View>
                      <Text
                        style={[
                          typography.captionMedium,
                          TabularNums,
                          { color: colors.text },
                        ]}
                      >
                        {gwLog.transferCount === 1
                          ? t('transfer_single_label')
                          : t('transfers_count_label', { count: gwLog.transferCount })}
                      </Text>
                    </View>

                    {renderCostStatusBadge(gwLog)}
                  </View>

                  {gwLog.swaps.length > 0 && (
                    <View style={styles.swapsList}>
                      {gwLog.swaps.map(renderSwapRow)}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </BottomSheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 36,
    gap: 14,
  },
  sectionPad: {
    paddingHorizontal: 16,
    gap: 10,
  },
  summaryCard: {
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  gwPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  transfersPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 8,
  },
  transfersPillLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  transfersPillRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hitBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  diffStack: {
    gap: 10,
  },
  diffCard: {
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  diffHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 8,
  },
  diffLeft: {
    flex: 1,
    gap: 3,
  },
  diffMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  capMini: {
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  diffRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  infoBox: {
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalScroll: {
    maxHeight: 460,
  },
  modalScrollContent: {
    gap: 14,
    paddingBottom: 12,
  },
  seasonSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  seasonCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  logBlock: {
    gap: 8,
  },
  logHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  prevGwCard: {
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  prevGwLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gwMiniPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  swapsList: {
    gap: 6,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  swapSide: {
    flex: 1,
    gap: 2,
  },
  swapDirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});

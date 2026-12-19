import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FontFamilies, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import {
  fetchClassicLeagueStandings,
  fetchEventStatus,
  fetchH2HLeagueMatches,
  fetchH2HLeagueStandings,
  fetchLiveEventElements,
  fetchTeamPicks,
} from '../api/fpl';
import PlayerImage from '../components/PlayerImage';
import {
  PositionBadge,
  ScalePressable,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  buildLivePointsMap,
  calculateLiveManagerScore,
  computeLeagueEffectiveOwnership,
  filterLeagueEoRows,
  recalculateLiveClassicStandings,
  runInBatches,
  shouldDefaultToLiveStandings,
  type LeagueEoFilter,
  type LiveManagerScoreResult,
  type StandingsRowRaw,
} from '../utils/leagueUtils';
import { buildLiveMatchdayMap } from '../utils/liveMatchdayEngine';

type ClassicViewMode = 'live' | 'official' | 'eo';
type H2HViewMode = 'standings' | 'matchups';

const MAX_LIVE_ENTRIES = 25;

export default function LeagueDetailsScreen({ navigation, route }: any) {
  const { leagueId, leagueType = 'classic' } = route.params || {};
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    teamId,
    events,
    currentGameweek,
    players,
    teams,
    fixtures,
    userTeam,
    fetchUserTeam,
  } = useFPLStore();

  const isH2H = leagueType === 'h2h';
  const defaultClassicMode: ClassicViewMode = useMemo(
    () => (shouldDefaultToLiveStandings(events, currentGameweek) ? 'live' : 'official'),
    [events, currentGameweek]
  );

  const [classicMode, setClassicMode] = useState<ClassicViewMode>(defaultClassicMode);
  const [eoFilter, setEoFilter] = useState<LeagueEoFilter>('all');
  const [h2hMode, setH2HMode] = useState<H2HViewMode>('standings');
  const [matchupGw, setMatchupGw] = useState<number>(Math.max(1, currentGameweek || 1));

  const [rows, setRows] = useState<StandingsRowRaw[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [liveCalculating, setLiveCalculating] = useState(false);
  const [liveScoresMap, setLiveScoresMap] = useState<Map<number, LiveManagerScoreResult>>(
    () => new Map()
  );
  const [eoRevision, setEoRevision] = useState(0);
  const liveCacheRef = useRef<Map<string, LiveManagerScoreResult>>(new Map());
  const picksCacheRef = useRef<Map<string, any>>(new Map());

  useEffect(() => {
    if (teamId && !userTeam && currentGameweek > 0) {
      fetchUserTeam(currentGameweek);
    }
  }, [teamId, userTeam, currentGameweek, fetchUserTeam]);

  useEffect(() => {
    setClassicMode(defaultClassicMode);
  }, [defaultClassicMode]);

  useEffect(() => {
    setMatchupGw(Math.max(1, currentGameweek || 1));
  }, [currentGameweek]);

  const loadStandings = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!leagueId) return;
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const res = isH2H
          ? await fetchH2HLeagueStandings(leagueId, pageNum)
          : await fetchClassicLeagueStandings(leagueId, pageNum);
        const results: StandingsRowRaw[] = Array.isArray(res?.standings?.results)
          ? res.standings.results
          : [];
        setHasNext(Boolean(res?.standings?.has_next));
        setPage(pageNum);
        setRows((prev) => (append ? [...prev, ...results] : results));
      } catch (err) {
        console.error('Failed loading league standings:', err);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [leagueId, isH2H]
  );

  useEffect(() => {
    loadStandings(1, false);
  }, [loadStandings]);

  useEffect(() => {
    if (!isH2H || h2hMode !== 'matchups' || !leagueId) return;

    let cancelled = false;
    setLoading(true);
    fetchH2HLeagueMatches(leagueId, 1, matchupGw)
      .then((res) => {
        if (!cancelled) {
          setMatches(Array.isArray(res?.results) ? res.results : []);
        }
      })
      .catch((err) => console.error('Failed loading H2H matchups:', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isH2H, h2hMode, leagueId, matchupGw]);

  useEffect(() => {
    if (
      isH2H ||
      (classicMode !== 'live' && classicMode !== 'eo') ||
      rows.length === 0 ||
      !currentGameweek
    ) {
      return;
    }

    let cancelled = false;
    const topSlice = rows.slice(0, MAX_LIVE_ENTRIES);

    const runLive = async () => {
      setLiveCalculating(true);
      try {
        const [liveData, eventStatus] = await Promise.all([
          fetchLiveEventElements(currentGameweek),
          fetchEventStatus().catch(() => null),
        ]);
        const livePointsMap = buildLivePointsMap(liveData);
        const playersById = new Map<number, any>();
        for (const p of players) playersById.set(Number(p.id), p);
        const gwFixtures = (fixtures || []).filter(
          (f: any) => Number(f?.event) === Number(currentGameweek)
        );
        const liveMatchdayMap = buildLiveMatchdayMap(
          liveData,
          gwFixtures,
          playersById,
          eventStatus,
          currentGameweek
        );

        const missing = topSlice.filter(
          (r) => !picksCacheRef.current.has(`${currentGameweek}:${r.entry}`)
        );

        if (missing.length > 0) {
          await runInBatches(missing, 5, async (entryRow) => {
            const cacheKey = `${currentGameweek}:${entryRow.entry}`;
            const picksRes = await fetchTeamPicks(entryRow.entry, currentGameweek);
            picksCacheRef.current.set(cacheKey, picksRes);
            const score = calculateLiveManagerScore(picksRes, livePointsMap, {
              playersById,
              gwFixtures,
              liveMatchdayMap,
            });
            liveCacheRef.current.set(cacheKey, score);
            return score;
          });
        } else {
          // Ensure live scores are computed if picks were cached earlier
          for (const entryRow of topSlice) {
            const cacheKey = `${currentGameweek}:${entryRow.entry}`;
            if (!liveCacheRef.current.has(cacheKey)) {
              const picksRes = picksCacheRef.current.get(cacheKey);
              if (picksRes) {
                const score = calculateLiveManagerScore(picksRes, livePointsMap, {
                  playersById,
                  gwFixtures,
                  liveMatchdayMap,
                });
                liveCacheRef.current.set(cacheKey, score);
              }
            }
          }
        }

        if (!cancelled) {
          const nextMap = new Map<number, LiveManagerScoreResult>();
          for (const entryRow of topSlice) {
            const cached = liveCacheRef.current.get(
              `${currentGameweek}:${entryRow.entry}`
            );
            if (cached) {
              nextMap.set(Number(entryRow.entry), cached);
            }
          }
          setLiveScoresMap(nextMap);
          setEoRevision((v) => v + 1);
        }
      } catch (err) {
        console.error('Live recalculation error:', err);
      } finally {
        if (!cancelled) setLiveCalculating(false);
      }
    };

    runLive();

    return () => {
      cancelled = true;
    };
  }, [isH2H, classicMode, rows, currentGameweek, players, fixtures]);

  const displayClassicRows = useMemo(() => {
    if (isH2H || classicMode === 'eo') return [];
    return recalculateLiveClassicStandings(rows, liveScoresMap, classicMode);
  }, [isH2H, rows, liveScoresMap, classicMode]);

  const eoSampledPicks = useMemo(() => {
    if (isH2H || !currentGameweek || rows.length === 0) return [];
    const list: any[] = [];
    for (const r of rows.slice(0, MAX_LIVE_ENTRIES)) {
      const picksData = picksCacheRef.current.get(`${currentGameweek}:${r.entry}`);
      if (picksData?.picks) list.push(picksData);
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isH2H, rows, currentGameweek, eoRevision]);

  const myResolvedPicks = useMemo(() => {
    if (Array.isArray(userTeam?.picks) && userTeam.picks.length > 0) {
      return userTeam.picks;
    }
    if (teamId && currentGameweek) {
      return picksCacheRef.current.get(`${currentGameweek}:${teamId}`)?.picks ?? null;
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userTeam, teamId, currentGameweek, eoRevision]);

  const eoData = useMemo(() => {
    if (isH2H || classicMode !== 'eo' || eoSampledPicks.length === 0) {
      return { allRows: [], filteredRows: [] };
    }
    const playersById = new Map<number, any>();
    for (const p of players) playersById.set(Number(p.id), p);
    const teamsById = new Map<number, any>();
    for (const tm of teams) teamsById.set(Number(tm.id), tm);

    const allRows = computeLeagueEffectiveOwnership({
      managerPicksList: eoSampledPicks,
      myPicks: myResolvedPicks,
      playersById,
      teamsById,
    });
    const myOwnedIds = new Set<number>(
      (Array.isArray(myResolvedPicks) ? myResolvedPicks : []).map((p: any) =>
        Number(p?.element)
      )
    );
    return {
      allRows,
      filteredRows: filterLeagueEoRows(allRows, eoFilter, myOwnedIds),
    };
  }, [isH2H, classicMode, eoSampledPicks, myResolvedPicks, players, teams, eoFilter]);

  const classicOptions: SegmentedOption<ClassicViewMode>[] = useMemo(
    () => [
      { value: 'live', label: t('live_provisional'), icon: 'pulse-outline' },
      { value: 'official', label: t('official_fpl'), icon: 'checkmark-circle-outline' },
      { value: 'eo', label: t('league_eo_tab'), icon: 'pie-chart-outline' },
    ],
    [t]
  );

  const h2hOptions: SegmentedOption<H2HViewMode>[] = useMemo(
    () => [
      { value: 'standings', label: t('standings_tab'), icon: 'podium-outline' },
      { value: 'matchups', label: t('gw_matchups_tab'), icon: 'git-compare-outline' },
    ],
    [t]
  );

  const renderRankDelta = (delta: number) => {
    if (delta > 0) {
      return (
        <View style={styles.deltaInline}>
          <Ionicons name="caret-up" size={11} color={colors.success} />
          <Text style={[typography.micro, TabularNums, { color: colors.success }]}>
            {delta}
          </Text>
        </View>
      );
    }
    if (delta < 0) {
      return (
        <View style={styles.deltaInline}>
          <Ionicons name="caret-down" size={11} color={colors.danger} />
          <Text style={[typography.micro, TabularNums, { color: colors.danger }]}>
            {Math.abs(delta)}
          </Text>
        </View>
      );
    }
    return (
      <Text style={[typography.micro, TabularNums, { color: colors.textMuted }]}>
        –
      </Text>
    );
  };

  const openRival = (entryId: number, entryName: string, playerName: string) => {
    navigation.navigate('RivalTeam', {
      rivalId: entryId,
      teamName: entryName,
      managerName: playerName,
      gameweek: isH2H && h2hMode === 'matchups' ? matchupGw : currentGameweek,
    });
  };

  const renderClassicView = () => (
    <>
      <View style={styles.topControls}>
        <SegmentedControl
          options={classicOptions}
          value={classicMode}
          onChange={setClassicMode}
        />

        {classicMode === 'live' && (
          <View
            style={[
              styles.liveBanner,
              {
                backgroundColor: colors.liveSoft,
                borderColor: colors.live,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.liveBannerLeft}>
              <View style={[styles.liveDot, { backgroundColor: colors.live }]} />
              <Text style={[typography.micro, { color: colors.live }]}>
                {t('live')}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  typography.caption,
                  { color: colors.text, flexShrink: 1 },
                ]}
              >
                {liveCalculating ? t('calculating_live') : t('live_provisional_note')}
              </Text>
            </View>
            {liveCalculating ? (
              <ActivityIndicator size="small" color={colors.live} />
            ) : null}
          </View>
        )}

        {classicMode === 'eo' && (
          <View style={styles.eoFilterWrap}>
            <View style={styles.eoChipsRow}>
              {(
                [
                  { key: 'all', labelKey: 'eo_filter_all' },
                  { key: 'threats', labelKey: 'eo_filter_threats' },
                  { key: 'differentials', labelKey: 'eo_filter_diffs' },
                ] as const
              ).map((chip) => {
                const isActive = eoFilter === chip.key;
                return (
                  <ScalePressable
                    key={chip.key}
                    onPress={() => setEoFilter(chip.key)}
                    haptic="selection"
                    scaleTo={0.95}
                    style={styles.eoChipFlex}
                  >
                    <View
                      style={[
                        styles.eoChip,
                        {
                          backgroundColor: isActive
                            ? colors.primary
                            : colors.surfaceSubtle,
                          borderColor: isActive
                            ? colors.primary
                            : colors.border,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.micro,
                          {
                            color: isActive
                              ? colors.primaryText
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {t(chip.labelKey)}
                      </Text>
                    </View>
                  </ScalePressable>
                );
              })}
            </View>

            <View
              style={[
                styles.eoInfoBanner,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Ionicons name="pie-chart-outline" size={14} color={colors.primary} />
              <Text
                numberOfLines={1}
                style={[
                  typography.caption,
                  { color: colors.textSecondary, flex: 1 },
                ]}
              >
                {liveCalculating && eoSampledPicks.length === 0
                  ? t('calculating_live')
                  : t('eo_sample_note', {
                      count: eoSampledPicks.length,
                      gw: currentGameweek,
                    })}
              </Text>
              {liveCalculating ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : null}
            </View>
          </View>
        )}
      </View>

      {classicMode === 'eo' ? (
        liveCalculating && eoSampledPicks.length === 0 ? (
          <SkeletonList count={6} />
        ) : (
          <View style={styles.eoList}>
            {eoData.filteredRows.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text
                  style={[typography.bodyMedium, { color: colors.textSecondary }]}
                >
                  {t('eo_empty_filter')}
                </Text>
              </View>
            ) : (
              eoData.filteredRows.map((item) => {
                const statusBadge =
                  item.userStatus === 'owned_captain'
                    ? {
                        label: t('eo_you_own_cap'),
                        bg: colors.captain,
                        text: colors.captainText,
                      }
                    : item.userStatus === 'owned'
                      ? {
                          label: t('eo_you_own'),
                          bg: colors.successSoft,
                          text: colors.success,
                        }
                      : item.userStatus === 'threat'
                        ? {
                            label: t('eo_threat_badge'),
                            bg: colors.dangerSoft,
                            text: colors.danger,
                          }
                        : null;

                return (
                  <ScalePressable
                    key={item.id}
                    onPress={() =>
                      navigation.navigate('PlayerInfo', {
                        playerId: item.id,
                        playerName: item.web_name,
                      })
                    }
                    haptic="selection"
                    scaleTo={0.985}
                  >
                    <View
                      style={[
                        styles.eoCard,
                        shadows.sm,
                        {
                          backgroundColor: colors.surface,
                          borderColor:
                            item.userStatus === 'threat'
                              ? colors.danger
                              : colors.border,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <PlayerImage image={item.code} width={34} height={42} />

                      <View style={styles.eoIdentity}>
                        <View style={styles.eoNameRow}>
                          <Text
                            numberOfLines={1}
                            style={[
                              typography.bodySemibold,
                              { color: colors.text, writingDirection: 'ltr' },
                            ]}
                          >
                            {item.web_name}
                          </Text>
                          <PositionBadge position={item.position} compact />
                          <Text
                            style={[
                              typography.micro,
                              {
                                color: colors.textSecondary,
                                writingDirection: 'ltr',
                              },
                            ]}
                          >
                            {item.team_short_name}
                          </Text>
                        </View>

                        {statusBadge ? (
                          <View
                            style={[
                              styles.eoStatusBadge,
                              {
                                backgroundColor: statusBadge.bg,
                                borderRadius: radii.xs,
                              },
                            ]}
                          >
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.eoStatusText,
                                { color: statusBadge.text },
                              ]}
                            >
                              {statusBadge.label}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.eoStatsGrid}>
                        <View style={styles.eoStatCol}>
                          <Text
                            style={[
                              styles.eoStatLabel,
                              { color: colors.textMuted },
                            ]}
                          >
                            {t('eo_col')}
                          </Text>
                          <Text
                            style={[
                              typography.captionMedium,
                              TabularNums,
                              {
                                color:
                                  item.effectiveOwnershipPct >= 100
                                    ? colors.danger
                                    : colors.primary,
                              },
                            ]}
                          >
                            {item.effectiveOwnershipPct.toFixed(0)}%
                          </Text>
                        </View>

                        <View style={styles.eoStatCol}>
                          <Text
                            style={[
                              styles.eoStatLabel,
                              { color: colors.textMuted },
                            ]}
                          >
                            {t('own_col')}
                          </Text>
                          <Text
                            style={[
                              typography.caption,
                              TabularNums,
                              { color: colors.text },
                            ]}
                          >
                            {item.ownershipPct.toFixed(0)}%
                          </Text>
                        </View>

                        <View style={styles.eoStatCol}>
                          <Text
                            style={[
                              styles.eoStatLabel,
                              { color: colors.textMuted },
                            ]}
                          >
                            {t('capt_col')}
                          </Text>
                          <Text
                            style={[
                              typography.caption,
                              TabularNums,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {item.captaincyPct.toFixed(0)}%
                          </Text>
                        </View>
                      </View>
                    </View>
                  </ScalePressable>
                );
              })
            )}
          </View>
        )
      ) : (
        <>
          {/* Column Header */}
      <View
        style={[
          styles.tableHeader,
          { borderBottomColor: colors.hairline },
        ]}
      >
        <Text style={[typography.statLabel, styles.colRank, { color: colors.textMuted }]}>
          {t('col_rank')}
        </Text>
        <Text style={[typography.statLabel, styles.colManager, { color: colors.textMuted }]}>
          {t('col_manager')}
        </Text>
        <Text style={[typography.statLabel, styles.colNum, { color: colors.textMuted }]}>
          {t('col_gw')}
        </Text>
        <Text style={[typography.statLabel, styles.colNum, { color: colors.textMuted }]}>
          {t('col_total')}
        </Text>
        <Text style={[typography.statLabel, styles.colGap, { color: colors.textMuted }]}>
          {t('col_gap')}
        </Text>
      </View>

      <View
        style={[
          styles.tableCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        {displayClassicRows.map((row, index) => {
          const isMe = Boolean(teamId && String(row.entry) === String(teamId));
          const isLast = index === displayClassicRows.length - 1;
          return (
            <ScalePressable
              key={`${row.entry}-${row.displayRank}`}
              onPress={() => openRival(row.entry, row.entry_name, row.player_name)}
              haptic="selection"
              scaleTo={0.99}
            >
              <View
                style={[
                  styles.tableRow,
                  isMe && { backgroundColor: colors.primarySoft },
                  !isLast && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.hairline,
                  },
                ]}
              >
                <View style={styles.colRank}>
                  <Text
                    style={[
                      typography.bodySemibold,
                      TabularNums,
                      { color: isMe ? colors.primary : colors.text },
                    ]}
                  >
                    {row.displayRank}
                  </Text>
                  {renderRankDelta(row.rankDelta)}
                </View>

                <View style={styles.colManager}>
                  <View style={styles.managerTitleRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        typography.bodySemibold,
                        { color: colors.text, flexShrink: 1 },
                      ]}
                    >
                      {row.entry_name}
                    </Text>
                    {isMe ? (
                      <View
                        style={[
                          styles.youBadge,
                          {
                            backgroundColor: colors.primary,
                            borderRadius: radii.sm,
                          },
                        ]}
                      >
                        <Text
                          style={[typography.micro, { color: colors.primaryText }]}
                        >
                          {t('you_badge')}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[typography.caption, { color: colors.textSecondary }]}
                  >
                    {row.player_name}
                  </Text>
                </View>

                <Text
                  style={[
                    typography.captionMedium,
                    TabularNums,
                    styles.colNum,
                    {
                      color: row.isLiveRecalculated
                        ? colors.live
                        : colors.textSecondary,
                    },
                  ]}
                >
                  {row.displayGwPoints}
                </Text>

                <Text
                  style={[
                    typography.bodySemibold,
                    TabularNums,
                    styles.colNum,
                    { color: colors.text },
                  ]}
                >
                  {row.displayTotal}
                </Text>

                <Text
                  style={[
                    typography.caption,
                    TabularNums,
                    styles.colGap,
                    {
                      color:
                        row.gapToLeader === 0 ? colors.success : colors.textMuted,
                    },
                  ]}
                >
                  {row.gapToLeader === 0 ? '—' : `-${row.gapToLeader}`}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
          </View>
        </>
      )}
    </>
  );

  const renderH2HView = () => (
    <>
      <View style={styles.topControls}>
        <SegmentedControl
          options={h2hOptions}
          value={h2hMode}
          onChange={setH2HMode}
        />
      </View>

      {h2hMode === 'standings' ? (
        <>
          <View
            style={[
              styles.tableHeader,
              { borderBottomColor: colors.hairline },
            ]}
          >
            <Text style={[typography.statLabel, styles.colRank, { color: colors.textMuted }]}>
              {t('col_rank')}
            </Text>
            <Text style={[typography.statLabel, styles.colManager, { color: colors.textMuted }]}>
              {t('col_manager')}
            </Text>
            <Text style={[typography.statLabel, styles.colWdl, { color: colors.textMuted }]}>
              {t('col_wdl')}
            </Text>
            <Text style={[typography.statLabel, styles.colNum, { color: colors.textMuted }]}>
              {t('col_pts')}
            </Text>
          </View>

          <View
            style={[
              styles.tableCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
              },
            ]}
          >
            {rows.map((row, index) => {
              const isMe = Boolean(teamId && String(row.entry) === String(teamId));
              const isLast = index === rows.length - 1;
              const rankDelta =
                row.last_rank > 0 && row.rank > 0 ? row.last_rank - row.rank : 0;

              return (
                <ScalePressable
                  key={`${row.entry}-${row.rank}`}
                  onPress={() => openRival(row.entry, row.entry_name, row.player_name)}
                  haptic="selection"
                  scaleTo={0.99}
                >
                  <View
                    style={[
                      styles.tableRow,
                      isMe && { backgroundColor: colors.primarySoft },
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <View style={styles.colRank}>
                      <Text
                        style={[
                          typography.bodySemibold,
                          TabularNums,
                          { color: isMe ? colors.primary : colors.text },
                        ]}
                      >
                        {row.rank}
                      </Text>
                      {renderRankDelta(rankDelta)}
                    </View>

                    <View style={styles.colManager}>
                      <Text
                        numberOfLines={1}
                        style={[typography.bodySemibold, { color: colors.text }]}
                      >
                        {row.entry_name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[typography.caption, { color: colors.textSecondary }]}
                      >
                        {row.player_name}
                      </Text>
                    </View>

                    <Text
                      style={[
                        typography.caption,
                        TabularNums,
                        styles.colWdl,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {row.matches_won ?? 0}-{row.matches_drawn ?? 0}-{row.matches_lost ?? 0}
                    </Text>

                    <Text
                      style={[
                        typography.bodySemibold,
                        TabularNums,
                        styles.colNum,
                        { color: colors.text },
                      ]}
                    >
                      {row.total}
                    </Text>
                  </View>
                </ScalePressable>
              );
            })}
          </View>
        </>
      ) : (
        <View style={styles.matchupsSection}>
          <View
            style={[
              styles.stepperCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            <ScalePressable
              onPress={() => setMatchupGw((gw) => Math.max(1, gw - 1))}
              disabled={matchupGw <= 1}
              haptic="selection"
            >
              <View
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radii.pill,
                    opacity: matchupGw <= 1 ? 0.35 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={isRTL ? 'chevron-forward' : 'chevron-back'}
                  size={18}
                  color={colors.text}
                />
              </View>
            </ScalePressable>

            <Text style={[typography.subtitle, TabularNums, { color: colors.text }]}>
              {t('gameweek', { gw: matchupGw })}
            </Text>

            <ScalePressable
              onPress={() => setMatchupGw((gw) => Math.min(38, gw + 1))}
              disabled={matchupGw >= 38}
              haptic="selection"
            >
              <View
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radii.pill,
                    opacity: matchupGw >= 38 ? 0.35 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={18}
                  color={colors.text}
                />
              </View>
            </ScalePressable>
          </View>

          {matches.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
                {t('no_matchups_gw', { gw: matchupGw })}
              </Text>
            </View>
          ) : (
            matches.map((m, idx) => {
              const isTeam1Me = Boolean(
                teamId && String(m.entry_1_entry) === String(teamId)
              );
              const isTeam2Me = Boolean(
                teamId && String(m.entry_2_entry) === String(teamId)
              );
              const isMyMatch = isTeam1Me || isTeam2Me;

              return (
                <View
                  key={`${m.id ?? idx}`}
                  style={[
                    styles.matchCard,
                    shadows.sm,
                    {
                      backgroundColor: isMyMatch
                        ? colors.primarySoft
                        : colors.surface,
                      borderColor: isMyMatch ? colors.primary : colors.border,
                      borderWidth: isMyMatch ? 1.5 : StyleSheet.hairlineWidth,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <ScalePressable
                    onPress={() =>
                      openRival(
                        m.entry_1_entry,
                        m.entry_1_name,
                        m.entry_1_player_name
                      )
                    }
                    style={styles.matchSide}
                  >
                    <View style={styles.managerTitleRow}>
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.bodySemibold,
                          isTeam1Me && {
                            fontFamily: FontFamilies.headingBold,
                            color: colors.primary,
                          },
                          !isTeam1Me && { color: colors.text },
                          { flexShrink: 1 },
                        ]}
                      >
                        {m.entry_1_name}
                      </Text>
                      {isTeam1Me ? (
                        <View
                          style={[
                            styles.youBadge,
                            {
                              backgroundColor: colors.primary,
                              borderRadius: radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              { color: colors.primaryText },
                            ]}
                          >
                            {t('you_badge')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[typography.caption, { color: colors.textSecondary }]}
                    >
                      {m.entry_1_player_name}
                    </Text>
                  </ScalePressable>

                  <View
                    style={[
                      styles.matchScorePill,
                      {
                        backgroundColor: isMyMatch
                          ? colors.surface
                          : colors.surfaceSubtle,
                        borderColor: isMyMatch ? colors.primary : colors.hairline,
                        borderWidth: isMyMatch ? StyleSheet.hairlineWidth : 0,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text style={[typography.statValue, TabularNums]}>
                      <Text
                        style={{
                          color: isTeam1Me ? colors.primary : colors.text,
                          fontFamily: isTeam1Me
                            ? FontFamilies.headingBold
                            : FontFamilies.bodySemiBold,
                        }}
                      >
                        {m.entry_1_points ?? 0}
                      </Text>
                      <Text style={{ color: colors.textMuted }}> - </Text>
                      <Text
                        style={{
                          color: isTeam2Me ? colors.primary : colors.text,
                          fontFamily: isTeam2Me
                            ? FontFamilies.headingBold
                            : FontFamilies.bodySemiBold,
                        }}
                      >
                        {m.entry_2_points ?? 0}
                      </Text>
                    </Text>
                  </View>

                  <ScalePressable
                    onPress={() =>
                      openRival(
                        m.entry_2_entry,
                        m.entry_2_name,
                        m.entry_2_player_name
                      )
                    }
                    style={[styles.matchSide, { alignItems: 'flex-end' }]}
                  >
                    <View style={styles.managerTitleRow}>
                      {isTeam2Me ? (
                        <View
                          style={[
                            styles.youBadge,
                            {
                              backgroundColor: colors.primary,
                              borderRadius: radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              { color: colors.primaryText },
                            ]}
                          >
                            {t('you_badge')}
                          </Text>
                        </View>
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.bodySemibold,
                          isTeam2Me && {
                            fontFamily: FontFamilies.headingBold,
                            color: colors.primary,
                          },
                          !isTeam2Me && { color: colors.text },
                          { flexShrink: 1 },
                        ]}
                      >
                        {m.entry_2_name}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[typography.caption, { color: colors.textSecondary }]}
                    >
                      {m.entry_2_player_name}
                    </Text>
                  </ScalePressable>
                </View>
              );
            })
          )}
        </View>
      )}
    </>
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => loadStandings(1, false)}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {loading && rows.length === 0 ? (
        <SkeletonList count={8} />
      ) : isH2H ? (
        renderH2HView()
      ) : (
        renderClassicView()
      )}

      {hasNext &&
        (!isH2H ? classicMode !== 'eo' : h2hMode === 'standings') && (
        <View style={styles.loadMoreWrap}>
          <ScalePressable
            onPress={() => loadStandings(page + 1, true)}
            disabled={loadingMore}
            haptic="selection"
          >
            <View
              style={[
                styles.loadMoreBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              {loadingMore ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={[typography.captionMedium, { color: colors.primary }]}>
                  {t('load_more')}
                </Text>
              )}
            </View>
          </ScalePressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 32,
    gap: 10,
  },
  topControls: {
    paddingHorizontal: 16,
    gap: 8,
  },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  liveBannerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableCard: {
    marginHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  colRank: {
    width: 42,
    alignItems: 'center',
  },
  deltaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  colManager: {
    flex: 1,
    gap: 1,
  },
  managerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  youBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  colNum: {
    width: 48,
    textAlign: 'right',
  },
  colGap: {
    width: 44,
    textAlign: 'right',
  },
  colWdl: {
    width: 64,
    textAlign: 'right',
  },
  loadMoreWrap: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  loadMoreBtn: {
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  matchupsSection: {
    paddingHorizontal: 16,
    gap: 10,
  },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  matchSide: {
    flex: 1,
    gap: 2,
  },
  matchScorePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  emptyWrap: {
    padding: 36,
    alignItems: 'center',
  },
  eoFilterWrap: {
    gap: 8,
  },
  eoChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  eoChipFlex: {
    flex: 1,
  },
  eoChip: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eoInfoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eoList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  eoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  eoIdentity: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  eoNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  eoStatusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  eoStatusText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10,
  },
  eoStatsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  eoStatCol: {
    alignItems: 'center',
    minWidth: 34,
    gap: 1,
  },
  eoStatLabel: {
    fontFamily: FontFamilies.bodyMedium,
    fontSize: 9.5,
  },
});

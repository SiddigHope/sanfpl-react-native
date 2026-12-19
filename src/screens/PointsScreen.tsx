import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import {
  fetchEventStatus,
  fetchLiveEventElements,
} from '../api/fpl';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import { PlayerCardStats } from '../components/PlayerCardStats';
import { TeamPitch } from '../components/TeamPitch';
import {
  FplStatusBanner,
  ScalePressable,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { formatRank } from '../utils/fplUtils';
import {
  buildLiveMatchdayMap,
  resolveMatchdayStatus,
  simulateAutoSubs,
} from '../utils/liveMatchdayEngine';
import { extractManagerIdentity } from '../utils/userTeamSync';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const TEAM_ID_KEY = '@sanfpl:team_id';

type ViewMode = 'pitch' | 'list';

export default function PointsScreen({ navigation }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    teamId,
    setTeamId,
    userTeam,
    managerEntry,
    currentGameweek,
    players,
    teams,
    events,
    fixtures,
    isLoading,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const [weekOffset, setWeekOffset] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('pitch');
  const [gwLiveData, setGwLiveData] = useState<any | null>(null);
  const [eventStatusData, setEventStatusData] = useState<any | null>(null);

  const activeGameweek = Math.max(1, currentGameweek + weekOffset);

  const viewOptions: SegmentedOption<ViewMode>[] = useMemo(
    () => [
      { value: 'pitch', label: t('pitch'), icon: 'football-outline' },
      { value: 'list', label: t('list'), icon: 'list-outline' },
    ],
    [t]
  );

  useEffect(() => {
    const loadSavedTeamId = async () => {
      try {
        const savedTeamId = await AsyncStorage.getItem(TEAM_ID_KEY);
        if (savedTeamId) {
          setTeamId(savedTeamId);
        }
      } catch (error) {
        console.error('Error loading team ID:', error);
      }
    };
    loadSavedTeamId();
  }, [setTeamId]);

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId) {
      fetchUserTeam(activeGameweek);
    }
  }, [teamId, activeGameweek, fetchUserTeam]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchLiveEventElements(activeGameweek).catch(() => null),
      fetchEventStatus().catch(() => null),
    ]).then(([liveRes, statusRes]) => {
      if (cancelled) return;
      setGwLiveData(liveRes);
      setEventStatusData(statusRes);
    });
    return () => {
      cancelled = true;
    };
  }, [activeGameweek]);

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

  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );

  const activeEvent = useMemo(
    () => (events || []).find((e: any) => Number(e?.id) === activeGameweek),
    [events, activeGameweek]
  );

  const gwFixtures = useMemo(
    () => (fixtures || []).filter((f: any) => Number(f?.event) === activeGameweek),
    [fixtures, activeGameweek]
  );

  const liveMatchdayMap = useMemo(
    () =>
      buildLiveMatchdayMap(
        gwLiveData,
        gwFixtures,
        playersById,
        eventStatusData,
        activeGameweek
      ),
    [gwLiveData, gwFixtures, playersById, eventStatusData, activeGameweek]
  );

  const matchdayStatus = useMemo(
    () =>
      resolveMatchdayStatus(
        activeEvent,
        eventStatusData,
        gwFixtures,
        liveMatchdayMap
      ),
    [activeEvent, eventStatusData, gwFixtures, liveMatchdayMap]
  );

  const simulatedSquad = useMemo(() => {
    if (!userTeam?.picks || !playersById.size) return null;
    return simulateAutoSubs({
      picksData: userTeam,
      playersById,
      gwFixtures,
      liveMatchdayMap,
    });
  }, [userTeam, playersById, gwFixtures, liveMatchdayMap]);

  const teamPlayers = useMemo(() => {
    if (!simulatedSquad || !playersById.size) {
      return {
        goalkeepers: { picked: [], benched: [] },
        defenders: { picked: [], benched: [] },
        midfielders: { picked: [], benched: [] },
        forwards: { picked: [], benched: [] },
        benched: [],
        starting: [],
      };
    }

    const isBenchBoost = simulatedSquad.activeChip === 'bboost';

    const organized = simulatedSquad.effectivePicks.reduce(
      (acc: any, effPick) => {
        const player = playersById.get(effPick.element);
        if (!player) return acc;

        const team = teamsById.get(Number(player.team));
        const isBenched = effPick.isBenchedEffective;
        const isCap = effPick.effectiveMultiplier >= 2 && (effPick.isCaptain || effPick.isViceCaptain);

        const enrichedPlayer = {
          ...player,
          team_short_name: team?.short_name || '',
          positionName: ['GK', 'DEF', 'MID', 'FWD'][player.element_type - 1],
          isBenched,
          isBenchGoalkeeper: effPick.position === 12 && player.element_type === 1,
          is_captain: effPick.isCaptain,
          is_vice_captain: effPick.isViceCaptain,
          provisionalBonus: effPick.provisionalBonus,
          autoSubStatus: effPick.autoSubStatus,
          event_points:
            isBenched && !isBenchBoost ? 0 : effPick.effectivePoints,
          pickInfo: {
            position: effPick.position,
            multiplier: effPick.effectiveMultiplier,
            isCap,
          },
        };

        const positionKey = ['goalkeepers', 'defenders', 'midfielders', 'forwards'][
          player.element_type - 1
        ];
        const statusKey = enrichedPlayer.isBenched ? 'benched' : 'picked';

        acc[positionKey][statusKey].push(enrichedPlayer);

        if (enrichedPlayer.isBenched) {
          acc.benched.push(enrichedPlayer);
        } else {
          acc.starting.push(enrichedPlayer);
        }

        return acc;
      },
      {
        goalkeepers: { picked: [], benched: [] },
        defenders: { picked: [], benched: [] },
        midfielders: { picked: [], benched: [] },
        forwards: { picked: [], benched: [] },
        benched: [],
        starting: [],
      }
    );

    organized.benched.sort((a: any, b: any) => a.pickInfo.position - b.pickInfo.position);
    organized.starting.sort((a: any, b: any) => a.pickInfo.position - b.pickInfo.position);

    return organized;
  }, [simulatedSquad, playersById, teamsById]);

  const onPlayerPress = (player: any) => {
    navigation.navigate('PlayerFixtureInfo', {
      player,
      playerId: player.id,
      fixtureId: activeGameweek,
    });
  };

  const handleNext = () => {
    if (activeGameweek >= currentGameweek) return;
    setWeekOffset((p) => p + 1);
  };

  const handlePrev = () => {
    if (activeGameweek <= 1) return;
    setWeekOffset((p) => p - 1);
  };

  const handleViewChange = (nextMode: ViewMode) => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setViewMode(nextMode);
  };

  if (!teamId) {
    return <EnterTeamIdTextInput />;
  }

  const canGoPrev = activeGameweek > 1;
  const canGoNext = activeGameweek < currentGameweek;

  const officialGwPoints = Number(userTeam?.entry_history?.points ?? 0);
  const liveNetPoints = simulatedSquad
    ? simulatedSquad.liveNetPoints
    : officialGwPoints;
  const showLivePoints = Boolean(gwLiveData && simulatedSquad);
  const displayMainPoints = showLivePoints ? liveNetPoints : officialGwPoints;
  const gwDiffersFromOfficial =
    showLivePoints && liveNetPoints !== officialGwPoints;

  const statusConfig = (() => {
    if (matchdayStatus.kind === 'live_provisional') {
      return {
        label: t('status_live_provisional'),
        bg: colors.liveSoft,
        border: colors.live,
        text: colors.live,
        dot: true,
      };
    }
    if (matchdayStatus.kind === 'bonus_confirmed') {
      return {
        label: t('status_bonus_confirmed'),
        bg: colors.primarySoft,
        border: colors.border,
        text: colors.primary,
        dot: false,
      };
    }
    if (matchdayStatus.kind === 'upcoming') {
      return {
        label: t('status_upcoming_gw'),
        bg: colors.surfaceSubtle,
        border: colors.border,
        text: colors.textSecondary,
        dot: false,
      };
    }
    return {
      label: t('status_final_checked'),
      bg: colors.successSoft,
      border: colors.border,
      text: colors.success,
      dot: false,
    };
  })();

  const handleRefresh = async () => {
    await Promise.all([
      fetchUserTeam(activeGameweek),
      fetchLiveEventElements(activeGameweek, true)
        .then(setGwLiveData)
        .catch(() => {}),
      fetchEventStatus(true)
        .then(setEventStatusData)
        .catch(() => {}),
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <FplStatusBanner onRetry={handleRefresh} />
      <View style={styles.headerBlock}>
        {identity ? (
          <View
            style={[
              styles.identityPillCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={16}
              color={colors.primary}
            />
            <Text
              numberOfLines={1}
              style={[
                typography.captionMedium,
                { color: colors.text, writingDirection: 'ltr', flexShrink: 1 },
              ]}
            >
              {identity.teamName}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                typography.caption,
                { color: colors.textSecondary, writingDirection: 'ltr' },
              ]}
            >
              · {identity.fullName}
            </Text>
          </View>
        ) : null}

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
            onPress={handlePrev}
            disabled={!canGoPrev}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: canGoPrev ? 1 : 0.4,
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

          <View style={styles.gwCenter}>
            <Text style={[typography.subtitle, TabularNums, { color: colors.text }]}>
              {t('gameweek', { gw: activeGameweek })}
            </Text>
          </View>

          <ScalePressable
            onPress={handleNext}
            disabled={!canGoNext}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: canGoNext ? 1 : 0.4,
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

        {/* Matchday Status + Live BPS / Auto-Sub Chips */}
        <View style={styles.statusStrip}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: statusConfig.bg,
                borderColor: statusConfig.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            {statusConfig.dot ? (
              <View style={[styles.liveDot, { backgroundColor: colors.live }]} />
            ) : (
              <Ionicons
                name="checkmark-circle-outline"
                size={13}
                color={statusConfig.text}
              />
            )}
            <Text style={[typography.micro, { color: statusConfig.text }]}>
              {statusConfig.label}
            </Text>
          </View>

          {simulatedSquad && simulatedSquad.totalProvisionalBonus > 0 ? (
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warning,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text
                style={[
                  typography.micro,
                  TabularNums,
                  { color: colors.warning },
                ]}
              >
                {t('provisional_bonus_total', {
                  bps: simulatedSquad.totalProvisionalBonus,
                })}
              </Text>
            </View>
          ) : null}

          {simulatedSquad && simulatedSquad.autoSubCount > 0 ? (
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.success,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text
                style={[
                  typography.micro,
                  TabularNums,
                  { color: colors.success },
                ]}
              >
                {t('auto_subs_badge', { count: simulatedSquad.autoSubCount })}
              </Text>
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.kpiCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <View style={styles.kpiMainRow}>
            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('gw_rank')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {formatRank(userTeam?.entry_history?.rank || 0)}
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {showLivePoints && matchdayStatus.kind !== 'final'
                  ? t('live_gw_points')
                  : t('points')}
              </Text>
              <Text style={[typography.h1, TabularNums, { color: colors.primary }]}>
                {displayMainPoints}
              </Text>
              {gwDiffersFromOfficial ? (
                <Text
                  style={[
                    typography.micro,
                    TabularNums,
                    { color: colors.textSecondary },
                  ]}
                >
                  {t('official_pts_sub', { pts: officialGwPoints })}
                </Text>
              ) : null}
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('overall')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {formatRank(userTeam?.entry_history?.overall_rank || 0)}
              </Text>
            </View>
          </View>

          {activeEvent &&
          (activeEvent.average_entry_score != null ||
            activeEvent.highest_score != null) ? (
            <View
              style={[
                styles.kpiFooterRow,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.hairline,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  TabularNums,
                  { color: colors.textSecondary },
                ]}
              >
                {t('gw_average')}: {activeEvent.average_entry_score ?? '—'}
              </Text>
              <Text
                style={[
                  typography.caption,
                  TabularNums,
                  { color: colors.textSecondary },
                ]}
              >
                {t('gw_highest')}: {activeEvent.highest_score ?? '—'}
              </Text>
            </View>
          ) : null}
        </View>

        <SegmentedControl
          options={viewOptions}
          value={viewMode}
          onChange={handleViewChange}
        />
      </View>

      {isLoading && !userTeam?.picks ? (
        <SkeletonList count={4} />
      ) : viewMode === 'pitch' ? (
        <TeamPitch
          cardMode="points"
          goalkeepers={teamPlayers.goalkeepers?.picked}
          defenders={teamPlayers.defenders?.picked}
          midfielders={teamPlayers.midfielders?.picked}
          forwards={teamPlayers.forwards?.picked}
          bench={teamPlayers.benched}
          showBench
          onPlayerPress={onPlayerPress}
        />
      ) : (
        <View style={styles.listSection}>
          <View style={styles.listHeaderPad}>
            <SectionHeader title={t('starting_xi')} icon="shirt-outline" />
          </View>
          {teamPlayers.starting.map((player: any) => (
            <PlayerCardStats
              key={player.id}
              player={player}
              name={`${player.web_name}${player.is_captain ? ' (C)' : player.is_vice_captain ? ' (V)' : ''}`}
              team={player.team_short_name}
              position={player.positionName}
              price={player.now_cost}
              points={player.event_points ?? 0}
              form={player.form}
              showPhoto
              statusColor={player.is_captain ? colors.captain : undefined}
              onPress={() => onPlayerPress(player)}
            />
          ))}

          <View style={[styles.listHeaderPad, { marginTop: 12 }]}>
            <SectionHeader title={t('substitutes')} icon="people-outline" />
          </View>
          {teamPlayers.benched.map((player: any) => (
            <PlayerCardStats
              key={player.id}
              player={player}
              name={player.web_name}
              team={player.team_short_name}
              position={player.positionName}
              price={player.now_cost}
              points={player.event_points ?? 0}
              form={player.form}
              showPhoto
              onPress={() => onPlayerPress(player)}
            />
          ))}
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
    paddingTop: 14,
    paddingBottom: 32,
    gap: 12,
  },
  headerBlock: {
    paddingHorizontal: 16,
    gap: 12,
  },
  identityPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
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
  gwCenter: {
    flex: 1,
    alignItems: 'center',
  },
  statusStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  kpiCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  kpiMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  kpiFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 34,
  },
  listSection: {
    gap: 6,
    paddingTop: 4,
  },
  listHeaderPad: {
    paddingHorizontal: 16,
    marginBottom: 2,
  },
});

import { Ionicons } from '@expo/vector-icons';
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
import type { TranslationKey } from '@/src/i18n/translations';
import type { IoniconsName } from '@/src/navigation/types';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import PlayerImage from '../components/PlayerImage';
import { TeamPitch, type TeamPitchPlayer } from '../components/TeamPitch';
import {
  CaptainBadge,
  FdrPill,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  analyzeChipsStrategy,
  buildOptimalDraftSquad,
  type ChipName,
  type DraftMode,
} from '../utils/draftOptimizer';
import type { EnrichedPlayer } from '../utils/fplCalculations';
import useNav from '../utils/navigationHelper';
import { extractManagerIdentity } from '../utils/userTeamSync';
import type { FPLFixtureRaw, FPLPlayerRaw, FPLTeamRaw } from '../utils/xpEngine';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ScreenTab = DraftMode | 'chips';
type ViewMode = 'pitch' | 'list';

const CHIP_META: Record<
  ChipName,
  { titleKey: TranslationKey; icon: IoniconsName }
> = {
  wildcard: { titleKey: 'chip_wildcard', icon: 'color-wand-outline' },
  freehit: { titleKey: 'chip_freehit', icon: 'flash-outline' },
  bboost: { titleKey: 'chip_bboost', icon: 'people-outline' },
  '3xc': { titleKey: 'chip_3xc', icon: 'ribbon-outline' },
};

export default function DraftsAndChipsScreen() {
  const { navigate } = useNav();
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    players,
    teams,
    fixtures,
    chips: bootstrapChips,
    currentGameweek,
    nextGameweek,
    teamId,
    userTeam,
    managerEntry,
    managerHistory,
    isLoading,
    fetchGlobalData,
    fetchUserTeam,
    fetchManagerHistory,
  } = useFPLStore();

  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );

  const [activeTab, setActiveTab] = useState<ScreenTab>('next_gw');
  const [viewMode, setViewMode] = useState<ViewMode>('pitch');

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId) {
      if (!userTeam?.picks?.length) {
        fetchUserTeam(currentGameweek);
      } else if (!managerHistory) {
        fetchManagerHistory();
      }
    }
  }, [
    teamId,
    currentGameweek,
    userTeam?.picks?.length,
    managerHistory,
    fetchUserTeam,
    fetchManagerHistory,
  ]);

  const targetGw = Math.max(1, nextGameweek || currentGameweek || 1);

  const tabOptions: SegmentedOption<ScreenTab>[] = useMemo(
    () => [
      { value: 'next_gw', label: t('next_gw_draft') },
      { value: 'wildcard', label: t('wildcard_draft') },
      { value: 'free_hit', label: t('free_hit_draft') },
      { value: 'chips', label: t('chips_strategy') },
    ],
    [t]
  );

  const viewOptions: SegmentedOption<ViewMode>[] = useMemo(
    () => [
      { value: 'pitch', label: t('pitch'), icon: 'football-outline' },
      { value: 'list', label: t('list'), icon: 'list-outline' },
    ],
    [t]
  );

  const draftResult = useMemo(() => {
    if (activeTab === 'chips' || !players.length || !teams.length) return null;
    return buildOptimalDraftSquad({
      players: players as FPLPlayerRaw[],
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGameweek: targetGw,
      mode: activeTab,
      currentGameweek,
    });
  }, [activeTab, players, teams, fixtures, targetGw, currentGameweek]);

  const chipsResult = useMemo(() => {
    if (activeTab !== 'chips' || !players.length || !teams.length) return null;
    return analyzeChipsStrategy({
      players: players as FPLPlayerRaw[],
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      currentGameweek,
      nextGameweek: targetGw,
      bootstrapChips,
      managerHistory,
      userTeamPicks: userTeam?.picks,
    });
  }, [
    activeTab,
    players,
    teams,
    fixtures,
    currentGameweek,
    targetGw,
    bootstrapChips,
    managerHistory,
    userTeam?.picks,
  ]);

  const pitchGroups = useMemo(() => {
    if (!draftResult) {
      return {
        goalkeepers: [],
        defenders: [],
        midfielders: [],
        forwards: [],
        bench: [],
      };
    }

    const toPitchPlayer = (
      p: EnrichedPlayer,
      isBenched: boolean,
      isBenchGk: boolean
    ): TeamPitchPlayer => ({
      ...p,
      event_points:
        activeTab === 'wildcard'
          ? Math.round((p.xp_5gw ?? p.predicted_points) * 10) / 10
          : p.predicted_points,
      isBenched,
      isBenchGoalkeeper: isBenchGk,
    });

    const starting = draftResult.starting.map((p) =>
      toPitchPlayer(p, false, false)
    );
    const bench = draftResult.bench.map((p, idx) =>
      toPitchPlayer(p, true, idx === 0 && p.position === 'GK')
    );

    return {
      goalkeepers: starting.filter((p) => p.position === 'GK'),
      defenders: starting.filter((p) => p.position === 'DEF'),
      midfielders: starting.filter((p) => p.position === 'MID'),
      forwards: starting.filter((p) => p.position === 'FWD'),
      bench,
    };
  }, [draftResult, activeTab]);

  const handleViewChange = (nextMode: ViewMode) => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setViewMode(nextMode);
  };

  const handleRefresh = async () => {
    await fetchGlobalData();
    if (teamId) {
      await fetchUserTeam(currentGameweek);
    }
  };

  const openPlayerInfo = (player: { id: number; web_name: string }) => {
    navigate('PlayerInfo', { playerId: player.id, playerName: player.web_name });
  };

  const headerMeta = useMemo(() => {
    if (activeTab === 'wildcard') {
      return {
        title: t('wildcard_draft_title'),
        subtitle: t('wildcard_draft_sub', {
          gw: targetGw,
          endGw: Math.min(38, targetGw + 7),
        }),
        icon: 'color-wand-outline' as IoniconsName,
      };
    }
    if (activeTab === 'free_hit') {
      return {
        title: t('free_hit_draft_title'),
        subtitle: t('free_hit_draft_sub', { gw: targetGw }),
        icon: 'flash-outline' as IoniconsName,
      };
    }
    if (activeTab === 'chips') {
      return {
        title: t('chips_strategy_title'),
        subtitle: t('chips_strategy_sub'),
        icon: 'layers-outline' as IoniconsName,
      };
    }
    return {
      title: t('next_gw_draft_title'),
      subtitle: t('next_gw_draft_sub', { gw: targetGw }),
      icon: 'sparkles-outline' as IoniconsName,
    };
  }, [activeTab, targetGw, t]);

  const renderDraftRow = (player: EnrichedPlayer) => {
    const displayedXP =
      activeTab === 'wildcard'
        ? (player.xp_5gw ?? player.predicted_points).toFixed(1)
        : player.predicted_points.toFixed(1);

    return (
      <ScalePressable
        key={player.id}
        onPress={() => openPlayerInfo(player)}
        haptic="selection"
        scaleTo={0.985}
        style={styles.rowWrap}
      >
        <View
          style={[
            styles.playerRow,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: player.is_captain ? colors.captain : colors.border,
              borderWidth: player.is_captain ? 1.5 : StyleSheet.hairlineWidth,
              borderRadius: radii.md,
            },
          ]}
        >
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
            <PlayerImage image={player.code} width={38} height={46} />
          </View>

          <View style={styles.rowIdentity}>
            <View style={styles.nameCluster}>
              <Text
                numberOfLines={1}
                style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}
              >
                {player.web_name}
              </Text>
              {player.is_captain ? (
                <CaptainBadge type="C" size={16} />
              ) : player.is_vice_captain ? (
                <CaptainBadge type="V" size={16} />
              ) : null}
            </View>
            <View style={styles.subCluster}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {player.team_short_name}
              </Text>
              <PositionBadge position={player.position} compact />
              <Text style={[typography.captionMedium, TabularNums, { color: colors.textSecondary }]}>
                £{(player.now_cost / 10).toFixed(1)}m
              </Text>
            </View>
          </View>

          <FdrPill
            difficulty={player.fixture_difficulty || 3}
            label={`${t('fdr')} ${player.fixture_difficulty || 3}`}
            size="sm"
          />

          <View
            style={[
              styles.xpBadge,
              {
                backgroundColor: colors.primarySoft,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text style={[typography.micro, { color: colors.primary }]}>
              {activeTab === 'wildcard' ? '5GW' : t('expected_points_short')}
            </Text>
            <Text style={[typography.statValue, TabularNums, { color: colors.primary }]}>
              {displayedXP}
            </Text>
          </View>
        </View>
      </ScalePressable>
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
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.topBlock}>
        <SegmentedControl
          options={tabOptions}
          value={activeTab}
          onChange={setActiveTab}
        />

        <SectionHeader
          title={headerMeta.title}
          subtitle={headerMeta.subtitle}
          icon={headerMeta.icon}
        />
      </View>

      {isLoading && players.length === 0 ? (
        <SkeletonList count={6} />
      ) : activeTab !== 'chips' && draftResult ? (
        <View style={styles.draftContent}>
          {/* KPI Summary Card */}
          <View style={styles.kpiPad}>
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
              <View style={styles.kpiCell}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {activeTab === 'wildcard' ? t('five_gw_xp') : t('projected_xp')}
                </Text>
                <Text style={[typography.h2, TabularNums, { color: colors.primary }]}>
                  {activeTab === 'wildcard'
                    ? draftResult.squad5GWXP.toFixed(1)
                    : draftResult.startingXIProjectedXP.toFixed(1)}
                </Text>
              </View>

              <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

              <View style={styles.kpiCell}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {t('budget')}
                </Text>
                <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                  £{(draftResult.totalCost / 10).toFixed(1)}m
                </Text>
              </View>

              <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

              <View style={styles.kpiCell}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {t('formation')}
                </Text>
                <Text style={[typography.statValue, TabularNums, { color: colors.success }]}>
                  {draftResult.formation}
                </Text>
              </View>
            </View>

            <SegmentedControl
              options={viewOptions}
              value={viewMode}
              onChange={handleViewChange}
            />
          </View>

          {viewMode === 'pitch' ? (
            <TeamPitch
              cardMode="opponent"
              goalkeepers={pitchGroups.goalkeepers}
              defenders={pitchGroups.defenders}
              midfielders={pitchGroups.midfielders}
              forwards={pitchGroups.forwards}
              bench={pitchGroups.bench}
              showBench
              onPlayerPress={(player) => openPlayerInfo(player)}
            />
          ) : (
            <View style={styles.listSection}>
              <View style={styles.sectionHeaderPad}>
                <SectionHeader title={t('starting_xi')} icon="shirt-outline" />
              </View>
              {draftResult.starting.map(renderDraftRow)}

              <View style={[styles.sectionHeaderPad, { marginTop: 10 }]}>
                <SectionHeader title={t('substitutes')} icon="people-outline" />
              </View>
              {draftResult.bench.map(renderDraftRow)}
            </View>
          )}
        </View>
      ) : chipsResult ? (
        <View style={styles.chipsContent}>
          {!teamId ? (
            <EnterTeamIdTextInput compact />
          ) : identity ? (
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

          {/* Upcoming DGW / BGW Radar */}
          <View
            style={[
              styles.radarCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
              },
            ]}
          >
            <SectionHeader
              title={t('upcoming_dgw')}
              icon="calendar-outline"
            />

            {chipsResult.dgwsAndBgws.dgws.length === 0 &&
            chipsResult.dgwsAndBgws.bgws.length === 0 ? (
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.textSecondary,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('no_dgw_bgw')}
              </Text>
            ) : (
              <View style={styles.radarList}>
                {chipsResult.dgwsAndBgws.dgws.slice(0, 3).map((dgw) => (
                  <View
                    key={`dgw-${dgw.event}`}
                    style={[
                      styles.radarItem,
                      {
                        backgroundColor: colors.successSoft,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Ionicons name="add-circle-outline" size={16} color={colors.success} />
                    <Text
                      style={[
                        typography.captionMedium,
                        TabularNums,
                        {
                          color: colors.text,
                          flex: 1,
                          writingDirection: isRTL ? 'rtl' : 'ltr',
                        },
                      ]}
                    >
                      {t('dgw_teams_count', {
                        gw: dgw.event,
                        count: dgw.teams.length,
                        teams: dgw.teams.map((tm) => tm.short_name).join(', '),
                      })}
                    </Text>
                  </View>
                ))}

                {chipsResult.dgwsAndBgws.bgws.slice(0, 3).map((bgw) => (
                  <View
                    key={`bgw-${bgw.event}`}
                    style={[
                      styles.radarItem,
                      {
                        backgroundColor: colors.warningSoft,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
                    <Text
                      style={[
                        typography.captionMedium,
                        TabularNums,
                        {
                          color: colors.text,
                          flex: 1,
                          writingDirection: isRTL ? 'rtl' : 'ltr',
                        },
                      ]}
                    >
                      {t('bgw_teams_count', {
                        gw: bgw.event,
                        count: bgw.teams.length,
                        teams: bgw.teams.map((tm) => tm.short_name).join(', '),
                      })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* 4 Chip Cards */}
          {chipsResult.chips.map((rec) => {
            const meta = CHIP_META[rec.chip];
            const isPlayed = rec.status === 'played';

            return (
              <View
                key={rec.chip}
                style={[
                  styles.chipCard,
                  shadows.sm,
                  {
                    backgroundColor: colors.surface,
                    borderColor: isPlayed ? colors.border : colors.chip,
                    borderWidth: isPlayed ? StyleSheet.hairlineWidth : 1,
                    borderRadius: radii.lg,
                  },
                ]}
              >
                <View style={styles.chipTopRow}>
                  <View style={styles.chipTitleCluster}>
                    <View
                      style={[
                        styles.chipIconWrap,
                        {
                          backgroundColor: isPlayed
                            ? colors.surfaceSubtle
                            : colors.chipSoft,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Ionicons
                        name={meta.icon}
                        size={18}
                        color={isPlayed ? colors.textMuted : colors.chip}
                      />
                    </View>
                    <Text style={[typography.subtitle, { color: colors.text }]}>
                      {t(meta.titleKey)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: isPlayed
                          ? colors.surfaceSubtle
                          : colors.successSoft,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.micro,
                        TabularNums,
                        {
                          color: isPlayed ? colors.textSecondary : colors.success,
                        },
                      ]}
                    >
                      {isPlayed && rec.playedEvent !== null
                        ? t('chip_played_gw', { gw: rec.playedEvent })
                        : t('chip_available')}
                    </Text>
                  </View>
                </View>

                <View style={styles.chipMetaRow}>
                  <View
                    style={[
                      styles.metricPill,
                      {
                        backgroundColor: colors.primarySoft,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, { color: colors.primary }]}>
                      {t(rec.metricLabelKey)}: {rec.metricValue}
                    </Text>
                  </View>

                  {rec.recommendedGw !== null && (
                    <View
                      style={[
                        styles.metricPill,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.micro,
                          TabularNums,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {t('target_gw', { gw: rec.recommendedGw })}
                      </Text>
                    </View>
                  )}
                </View>

                <Text
                  style={[
                    typography.caption,
                    {
                      color: colors.textSecondary,
                      writingDirection: isRTL ? 'rtl' : 'ltr',
                    },
                  ]}
                >
                  {t(rec.reasonKey, rec.reasonParams)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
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
    gap: 14,
  },
  topBlock: {
    paddingHorizontal: 16,
    gap: 14,
  },
  draftContent: {
    gap: 12,
  },
  kpiPad: {
    paddingHorizontal: 16,
    gap: 10,
  },
  kpiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  listSection: {
    gap: 6,
  },
  sectionHeaderPad: {
    paddingHorizontal: 16,
    marginBottom: 2,
  },
  rowWrap: {
    marginHorizontal: 16,
    marginVertical: 3,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 2,
    paddingHorizontal: 2,
    overflow: 'hidden',
  },
  rowIdentity: {
    flex: 1,
    gap: 3,
  },
  nameCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  xpBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
    minWidth: 52,
  },
  chipsContent: {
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
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  radarCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  radarList: {
    gap: 8,
  },
  radarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  chipCard: {
    padding: 14,
    gap: 10,
  },
  chipTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipTitleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chipIconWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
});

import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import PlayerImage from '../components/PlayerImage';
import { TeamPitch, type TeamPitchPlayer } from '../components/TeamPitch';
import {
  BottomSheetModal,
  FdrPill,
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  calculateTeamRating,
  type EnrichedPlayer,
} from '../utils/fplCalculations';
import {
  calculateAvailableFreeTransfers,
  resolveDefaultFixturesGameweek,
} from '../utils/fplHelpers';
import useNav from '../utils/navigationHelper';
import {
  applyTransferToSquad,
  buildInitialManagedSquad,
  canSwapPlayers,
  getEligibleReplacements,
  optimizeManagedSquad,
  setSquadCaptain,
  setSquadViceCaptain,
  snapshotManagedState,
  swapStarterAndBench,
  undoManagedSquad,
  type ManagedSquadState,
  type OptimizeManagedSquadResult,
  type ReplacementCandidate,
  type SquadPlayerNode,
} from '../utils/squadManager';
import {
  buildXPContext,
  calculateCaptaincyScore,
  calculatePlayerXP,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from '../utils/xpEngine';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const TeamRatingScreen = () => {
  const { navigate } = useNav();
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();

  const {
    players,
    teams,
    events,
    fixtures,
    currentGameweek,
    nextGameweek,
    teamId,
    userTeam,
    managerHistory,
    managerTransfers,
    isLoading,
    bank,
    freeTransfers,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const baseTargetGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const [gwOffset, setGwOffset] = useState(0);
  const simulatedGw = Math.min(38, Math.max(1, baseTargetGw + gwOffset));

  const [managedSquad, setManagedSquad] = useState<ManagedSquadState | null>(null);
  const [selectedNode, setSelectedNode] = useState<SquadPlayerNode | null>(null);
  const [swapSource, setSwapSource] = useState<SquadPlayerNode | null>(null);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [optSummary, setOptSummary] =
    useState<Omit<OptimizeManagedSquadResult, 'nextState'> | null>(null);

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId && currentGameweek) {
      fetchUserTeam(currentGameweek);
    }
  }, [teamId, currentGameweek, fetchUserTeam]);

  const initialSquad = useMemo(() => {
    if (!userTeam?.picks?.length || !players.length || !teams.length) return null;

    const resolvedFreeTransfers = managerHistory
      ? calculateAvailableFreeTransfers(managerHistory)
      : freeTransfers || 1;

    return buildInitialManagedSquad({
      picks: userTeam.picks,
      players: players as FPLPlayerRaw[],
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGw: simulatedGw,
      bank: Number(userTeam?.entry_history?.bank ?? bank ?? 0),
      freeTransfers: resolvedFreeTransfers,
      managerTransfers,
    });
  }, [
    userTeam,
    players,
    teams,
    fixtures,
    simulatedGw,
    bank,
    managerHistory,
    managerTransfers,
    freeTransfers,
  ]);

  useEffect(() => {
    if (initialSquad) {
      setManagedSquad(initialSquad);
      setSwapSource(null);
      setSwapError(null);
      setOptSummary(null);
    }
  }, [initialSquad]);

  const { teamRating, totalPredictedPoints, xpById } = useMemo(() => {
    if (!managedSquad || !teams.length) {
      return { teamRating: 0, totalPredictedPoints: 0, xpById: new Map<number, number>() };
    }
    const context = buildXPContext(
      teams as FPLTeamRaw[],
      (fixtures || []) as FPLFixtureRaw[],
      simulatedGw
    );
    const map = new Map<number, number>();
    const enrichedStarting: EnrichedPlayer[] = managedSquad.starting.map((p) => {
      const res = calculatePlayerXP(p, simulatedGw, context);
      const pts = Math.round(res.xp * 10) / 10;
      map.set(p.id, pts);
      return {
        ...p,
        predicted_points: pts,
        captain_score: calculateCaptaincyScore(res),
      } as unknown as EnrichedPlayer;
    });

    for (const p of managedSquad.bench) {
      const res = calculatePlayerXP(p, simulatedGw, context);
      map.set(p.id, Math.round(res.xp * 10) / 10);
    }

    const total = enrichedStarting.reduce((sum, p) => {
      const pts = p.predicted_points || 0;
      return sum + (p.is_captain ? pts * 2 : pts);
    }, 0);

    return {
      teamRating: calculateTeamRating(enrichedStarting),
      totalPredictedPoints: Math.round(total * 10) / 10,
      xpById: map,
    };
  }, [managedSquad, teams, fixtures, simulatedGw]);

  const animateLayout = () => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  };

  const handlePlayerPress = (pitchPlayer: TeamPitchPlayer) => {
    if (!managedSquad) return;
    const node = [...managedSquad.starting, ...managedSquad.bench].find(
      (p) => p.id === pitchPlayer.id
    );
    if (!node) return;

    if (swapSource) {
      if (swapSource.id === node.id) {
        setSwapSource(null);
        setSwapError(null);
        return;
      }

      if (swapSource.isBenched === node.isBenched) {
        setSwapSource(node);
        setSwapError(null);
        return;
      }

      const starter = swapSource.isBenched ? node : swapSource;
      const benchPlayer = swapSource.isBenched ? swapSource : node;
      const check = canSwapPlayers(
        managedSquad.starting,
        managedSquad.bench,
        starter.id,
        benchPlayer.id
      );

      if (!check.valid) {
        setSwapError(
          check.reason === 'gk_only_gk'
            ? t('gk_swap_error')
            : t('invalid_formation_msg')
        );
        return;
      }

      animateLayout();
      const snapshot = snapshotManagedState(managedSquad);
      const swapped = swapStarterAndBench(
        managedSquad.starting,
        managedSquad.bench,
        starter.id,
        benchPlayer.id
      );
      setManagedSquad({
        ...managedSquad,
        starting: swapped.starting,
        bench: swapped.bench,
        history: [...managedSquad.history, snapshot],
      });
      setSwapSource(null);
      setSwapError(null);
      return;
    }

    setSelectedNode(node);
    setActionSheetVisible(true);
  };

  const handleOptimize = () => {
    if (!managedSquad || !teams.length) return;
    animateLayout();
    const res = optimizeManagedSquad({
      state: managedSquad,
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGw: simulatedGw,
    });
    setManagedSquad(res.nextState);
    setSwapSource(null);
    setSwapError(null);
    setOptSummary({
      formation: res.formation,
      beforeXP: res.beforeXP,
      afterXP: res.afterXP,
      xpGain: res.xpGain,
      captainName: res.captainName,
      viceCaptainName: res.viceCaptainName,
    });
  };

  const handleUndo = () => {
    if (!managedSquad || managedSquad.history.length === 0) return;
    animateLayout();
    setManagedSquad(undoManagedSquad(managedSquad));
    setSwapSource(null);
    setSwapError(null);
    setOptSummary(null);
  };

  const handleReset = () => {
    if (!initialSquad) return;
    animateLayout();
    setManagedSquad(initialSquad);
    setSwapSource(null);
    setSwapError(null);
    setOptSummary(null);
  };

  const replacementList = useMemo(() => {
    if (!pickerVisible || !managedSquad || !selectedNode) return [];
    const allSquad = [...managedSquad.starting, ...managedSquad.bench];
    const eligible = getEligibleReplacements({
      allPlayers: players as FPLPlayerRaw[],
      squadPlayers: allSquad,
      outPlayer: selectedNode,
      bank: managedSquad.bank,
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGw: simulatedGw,
    });
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return eligible.slice(0, 40);
    return eligible
      .filter(
        (p) =>
          p.web_name.toLowerCase().includes(q) ||
          p.team_short_name.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [
    pickerVisible,
    managedSquad,
    selectedNode,
    players,
    teams,
    fixtures,
    simulatedGw,
    pickerQuery,
  ]);

  const handleSelectReplacement = (candidate: ReplacementCandidate) => {
    if (!managedSquad || !selectedNode) return;
    animateLayout();
    setManagedSquad(applyTransferToSquad(managedSquad, selectedNode.id, candidate));
    setPickerVisible(false);
    setSelectedNode(null);
  };

  const pitchGroups = useMemo(() => {
    if (!managedSquad) {
      return {
        goalkeepers: [],
        defenders: [],
        midfielders: [],
        forwards: [],
        bench: [],
      };
    }

    const withPoints = (list: SquadPlayerNode[]): TeamPitchPlayer[] =>
      list.map((p) => ({
        ...p,
        event_points: xpById.get(p.id) ?? 0,
      }));

    return {
      goalkeepers: withPoints(managedSquad.starting.filter((p) => p.element_type === 1)),
      defenders: withPoints(managedSquad.starting.filter((p) => p.element_type === 2)),
      midfielders: withPoints(managedSquad.starting.filter((p) => p.element_type === 3)),
      forwards: withPoints(managedSquad.starting.filter((p) => p.element_type === 4)),
      bench: withPoints(managedSquad.bench),
    };
  }, [managedSquad, xpById]);

  if (!teamId) {
    return <EnterTeamIdTextInput />;
  }

  if (isLoading && !managedSquad) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 16 }]}>
        <SkeletonList count={5} />
      </View>
    );
  }

  const canUndo = Boolean(managedSquad && managedSquad.history.length > 0);

  const sheetActions: {
    label: string;
    icon: IoniconsName;
    tint?: string;
    onPress: () => void;
    visible: boolean;
  }[] = [
    {
      label: selectedNode?.isBenched ? t('sub_on') : t('swap_with_bench'),
      icon: 'swap-vertical-outline',
      tint: colors.primary,
      onPress: () => {
        if (!selectedNode) return;
        setActionSheetVisible(false);
        setSwapSource(selectedNode);
        setSwapError(null);
      },
      visible: true,
    },
    {
      label: t('make_captain'),
      icon: 'star-outline',
      tint: colors.captain,
      onPress: () => {
        if (!managedSquad || !selectedNode || selectedNode.isBenched) return;
        animateLayout();
        const snapshot = snapshotManagedState(managedSquad);
        setManagedSquad({
          ...managedSquad,
          starting: setSquadCaptain(managedSquad.starting, selectedNode.id),
          history: [...managedSquad.history, snapshot],
        });
        setActionSheetVisible(false);
      },
      visible: Boolean(selectedNode && !selectedNode.isBenched && !selectedNode.is_captain),
    },
    {
      label: t('make_vice_captain'),
      icon: 'ribbon-outline',
      onPress: () => {
        if (!managedSquad || !selectedNode || selectedNode.isBenched) return;
        animateLayout();
        const snapshot = snapshotManagedState(managedSquad);
        setManagedSquad({
          ...managedSquad,
          starting: setSquadViceCaptain(managedSquad.starting, selectedNode.id),
          history: [...managedSquad.history, snapshot],
        });
        setActionSheetVisible(false);
      },
      visible: Boolean(
        selectedNode && !selectedNode.isBenched && !selectedNode.is_vice_captain
      ),
    },
    {
      label: t('transfer_out'),
      icon: 'swap-horizontal-outline',
      tint: colors.transferOut,
      onPress: () => {
        setActionSheetVisible(false);
        setPickerQuery('');
        setPickerVisible(true);
      },
      visible: true,
    },
    {
      label: t('view_player_info'),
      icon: 'person-outline',
      onPress: () => {
        setActionSheetVisible(false);
        if (selectedNode) {
          navigate('PlayerInfo', {
            playerId: selectedNode.id,
            playerName: selectedNode.web_name,
          });
        }
      },
      visible: true,
    },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <FplStatusBanner />

      <View style={styles.topPadding}>
        <View
          style={[
            styles.headerCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('rating')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                {teamRating}%
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('predicted')}
              </Text>
              <Text style={[typography.h1, TabularNums, { color: colors.primary }]}>
                {totalPredictedPoints.toFixed(1)}
              </Text>
            </View>

            <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

            <View style={styles.kpiCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('bank')}
              </Text>
              <Text style={[typography.statValue, TabularNums, { color: colors.success }]}>
                £{((managedSquad?.bank ?? 0) / 10).toFixed(1)}m
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.gwStepper,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.pill,
              },
            ]}
          >
            <ScalePressable
              onPress={() => setGwOffset((p) => Math.max(0, p - 1))}
              disabled={gwOffset === 0}
              haptic="selection"
              scaleTo={0.92}
            >
              <View style={[styles.stepBtn, { opacity: gwOffset === 0 ? 0.35 : 1 }]}>
                <Ionicons
                  name={isRTL ? 'chevron-forward' : 'chevron-back'}
                  size={18}
                  color={colors.text}
                />
              </View>
            </ScalePressable>

            <Text style={[typography.bodySemibold, TabularNums, { color: colors.text }]}>
              {t('gameweek', { gw: simulatedGw })}
            </Text>

            <ScalePressable
              onPress={() => setGwOffset((p) => (simulatedGw < 38 ? p + 1 : p))}
              disabled={simulatedGw >= 38}
              haptic="selection"
              scaleTo={0.92}
            >
              <View style={[styles.stepBtn, { opacity: simulatedGw >= 38 ? 0.35 : 1 }]}>
                <Ionicons
                  name={isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={18}
                  color={colors.text}
                />
              </View>
            </ScalePressable>
          </View>
        </View>

        <View style={styles.actionRow}>
          <ScalePressable
            onPress={handleOptimize}
            disabled={!managedSquad}
            haptic="medium"
            style={styles.optimizeFlex}
          >
            <View
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                  borderRadius: radii.md,
                  opacity: managedSquad ? 1 : 0.5,
                },
              ]}
            >
              <Ionicons name="sparkles-outline" size={16} color={colors.primaryText} />
              <Text style={[typography.captionMedium, { color: colors.primaryText }]}>
                {t('optimize_team')}
              </Text>
            </View>
          </ScalePressable>

          <ScalePressable
            onPress={handleUndo}
            disabled={!canUndo}
            haptic="light"
            style={styles.actionFlex}
          >
            <View
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  opacity: canUndo ? 1 : 0.45,
                },
              ]}
            >
              <Ionicons name="arrow-undo-outline" size={16} color={colors.text} />
              <Text style={[typography.captionMedium, { color: colors.text }]}>
                {t('undo')}
              </Text>
            </View>
          </ScalePressable>

          <ScalePressable
            onPress={handleReset}
            disabled={!canUndo}
            haptic="light"
            style={styles.actionFlex}
          >
            <View
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  opacity: canUndo ? 1 : 0.45,
                },
              ]}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.danger} />
              <Text style={[typography.captionMedium, { color: colors.danger }]}>
                {t('reset_changes')}
              </Text>
            </View>
          </ScalePressable>
        </View>

        {optSummary && (
          <View
            style={[
              styles.optBanner,
              {
                backgroundColor: colors.successSoft,
                borderColor: colors.success,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.optBody}>
              <Text style={[typography.captionMedium, TabularNums, { color: colors.success }]}>
                {t('team_optimized')} ·{' '}
                {optSummary.xpGain > 0
                  ? `+${optSummary.xpGain.toFixed(1)} xP`
                  : t('optimize_already_best')}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
                ]}
              >
                {t('optimize_summary', {
                  formation: optSummary.formation,
                  captain: optSummary.captainName,
                  vice: optSummary.viceCaptainName,
                })}
              </Text>
            </View>
            <ScalePressable onPress={() => setOptSummary(null)} haptic="selection" hitSlop={8}>
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </ScalePressable>
          </View>
        )}

        {swapSource && (
          <View
            style={[
              styles.subBanner,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.subBannerLeft}>
              <Ionicons name="swap-vertical" size={18} color={colors.primary} />
              <Text
                style={[
                  typography.captionMedium,
                  {
                    color: colors.primary,
                    flexShrink: 1,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {swapSource.isBenched
                  ? t('tap_starter_for_sub', { name: swapSource.web_name })
                  : t('tap_starter_or_bench', { name: swapSource.web_name })}
              </Text>
            </View>
            <ScalePressable
              onPress={() => {
                setSwapSource(null);
                setSwapError(null);
              }}
              haptic="selection"
            >
              <Text style={[typography.captionMedium, { color: colors.danger }]}>
                {t('cancel')}
              </Text>
            </ScalePressable>
          </View>
        )}

        {swapError && (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.danger,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[typography.caption, { color: colors.danger, flex: 1 }]}>
              {swapError}
            </Text>
          </View>
        )}
      </View>

      {managedSquad ? (
        <TeamPitch
          cardMode="points"
          goalkeepers={pitchGroups.goalkeepers}
          defenders={pitchGroups.defenders}
          midfielders={pitchGroups.midfielders}
          forwards={pitchGroups.forwards}
          bench={pitchGroups.bench}
          showBench
          selectedPlayer={swapSource?.id}
          onPlayerPress={handlePlayerPress}
        />
      ) : null}

      <BottomSheetModal
        visible={actionSheetVisible}
        onClose={() => setActionSheetVisible(false)}
        title={selectedNode?.web_name || t('player_actions')}
        subtitle={
          selectedNode
            ? `${selectedNode.team_short_name} · ${selectedNode.position} · £${(selectedNode.selling_price / 10).toFixed(1)}m · ${selectedNode.next_opponent_label}`
            : undefined
        }
      >
        <View style={styles.sheetList}>
          {sheetActions
            .filter((item) => item.visible)
            .map((item) => (
              <ScalePressable
                key={item.label}
                onPress={item.onPress}
                haptic="selection"
                scaleTo={0.985}
              >
                <View
                  style={[
                    styles.sheetRow,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.sheetRowLeft}>
                    <Ionicons
                      name={item.icon}
                      size={18}
                      color={item.tint ?? colors.text}
                    />
                    <Text
                      style={[
                        typography.bodyMedium,
                        { color: item.tint ?? colors.text },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </View>
                  <Ionicons
                    name={isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={16}
                    color={colors.textMuted}
                  />
                </View>
              </ScalePressable>
            ))}
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title={t('choose_replacement')}
        subtitle={
          selectedNode && managedSquad
            ? `${t('replacing')} ${selectedNode.web_name} (${selectedNode.position}) · ${t('available_budget_label')}: £${((managedSquad.bank + selectedNode.selling_price) / 10).toFixed(1)}m`
            : undefined
        }
      >
        <View style={styles.pickerContainer}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={[
                styles.searchInput,
                { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
              ]}
              placeholder={t('search_players')}
              placeholderTextColor={colors.textMuted}
              value={pickerQuery}
              onChangeText={setPickerQuery}
            />
            {pickerQuery.length > 0 && (
              <Pressable onPress={() => setPickerQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          </View>

          <FlatList
            data={replacementList}
            keyExtractor={(item) => item.id.toString()}
            style={styles.pickerList}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <ScalePressable
                onPress={() => handleSelectReplacement(item)}
                haptic="selection"
                scaleTo={0.985}
                style={styles.candidateWrap}
              >
                <View
                  style={[
                    styles.candidateRow,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <PlayerImage image={item.code} width={34} height={42} />
                  <View style={styles.candidateInfo}>
                    <Text
                      numberOfLines={1}
                      style={[typography.bodySemibold, { color: colors.text }]}
                    >
                      {item.web_name}
                    </Text>
                    <View style={styles.candidateSub}>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {item.team_short_name}
                      </Text>
                      <PositionBadge position={item.position} compact />
                      <FdrPill
                        difficulty={item.next_opponent_fdr || 3}
                        label={item.next_opponent_label}
                        size="sm"
                      />
                    </View>
                  </View>

                  <View
                    style={[
                      styles.xpPill,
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
                      £{(item.now_cost / 10).toFixed(1)}m · {item.xp_5gw.toFixed(1)} xP
                    </Text>
                  </View>
                </View>
              </ScalePressable>
            )}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
                  {t('no_matching_players')}
                </Text>
              </View>
            }
          />
        </View>
      </BottomSheetModal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
    gap: 10,
  },
  topPadding: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  headerCard: {
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  gwStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optimizeFlex: {
    flex: 1.4,
  },
  actionFlex: {
    flex: 1,
  },
  actionBtn: {
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  optBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 8,
  },
  optBody: {
    flex: 1,
    gap: 2,
  },
  subBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 8,
  },
  subBannerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    gap: 8,
  },
  sheetList: {
    gap: 8,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pickerContainer: {
    gap: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  pickerList: {
    maxHeight: 340,
  },
  candidateWrap: {
    marginVertical: 4,
  },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  candidateInfo: {
    flex: 1,
    gap: 3,
  },
  candidateSub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  xpPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  emptyWrap: {
    padding: 28,
    alignItems: 'center',
  },
});

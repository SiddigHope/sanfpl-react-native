import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { FontFamilies, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { TranslationKey } from '@/src/i18n/translations';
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
  calculateAvailableFreeTransfers,
  resolveDefaultFixturesGameweek,
} from '../utils/fplHelpers';
import { extractManagerIdentity } from '../utils/userTeamSync';
import {
  computeMultiGwPlan,
  createInitialMultiGwPlan,
  getChipAvailability,
  planCaptainInGw,
  planOptimizeInGw,
  planSwapInGw,
  planTransferInGw,
  planViceCaptainInGw,
  resetFullPlan,
  resetGwPlan,
  setPlanBaseFreeTransfers,
  toggleChipInGw,
  undoMultiGwPlan,
  type MultiGwPlanState,
  type PlannerChip,
} from '../utils/multiGwPlanner';
import {
  buildInitialManagedSquad,
  canSwapPlayers,
  getEligibleReplacements,
  optimizeManagedSquad,
  type OptimizeManagedSquadResult,
  type ReplacementCandidate,
  type SquadPlayerNode,
} from '../utils/squadManager';
import type { FPLFixtureRaw, FPLPlayerRaw, FPLTeamRaw } from '../utils/xpEngine';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const TEAM_ID_KEY = '@sanfpl:team_id';

const PLANNER_CHIPS: {
  key: PlannerChip;
  shortKey: TranslationKey;
  icon: IoniconsName;
}[] = [
  { key: 'wildcard', shortKey: 'chip_short_wc', icon: 'sparkles-outline' },
  { key: 'freehit', shortKey: 'chip_short_fh', icon: 'flash-outline' },
  { key: 'bboost', shortKey: 'chip_short_bb', icon: 'people-outline' },
  { key: '3xc', shortKey: 'chip_short_tc', icon: 'ribbon-outline' },
];

export default function MyTeamScreen({ navigation }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    teamId,
    setTeamId,
    userTeam,
    currentGameweek,
    nextGameweek,
    players,
    teams,
    events,
    fixtures,
    bank,
    freeTransfers,
    managerEntry,
    managerHistory,
    managerTransfers,
    isLoading,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );

  const startGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const [planState, setPlanState] = useState<MultiGwPlanState | null>(null);
  const [selectedGw, setSelectedGw] = useState<number>(startGw);
  const [selectedNode, setSelectedNode] = useState<SquadPlayerNode | null>(null);
  const [swapSource, setSwapSource] = useState<SquadPlayerNode | null>(null);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [optimizationBanner, setOptimizationBanner] =
    useState<Omit<OptimizeManagedSquadResult, 'nextState'> | null>(null);

  useEffect(() => {
    setSelectedGw((prev) =>
      prev < startGw || prev > Math.min(38, startGw + 5) ? startGw : prev
    );
  }, [startGw]);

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
      targetGw: startGw,
      bank: Number(userTeam?.entry_history?.bank ?? bank ?? 0),
      freeTransfers: resolvedFreeTransfers,
      managerTransfers,
    });
  }, [
    userTeam,
    players,
    teams,
    fixtures,
    startGw,
    bank,
    managerHistory,
    managerTransfers,
    freeTransfers,
  ]);

  useEffect(() => {
    if (initialSquad) {
      setPlanState(
        createInitialMultiGwPlan({
          startGw,
          horizon: 6,
          baseSquad: initialSquad,
          usedChipsHistory: Array.isArray(managerHistory?.chips)
            ? managerHistory.chips
            : [],
        })
      );
      setSelectedGw(startGw);
      setSwapSource(null);
      setSwapError(null);
      setOptimizationBanner(null);
    }
  }, [initialSquad, startGw, managerHistory?.chips]);

  const computedPlan = useMemo(() => {
    if (!planState || !teams.length) return null;
    return computeMultiGwPlan(
      planState,
      teams as FPLTeamRaw[],
      (fixtures || []) as FPLFixtureRaw[]
    );
  }, [planState, teams, fixtures]);

  const activeWeek = useMemo(() => {
    if (!computedPlan?.weeks.length) return null;
    return (
      computedPlan.weeks.find((w) => w.gw === selectedGw) ??
      computedPlan.weeks[0]
    );
  }, [computedPlan, selectedGw]);

  const animateLayout = () => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  };

  const handleSelectGw = (gw: number) => {
    if (gw === selectedGw) return;
    animateLayout();
    setSelectedGw(gw);
    setSwapSource(null);
    setSwapError(null);
    setOptimizationBanner(null);
  };

  const handlePlayerPress = (pitchPlayer: TeamPitchPlayer) => {
    if (!activeWeek || !planState) return;
    const node = [...activeWeek.starting, ...activeWeek.bench].find(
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
        activeWeek.starting,
        activeWeek.bench,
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
      setPlanState((prev) =>
        prev ? planSwapInGw(prev, activeWeek.gw, starter.id, benchPlayer.id) : prev
      );
      setSwapSource(null);
      setSwapError(null);
      return;
    }

    setSelectedNode(node);
    setActionSheetVisible(true);
  };

  const handleStartSwap = () => {
    if (!selectedNode) return;
    setActionSheetVisible(false);
    setSwapSource(selectedNode);
    setSwapError(null);
  };

  const handleMakeCaptain = () => {
    if (!activeWeek || !selectedNode || selectedNode.isBenched) return;
    animateLayout();
    setPlanState((prev) =>
      prev ? planCaptainInGw(prev, activeWeek.gw, selectedNode.id) : prev
    );
    setActionSheetVisible(false);
  };

  const handleMakeViceCaptain = () => {
    if (!activeWeek || !selectedNode || selectedNode.isBenched) return;
    animateLayout();
    setPlanState((prev) =>
      prev ? planViceCaptainInGw(prev, activeWeek.gw, selectedNode.id) : prev
    );
    setActionSheetVisible(false);
  };

  const handleOpenTransferPicker = () => {
    setActionSheetVisible(false);
    setPickerQuery('');
    setPickerVisible(true);
  };

  const handleSelectReplacement = (candidate: ReplacementCandidate) => {
    if (!activeWeek || !selectedNode) return;
    animateLayout();
    setPlanState((prev) =>
      prev ? planTransferInGw(prev, activeWeek.gw, selectedNode.id, candidate) : prev
    );
    setPickerVisible(false);
    setSelectedNode(null);
  };

  const handleUndo = () => {
    if (!planState || planState.historyStack.length === 0) return;
    animateLayout();
    setPlanState(undoMultiGwPlan(planState));
    setSwapSource(null);
    setSwapError(null);
    setOptimizationBanner(null);
  };

  const handleResetFull = () => {
    if (!planState) return;
    animateLayout();
    setPlanState(resetFullPlan(planState));
    setSwapSource(null);
    setSwapError(null);
    setOptimizationBanner(null);
  };

  const handleResetCurrentGw = () => {
    if (!planState || !activeWeek) return;
    animateLayout();
    setPlanState(resetGwPlan(planState, activeWeek.gw));
    setSwapSource(null);
    setSwapError(null);
    setOptimizationBanner(null);
  };

  const handleToggleChip = (chip: PlannerChip) => {
    if (!planState || !activeWeek) return;
    animateLayout();
    setPlanState((prev) =>
      prev ? toggleChipInGw(prev, activeWeek.gw, chip) : prev
    );
  };

  const handleOptimizeTeam = () => {
    if (!activeWeek || !teams.length) return;
    animateLayout();
    const result = optimizeManagedSquad({
      state: {
        starting: activeWeek.starting,
        bench: activeWeek.bench,
        bank: activeWeek.bank,
        freeTransfers: activeWeek.freeTransfersAvailable,
        transfersMade: activeWeek.transfersMade,
        extraTransferCost: activeWeek.hitCost,
        history: [],
      },
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGw: activeWeek.gw,
    });

    const startingIds = result.nextState.starting.map((p) => p.id);
    const benchIds = result.nextState.bench.map((p) => p.id);
    const captainId =
      result.nextState.starting.find((p) => p.is_captain)?.id ?? startingIds[0];
    const viceCaptainId =
      result.nextState.starting.find((p) => p.is_vice_captain)?.id ??
      startingIds[1] ??
      captainId;

    setPlanState((prev) =>
      prev
        ? planOptimizeInGw(
            prev,
            activeWeek.gw,
            startingIds,
            benchIds,
            captainId,
            viceCaptainId
          )
        : prev
    );
    setSwapSource(null);
    setSwapError(null);
    setOptimizationBanner({
      formation: result.formation,
      beforeXP: result.beforeXP,
      afterXP: result.afterXP,
      xpGain: result.xpGain,
      captainName: result.captainName,
      viceCaptainName: result.viceCaptainName,
    });
  };

  const replacementList = useMemo(() => {
    if (!pickerVisible || !activeWeek || !selectedNode) return [];
    const allSquad = [...activeWeek.starting, ...activeWeek.bench];
    const eligible = getEligibleReplacements({
      allPlayers: players as FPLPlayerRaw[],
      squadPlayers: allSquad,
      outPlayer: selectedNode,
      bank: activeWeek.bank,
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      targetGw: activeWeek.gw,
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
  }, [pickerVisible, activeWeek, selectedNode, players, teams, fixtures, pickerQuery]);

  const pitchGroups = useMemo(() => {
    if (!activeWeek) {
      return {
        goalkeepers: [],
        defenders: [],
        midfielders: [],
        forwards: [],
        bench: [],
      };
    }

    return {
      goalkeepers: activeWeek.starting.filter((p) => p.element_type === 1),
      defenders: activeWeek.starting.filter((p) => p.element_type === 2),
      midfielders: activeWeek.starting.filter((p) => p.element_type === 3),
      forwards: activeWeek.starting.filter((p) => p.element_type === 4),
      bench: activeWeek.bench,
    };
  }, [activeWeek]);

  if (!teamId) {
    return <EnterTeamIdTextInput />;
  }

  const canUndo = Boolean(planState && planState.historyStack.length > 0);
  const hasAnyPlanEdits = Boolean(
    planState && Object.keys(planState.overridesByGw).length > 0
  );
  const formationStr = activeWeek ? activeWeek.formation : '—';
  const isBaseStartGw = Boolean(activeWeek && activeWeek.gw === startGw);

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
      onPress: handleStartSwap,
      visible: true,
    },
    {
      label: t('make_captain'),
      icon: 'star-outline',
      tint: colors.captain,
      onPress: handleMakeCaptain,
      visible: Boolean(selectedNode && !selectedNode.isBenched && !selectedNode.is_captain),
    },
    {
      label: t('make_vice_captain'),
      icon: 'ribbon-outline',
      onPress: handleMakeViceCaptain,
      visible: Boolean(
        selectedNode && !selectedNode.isBenched && !selectedNode.is_vice_captain
      ),
    },
    {
      label: t('transfer_out'),
      icon: 'swap-horizontal-outline',
      tint: colors.transferOut,
      onPress: handleOpenTransferPicker,
      visible: true,
    },
    {
      label: t('view_player_info'),
      icon: 'person-outline',
      onPress: () => {
        setActionSheetVisible(false);
        if (selectedNode) {
          navigation.navigate('PlayerInfo', {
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
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={() => fetchUserTeam(currentGameweek)}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <FplStatusBanner onRetry={() => fetchUserTeam(currentGameweek)} />

      {identity ? (
        <View style={styles.identityHeaderWrap}>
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
        </View>
      ) : null}

      {/* 6-GW Horizon Stepper */}
      {computedPlan ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gwStripContent}
        >
          {computedPlan.weeks.map((week) => {
            const isSelected = week.gw === activeWeek?.gw;
            const chipDef = PLANNER_CHIPS.find((c) => c.key === week.activeChip);
            return (
              <ScalePressable
                key={week.gw}
                onPress={() => handleSelectGw(week.gw)}
                haptic="selection"
                scaleTo={0.95}
              >
                <View
                  style={[
                    styles.gwPillCard,
                    shadows.sm,
                    {
                      backgroundColor: isSelected
                        ? colors.primary
                        : colors.surface,
                      borderColor: isSelected
                        ? colors.primary
                        : week.hasOverrides
                          ? colors.primary
                          : colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.gwPillTopRow}>
                    <Text
                      style={[
                        styles.gwPillTitle,
                        TabularNums,
                        {
                          color: isSelected
                            ? colors.primaryText
                            : colors.text,
                          writingDirection: 'ltr',
                        },
                      ]}
                    >
                      GW{week.gw}
                    </Text>
                    {chipDef ? (
                      <View
                        style={[
                          styles.gwMicroChip,
                          {
                            backgroundColor: isSelected
                              ? 'rgba(255,255,255,0.22)'
                              : colors.chipSoft,
                            borderRadius: radii.xs,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.gwMicroText,
                            {
                              color: isSelected
                                ? colors.primaryText
                                : colors.chip,
                            },
                          ]}
                        >
                          {t(chipDef.shortKey)}
                        </Text>
                      </View>
                    ) : week.hitCost > 0 ? (
                      <View
                        style={[
                          styles.gwMicroChip,
                          {
                            backgroundColor: isSelected
                              ? 'rgba(255,255,255,0.22)'
                              : colors.dangerSoft,
                            borderRadius: radii.xs,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.gwMicroText,
                            TabularNums,
                            {
                              color: isSelected
                                ? colors.primaryText
                                : colors.danger,
                            },
                          ]}
                        >
                          -{week.hitCost}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text
                    style={[
                      styles.gwPillXp,
                      TabularNums,
                      {
                        color: isSelected
                          ? 'rgba(255,255,255,0.9)'
                          : colors.primary,
                      },
                    ]}
                  >
                    {week.projectedXP.toFixed(1)} xP
                  </Text>
                </View>
              </ScalePressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={styles.headerBlock}>
        {/* 6-GW Cumulative Plan Summary */}
        {computedPlan ? (
          <View
            style={[
              styles.planSummaryCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.planMetricsGroup}>
              <View style={styles.planMetric}>
                <Text style={[typography.micro, { color: colors.textMuted }]}>
                  {t('cumulative_xp')}
                </Text>
                <Text
                  style={[
                    typography.captionMedium,
                    TabularNums,
                    { color: colors.text },
                  ]}
                >
                  {computedPlan.cumulativeProjectedXP.toFixed(1)}
                </Text>
              </View>

              <View style={[styles.planDivider, { backgroundColor: colors.hairline }]} />

              <View style={styles.planMetric}>
                <Text style={[typography.micro, { color: colors.textMuted }]}>
                  {t('total_hits')}
                </Text>
                <Text
                  style={[
                    typography.captionMedium,
                    TabularNums,
                    {
                      color:
                        computedPlan.totalHits > 0
                          ? colors.danger
                          : colors.text,
                    },
                  ]}
                >
                  {computedPlan.totalHits > 0
                    ? `-${computedPlan.totalHits}`
                    : '0'}
                </Text>
              </View>

              <View style={[styles.planDivider, { backgroundColor: colors.hairline }]} />

              <View style={styles.planMetric}>
                <Text style={[typography.micro, { color: colors.textMuted }]}>
                  {t('net_xp')}
                </Text>
                <Text
                  style={[
                    typography.captionMedium,
                    TabularNums,
                    { color: colors.primary },
                  ]}
                >
                  {computedPlan.cumulativeNetXP.toFixed(1)}
                </Text>
              </View>
            </View>

            <View style={styles.planResetActions}>
              {activeWeek?.hasOverrides ? (
                <ScalePressable
                  onPress={handleResetCurrentGw}
                  haptic="selection"
                  scaleTo={0.95}
                >
                  <View
                    style={[
                      styles.miniActionPill,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, { color: colors.textSecondary }]}>
                      {t('reset_gw')}
                    </Text>
                  </View>
                </ScalePressable>
              ) : null}
              {hasAnyPlanEdits ? (
                <ScalePressable
                  onPress={handleResetFull}
                  haptic="selection"
                  scaleTo={0.95}
                >
                  <View
                    style={[
                      styles.miniActionPill,
                      {
                        backgroundColor: colors.dangerSoft,
                        borderColor: colors.danger,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, { color: colors.danger }]}>
                      {t('reset_plan')}
                    </Text>
                  </View>
                </ScalePressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Per-GW Chip Activation Bar */}
        {planState && activeWeek ? (
          <View
            style={[
              styles.chipBarCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                typography.micro,
                TabularNums,
                { color: colors.textSecondary },
              ]}
            >
              {t('gw_chip_label', { gw: activeWeek.gw })}
            </Text>

            <View style={styles.chipPillsRow}>
              {PLANNER_CHIPS.map((chipDef) => {
                const isActive = activeWeek.activeChip === chipDef.key;
                const avail = getChipAvailability(
                  chipDef.key,
                  activeWeek.gw,
                  planState
                );
                const disabled = !isActive && !avail.available;

                return (
                  <ScalePressable
                    key={chipDef.key}
                    onPress={() => handleToggleChip(chipDef.key)}
                    disabled={disabled}
                    haptic="selection"
                    scaleTo={0.95}
                    style={styles.chipBtnWrap}
                  >
                    <View
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: isActive
                            ? colors.chip
                            : colors.surfaceSubtle,
                          borderColor: isActive
                            ? colors.chip
                            : colors.border,
                          borderRadius: radii.sm,
                          opacity: disabled ? 0.42 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name={chipDef.icon}
                        size={13}
                        color={isActive ? colors.primaryText : colors.textSecondary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.chipBtnLabel,
                          {
                            color: isActive ? colors.primaryText : colors.text,
                          },
                        ]}
                      >
                        {t(chipDef.shortKey)}
                      </Text>
                      {disabled && avail.usedGw ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.chipUsedTag,
                            TabularNums,
                            { color: colors.textMuted },
                          ]}
                        >
                          {t('chip_used_gw_short', { gw: avail.usedGw })}
                        </Text>
                      ) : null}
                    </View>
                  </ScalePressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeWeek?.activeChip === 'freehit' ||
        activeWeek?.activeChip === 'wildcard' ? (
          <View
            style={[
              styles.chipNoticeBanner,
              {
                backgroundColor: colors.chipSoft,
                borderColor: colors.chip,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="information-circle" size={16} color={colors.chip} />
            <Text
              style={[
                typography.caption,
                {
                  color: colors.chip,
                  flex: 1,
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                },
              ]}
            >
              {activeWeek.activeChip === 'freehit'
                ? t('free_hit_reverts_note')
                : t('wildcard_active_note')}
            </Text>
          </View>
        ) : null}

        {/* Planner KPI Card */}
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
              {t('remaining_bank')}
            </Text>
            <Text style={[typography.statValue, TabularNums, { color: colors.success }]}>
              £{((activeWeek?.bank ?? 0) / 10).toFixed(1)}m
            </Text>
          </View>

          <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

          <View style={styles.kpiCell}>
            <Text style={[typography.statLabel, { color: colors.textMuted }]}>
              {t('free_transfers')}
            </Text>
            <View style={styles.ftControlRow}>
              {isBaseStartGw ? (
                <ScalePressable
                  onPress={() =>
                    planState &&
                    setPlanState(
                      setPlanBaseFreeTransfers(
                        planState,
                        planState.baseSquad.freeTransfers - 1
                      )
                    )
                  }
                  disabled={!planState || planState.baseSquad.freeTransfers <= 1}
                  haptic="selection"
                  hitSlop={6}
                >
                  <View
                    style={[
                      styles.ftStepBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                        borderRadius: radii.xs,
                        opacity:
                          !planState || planState.baseSquad.freeTransfers <= 1
                            ? 0.35
                            : 1,
                      },
                    ]}
                  >
                    <Ionicons name="remove" size={12} color={colors.text} />
                  </View>
                </ScalePressable>
              ) : null}

              <Text style={[typography.statValue, TabularNums, { color: colors.primary }]}>
                {activeWeek
                  ? activeWeek.activeChip === 'wildcard' ||
                    activeWeek.activeChip === 'freehit'
                    ? '∞'
                    : `${Math.max(0, activeWeek.freeTransfersAvailable - activeWeek.transfersMade)}/${activeWeek.freeTransfersAvailable}`
                  : '—'}
              </Text>

              {isBaseStartGw ? (
                <ScalePressable
                  onPress={() =>
                    planState &&
                    setPlanState(
                      setPlanBaseFreeTransfers(
                        planState,
                        planState.baseSquad.freeTransfers + 1
                      )
                    )
                  }
                  disabled={!planState || planState.baseSquad.freeTransfers >= 5}
                  haptic="selection"
                  hitSlop={6}
                >
                  <View
                    style={[
                      styles.ftStepBtn,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                        borderRadius: radii.xs,
                        opacity:
                          !planState || planState.baseSquad.freeTransfers >= 5
                            ? 0.35
                            : 1,
                      },
                    ]}
                  >
                    <Ionicons name="add" size={12} color={colors.text} />
                  </View>
                </ScalePressable>
              ) : null}
            </View>
          </View>

          <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

          <View style={styles.kpiCell}>
            <Text style={[typography.statLabel, { color: colors.textMuted }]}>
              {t('transfer_cost')}
            </Text>
            <Text
              style={[
                typography.statValue,
                TabularNums,
                {
                  color:
                    (activeWeek?.hitCost ?? 0) > 0
                      ? colors.danger
                      : colors.text,
                },
              ]}
            >
              {activeWeek && activeWeek.hitCost > 0
                ? `-${activeWeek.hitCost}`
                : '0'}
            </Text>
          </View>

          <View style={[styles.kpiDivider, { backgroundColor: colors.hairline }]} />

          <View style={styles.kpiCell}>
            <Text style={[typography.statLabel, { color: colors.textMuted }]}>
              {t('formation')}
            </Text>
            <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
              {formationStr}
            </Text>
          </View>
        </View>

        {/* Optimize / Undo / Reset Controls */}
        <View style={styles.controlsRow}>
          <ScalePressable
            onPress={handleOptimizeTeam}
            disabled={!activeWeek}
            haptic="light"
            style={styles.optimizeFlex}
          >
            <View
              style={[
                styles.controlBtn,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                  borderRadius: radii.md,
                  opacity: activeWeek ? 1 : 0.5,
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
            style={styles.controlFlex}
          >
            <View
              style={[
                styles.controlBtn,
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
            onPress={handleResetFull}
            disabled={!hasAnyPlanEdits}
            haptic="light"
            style={styles.controlFlex}
          >
            <View
              style={[
                styles.controlBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  opacity: hasAnyPlanEdits ? 1 : 0.45,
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

        {optimizationBanner && (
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
            <View style={styles.optBannerBody}>
              <View style={styles.optBannerTop}>
                <View style={styles.optTitleRow}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[typography.captionMedium, { color: colors.success }]}>
                    {t('team_optimized')}
                  </Text>
                </View>
                <View
                  style={[
                    styles.optGainPill,
                    {
                      backgroundColor: colors.surface,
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
                    {optimizationBanner.xpGain > 0
                      ? `+${optimizationBanner.xpGain.toFixed(1)} xP (${optimizationBanner.beforeXP.toFixed(1)} → ${optimizationBanner.afterXP.toFixed(1)})`
                      : `${t('optimize_already_best')} (${optimizationBanner.afterXP.toFixed(1)} xP)`}
                  </Text>
                </View>
              </View>
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.text,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('optimize_summary', {
                  formation: optimizationBanner.formation,
                  captain: optimizationBanner.captainName,
                  vice: optimizationBanner.viceCaptainName,
                })}
              </Text>
            </View>
            <ScalePressable
              onPress={() => setOptimizationBanner(null)}
              haptic="selection"
              hitSlop={8}
            >
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </ScalePressable>
          </View>
        )}

        {swapSource && (
          <View
            style={[
              styles.swapBanner,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.swapBannerLeft}>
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

      {isLoading && !activeWeek ? (
        <SkeletonList count={5} />
      ) : activeWeek ? (
        <TeamPitch
          cardMode="opponent"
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

      {/* Player Action Sheet */}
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
                      size={20}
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

      {/* Filtered Replacement Picker Sheet */}
      <BottomSheetModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title={t('choose_replacement')}
        subtitle={
          selectedNode && activeWeek
            ? `${t('replacing')} ${selectedNode.web_name} (${selectedNode.position}) · ${t('available_budget_label')}: £${((activeWeek.bank + selectedNode.selling_price) / 10).toFixed(1)}m`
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
                  <PlayerImage width={36} height={44} image={item.code} />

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
                      <Text
                        style={[
                          typography.captionMedium,
                          TabularNums,
                          { color: colors.text },
                        ]}
                      >
                        £{(item.now_cost / 10).toFixed(1)}m
                      </Text>
                    </View>
                  </View>

                  <FdrPill
                    difficulty={item.next_opponent_fdr || 3}
                    label={item.next_opponent_label}
                    size="sm"
                  />

                  <View
                    style={[
                      styles.xpPill,
                      {
                        backgroundColor: colors.primarySoft,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, TabularNums, { color: colors.primary }]}>
                      {item.xp_5gw.toFixed(1)} xP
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
  identityHeaderWrap: {
    paddingHorizontal: 16,
  },
  identityPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  gwStripContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  gwPillCard: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 78,
    gap: 3,
  },
  gwPillTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  gwPillTitle: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 12,
  },
  gwMicroChip: {
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  gwMicroText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 9,
  },
  gwPillXp: {
    fontFamily: FontFamilies.bodyMedium,
    fontSize: 11,
  },
  headerBlock: {
    paddingHorizontal: 16,
    gap: 10,
  },
  planSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
    flexWrap: 'wrap',
  },
  planMetricsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  planMetric: {
    gap: 1,
  },
  planDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  planResetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniActionPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipBarCard: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  chipPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chipBtnWrap: {
    flex: 1,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipBtnLabel: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 11,
  },
  chipUsedTag: {
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 9,
  },
  chipNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  ftControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ftStepBtn: {
    width: 20,
    height: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  controlFlex: {
    flex: 1,
  },
  optimizeFlex: {
    flex: 1.4,
  },
  optBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  optBannerBody: {
    flex: 1,
    gap: 4,
  },
  optBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  optTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  optGainPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  controlBtn: {
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  swapBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 8,
  },
  swapBannerLeft: {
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

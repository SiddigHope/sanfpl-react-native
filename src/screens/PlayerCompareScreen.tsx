import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FontFamilies, getFdrColors, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { TranslationKey } from '@/src/i18n/translations';
import { fetchPlayerDetails } from '../api/fpl';
import PlayerImage from '../components/PlayerImage';
import {
  BottomSheetModal,
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  Skeleton,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useWatchlistStore } from '../stores/watchlistStore';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';
import { normalize } from '../utils/normalizePlayerName';
import {
  buildPlayerCompareRows,
  buildPlayerNext5Fixtures,
  buildSetPieceCompareRows,
  extractRecentGwPoints,
  pickDefaultComparePeer,
  type CompareMetricGroup,
  type RecentGwPoint,
} from '../utils/playerCompareUtils';
import { buildXPContext, type FPLPlayerRaw } from '../utils/xpEngine';

type PositionFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
const POSITION_FILTERS: PositionFilter[] = ['ALL', 'GK', 'DEF', 'MID', 'FWD'];
const POSITION_BY_TYPE: Record<number, Exclude<PositionFilter, 'ALL'>> = {
  1: 'GK',
  2: 'DEF',
  3: 'MID',
  4: 'FWD',
};

interface SummaryEntryState {
  loading: boolean;
  error: boolean;
  history: RecentGwPoint[];
}

const METRIC_GROUP_CONFIG: {
  group: CompareMetricGroup;
  titleKey: TranslationKey;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}[] = [
  {
    group: 'price_ownership',
    titleKey: 'compare_group_price_ownership',
    icon: 'pricetag-outline',
  },
  {
    group: 'projections',
    titleKey: 'compare_group_projections',
    icon: 'sparkles-outline',
  },
  {
    group: 'attack_creativity',
    titleKey: 'compare_group_attack',
    icon: 'flash-outline',
  },
  {
    group: 'reliability_defense',
    titleKey: 'compare_group_reliability',
    icon: 'shield-checkmark-outline',
  },
];

export default function PlayerCompareScreen({ route }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    players,
    teams,
    events,
    fixtures,
    currentGameweek,
    nextGameweek,
    isLoading,
    fetchGlobalData,
  } = useFPLStore();
  const { watchedIds, hydrateWatchlist, toggleWatchlist } = useWatchlistStore();

  useEffect(() => {
    hydrateWatchlist();
  }, [hydrateWatchlist]);

  const initialPlayerId: number | undefined =
    route?.params?.initialPlayerId != null
      ? Number(route.params.initialPlayerId)
      : undefined;

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSlotIndex, setPickerSlotIndex] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState<PositionFilter>('ALL');
  const [summariesById, setSummariesById] = useState<
    Record<number, SummaryEntryState>
  >({});

  const requestedIdsRef = useRef<Set<number>>(new Set());
  const isMountedRef = useRef(true);
  const lastRouteIdRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (players.length === 0) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  const playerById = useMemo(() => {
    const map = new Map<number, any>();
    for (const player of players) {
      map.set(player.id, player);
    }
    return map;
  }, [players]);

  const teamById = useMemo(() => {
    const map = new Map<number, any>();
    for (const team of teams) {
      map.set(team.id, team);
    }
    return map;
  }, [teams]);

  // Initialize or update selection when players load or initialPlayerId param changes
  useEffect(() => {
    if (players.length === 0) return;

    const validInitial =
      initialPlayerId && playerById.has(initialPlayerId)
        ? playerById.get(initialPlayerId)
        : undefined;

    if (
      validInitial &&
      lastRouteIdRef.current !== validInitial.id
    ) {
      lastRouteIdRef.current = validInitial.id;
      const peer = pickDefaultComparePeer(validInitial, players);
      setSelectedIds(peer ? [validInitial.id, peer.id] : [validInitial.id]);
      return;
    }

    if (selectedIds.length === 0) {
      const sorted = [...players].sort(
        (a, b) => Number(b.total_points || 0) - Number(a.total_points || 0)
      );
      if (validInitial) {
        const peer = pickDefaultComparePeer(validInitial, players);
        setSelectedIds(peer ? [validInitial.id, peer.id] : [validInitial.id]);
      } else if (sorted.length >= 2) {
        setSelectedIds([sorted[0].id, sorted[1].id]);
      } else if (sorted.length === 1) {
        setSelectedIds([sorted[0].id]);
      }
    }
  }, [players, playerById, initialPlayerId, selectedIds.length]);

  // Fetch element-summary/{id}/ for recent 5-GW sparklines
  useEffect(() => {
    for (const id of selectedIds) {
      if (!id || requestedIdsRef.current.has(id)) continue;
      requestedIdsRef.current.add(id);

      setSummariesById((prev) => ({
        ...prev,
        [id]: { loading: true, error: false, history: [] },
      }));

      fetchPlayerDetails(id)
        .then((data) => {
          if (!isMountedRef.current) return;
          setSummariesById((prev) => ({
            ...prev,
            [id]: {
              loading: false,
              error: false,
              history: extractRecentGwPoints(data, 5),
            },
          }));
        })
        .catch(() => {
          if (!isMountedRef.current) return;
          setSummariesById((prev) => ({
            ...prev,
            [id]: { loading: false, error: true, history: [] },
          }));
        });
    }
  }, [selectedIds]);

  const targetGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const xpContext = useMemo(
    () => buildXPContext(teams, fixtures, targetGw),
    [teams, fixtures, targetGw]
  );

  const selectedPlayers: FPLPlayerRaw[] = useMemo(() => {
    return selectedIds
      .map((id) => playerById.get(id))
      .filter(Boolean);
  }, [selectedIds, playerById]);

  const compareRows = useMemo(
    () => buildPlayerCompareRows(selectedPlayers, targetGw, xpContext),
    [selectedPlayers, targetGw, xpContext]
  );

  const setPieceRows = useMemo(
    () => buildSetPieceCompareRows(selectedPlayers),
    [selectedPlayers]
  );

  const next5FixturesByPlayer = useMemo(
    () =>
      selectedPlayers.map((player) =>
        buildPlayerNext5Fixtures(player.team, targetGw, xpContext)
      ),
    [selectedPlayers, targetGw, xpContext]
  );

  const maxSparklinePoints = useMemo(() => {
    let maxVal = 10;
    for (const p of selectedPlayers) {
      const history = summariesById[p.id]?.history ?? [];
      for (const item of history) {
        if (item.totalPoints > maxVal) maxVal = item.totalPoints;
      }
    }
    return maxVal;
  }, [selectedPlayers, summariesById]);

  const filteredPickerPlayers = useMemo(() => {
    const query = normalize(searchQuery.trim());
    return [...players]
      .filter((p) => {
        if (positionFilter !== 'ALL') {
          if (POSITION_BY_TYPE[p.element_type] !== positionFilter) return false;
        }
        if (!query) return true;
        const teamShort = teamById.get(p.team)?.short_name ?? '';
        const teamName = teamById.get(p.team)?.name ?? '';
        return (
          normalize(p.web_name).includes(query) ||
          normalize(`${p.first_name ?? ''} ${p.second_name ?? ''}`).includes(
            query
          ) ||
          normalize(teamShort).includes(query) ||
          normalize(teamName).includes(query)
        );
      })
      .sort((a, b) => Number(b.total_points || 0) - Number(a.total_points || 0))
      .slice(0, 80);
  }, [players, searchQuery, positionFilter, teamById]);

  const openPickerForSlot = (slotIndex: number) => {
    setPickerSlotIndex(slotIndex);
    setSearchQuery('');
    setPickerVisible(true);
  };

  const handleSelectPickerPlayer = (playerId: number) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      if (pickerSlotIndex >= next.length) {
        if (!next.includes(playerId) && next.length < 3) {
          next.push(playerId);
        }
        return next;
      }
      next[pickerSlotIndex] = playerId;
      return next;
    });
    setPickerVisible(false);
  };

  const handleRemoveSlot = (slotIndex: number) => {
    setSelectedIds((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((_, idx) => idx !== slotIndex);
    });
  };

  const labelColWidth = selectedPlayers.length >= 3 ? 104 : 124;

  const renderPlayerColumnsHeader = () => (
    <View
      style={[
        styles.matrixHeaderRow,
        {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
        },
      ]}
    >
      <View style={{ width: labelColWidth }} />
      {selectedPlayers.map((p) => (
        <View key={p.id} style={styles.matrixValueCol}>
          <Text
            numberOfLines={1}
            style={[
              typography.micro,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                writingDirection: 'ltr',
              },
            ]}
          >
            {p.web_name}
          </Text>
        </View>
      ))}
    </View>
  );

  if (isLoading && players.length === 0) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, paddingTop: 16 },
        ]}
      >
        <SkeletonList count={6} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <FplStatusBanner onRetry={fetchGlobalData} />

      {/* Selected Players Header Cards */}
      <View style={styles.slotsSection}>
        <View style={styles.slotsRow}>
          {selectedPlayers.map((player, index) => {
            const team = teamById.get(player.team);
            const pos = POSITION_BY_TYPE[player.element_type] ?? 'MID';

            return (
              <ScalePressable
                key={`${player.id}-${index}`}
                onPress={() => openPickerForSlot(index)}
                haptic="selection"
                scaleTo={0.97}
                style={styles.slotCardWrap}
              >
                <View
                  style={[
                    styles.slotCard,
                    shadows.sm,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Pressable
                    onPress={(e: any) => {
                      e?.stopPropagation?.();
                      toggleWatchlist(player.id);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('watchlist_add')}
                    style={styles.watchCornerBtn}
                  >
                    <Ionicons
                      name={watchedIds.includes(player.id) ? 'star' : 'star-outline'}
                      size={16}
                      color={
                        watchedIds.includes(player.id)
                          ? colors.warning
                          : colors.textMuted
                      }
                    />
                  </Pressable>

                  {selectedPlayers.length >= 3 ? (
                    <Pressable
                      onPress={(e: any) => {
                        e?.stopPropagation?.();
                        handleRemoveSlot(index);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Remove player"
                      style={styles.removeBtn}
                    >
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={colors.textMuted}
                      />
                    </Pressable>
                  ) : null}

                  <PlayerImage image={player.code} width={44} height={54} />

                  <View style={styles.slotBadges}>
                    <PositionBadge position={pos} />
                    <Text
                      style={[
                        typography.micro,
                        { color: colors.textSecondary, writingDirection: 'ltr' },
                      ]}
                    >
                      {team?.short_name ?? '—'}
                    </Text>
                  </View>

                  <Text
                    numberOfLines={1}
                    style={[
                      typography.bodySemibold,
                      {
                        color: colors.text,
                        textAlign: 'center',
                        writingDirection: 'ltr',
                      },
                    ]}
                  >
                    {player.web_name}
                  </Text>

                  <Text
                    style={[
                      typography.captionMedium,
                      TabularNums,
                      { color: colors.primary },
                    ]}
                  >
                    £{(Number(player.now_cost || 0) / 10).toFixed(1)}m
                  </Text>

                  <View style={styles.swapHintRow}>
                    <Ionicons
                      name="swap-horizontal"
                      size={11}
                      color={colors.textMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.swapHintText, { color: colors.textMuted }]}
                    >
                      {t('swap_player')}
                    </Text>
                  </View>
                </View>
              </ScalePressable>
            );
          })}
        </View>

        {selectedPlayers.length < 3 && players.length >= 3 ? (
          <ScalePressable
            onPress={() => openPickerForSlot(selectedPlayers.length)}
            haptic="selection"
            scaleTo={0.97}
          >
            <View
              style={[
                styles.addThirdBtn,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.border,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Ionicons name="add-circle-outline" size={16} color={colors.primary} />
              <Text style={[typography.captionMedium, { color: colors.primary }]}>
                {t('add_third_player')}
              </Text>
            </View>
          </ScalePressable>
        ) : null}
      </View>

      {/* Metric Group Cards */}
      {METRIC_GROUP_CONFIG.map((cfg) => {
        const rows = compareRows.filter((r) => r.group === cfg.group);
        if (rows.length === 0) return null;

        return (
          <View
            key={cfg.group}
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
            <SectionHeader title={t(cfg.titleKey)} icon={cfg.icon} />
            {renderPlayerColumnsHeader()}

            <View>
              {rows.map((row, rowIdx) => {
                const isLast = rowIdx === rows.length - 1;
                const labelText =
                  row.labelKey === 'next_gw_xp_label'
                    ? t('next_gw_xp_label', { gw: targetGw })
                    : t(row.labelKey);

                return (
                  <View
                    key={row.key}
                    style={[
                      styles.metricRow,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={2}
                      style={[
                        typography.caption,
                        {
                          width: labelColWidth,
                          color: colors.textSecondary,
                          writingDirection: isRTL ? 'rtl' : 'ltr',
                        },
                      ]}
                    >
                      {labelText}
                    </Text>

                    {row.formattedValues.map((val, idx) => {
                      const isWinner = row.winnerIndices.includes(idx);
                      return (
                        <View key={idx} style={styles.matrixValueCol}>
                          <View
                            style={[
                              styles.valuePill,
                              isWinner && {
                                backgroundColor: colors.successSoft,
                                borderColor: colors.success,
                                borderWidth: StyleSheet.hairlineWidth,
                                borderRadius: radii.xs,
                              },
                            ]}
                          >
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.valueText,
                                TabularNums,
                                {
                                  color: isWinner ? colors.success : colors.text,
                                  fontFamily: isWinner
                                    ? FontFamilies.bodySemiBold
                                    : FontFamilies.bodyMedium,
                                },
                              ]}
                            >
                              {val}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}

      {/* Set Pieces Card */}
      {setPieceRows.length > 0 ? (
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
          <SectionHeader
            title={t('compare_group_set_pieces')}
            icon="flag-outline"
          />
          {renderPlayerColumnsHeader()}
          <View>
            {setPieceRows.map((row, rowIdx) => {
              const isLast = rowIdx === setPieceRows.length - 1;
              return (
                <View
                  key={row.key}
                  style={[
                    styles.metricRow,
                    !isLast && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.hairline,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={2}
                    style={[
                      typography.caption,
                      {
                        width: labelColWidth,
                        color: colors.textSecondary,
                        writingDirection: isRTL ? 'rtl' : 'ltr',
                      },
                    ]}
                  >
                    {t(row.labelKey)}
                  </Text>
                  {row.formattedValues.map((val, idx) => {
                    const isWinner = row.winnerIndices.includes(idx);
                    return (
                      <View key={idx} style={styles.matrixValueCol}>
                        <View
                          style={[
                            styles.valuePill,
                            isWinner && {
                              backgroundColor: colors.successSoft,
                              borderColor: colors.success,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderRadius: radii.xs,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.valueText,
                              TabularNums,
                              {
                                color: isWinner ? colors.success : colors.text,
                                fontFamily: isWinner
                                  ? FontFamilies.bodySemiBold
                                  : FontFamilies.bodyMedium,
                              },
                            ]}
                          >
                            {val}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Next 5 Fixtures FDR Strip */}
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
        <SectionHeader
          title={t('compare_group_fixtures')}
          icon="calendar-outline"
        />

        <View style={styles.fixturesContainer}>
          {selectedPlayers.map((player, pIdx) => {
            const slots = next5FixturesByPlayer[pIdx] ?? [];
            const isLast = pIdx === selectedPlayers.length - 1;

            return (
              <View
                key={player.id}
                style={[
                  styles.fixturePlayerBlock,
                  !isLast && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.hairline,
                    paddingBottom: 10,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    typography.captionMedium,
                    { color: colors.text, writingDirection: 'ltr' },
                  ]}
                >
                  {player.web_name}
                </Text>

                <View style={styles.fdrStripRow}>
                  {slots.map((slot) => (
                    <View key={slot.event} style={styles.fdrSlotCol}>
                      <Text
                        style={[
                          styles.fdrGwLabel,
                          TabularNums,
                          { color: colors.textMuted, writingDirection: 'ltr' },
                        ]}
                      >
                        GW{slot.event}
                      </Text>

                      {slot.isBlank ? (
                        <View
                          style={[
                            styles.fdrStripTile,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.border,
                              borderRadius: radii.xs,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.fdrStripText,
                              { color: colors.textMuted, writingDirection: 'ltr' },
                            ]}
                          >
                            BGW
                          </Text>
                        </View>
                      ) : slot.isDouble ? (
                        <View style={styles.fdrDoubleCol}>
                          {slot.items.slice(0, 2).map((item, itemIdx) => {
                            const fdr = getFdrColors(item.difficulty, colors);
                            return (
                              <View
                                key={itemIdx}
                                style={[
                                  styles.fdrDoubleMini,
                                  {
                                    backgroundColor: fdr.background,
                                    borderColor: fdr.border,
                                    borderRadius: radii.xs - 1,
                                  },
                                ]}
                              >
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.fdrDoubleText,
                                    { color: fdr.text, writingDirection: 'ltr' },
                                  ]}
                                >
                                  {item.opponentShortName} ({item.isHome ? 'H' : 'A'})
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        (() => {
                          const item = slot.items[0];
                          const fdr = getFdrColors(item.difficulty, colors);
                          return (
                            <View
                              style={[
                                styles.fdrStripTile,
                                {
                                  backgroundColor: fdr.background,
                                  borderColor: fdr.border,
                                  borderRadius: radii.xs,
                                },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.fdrStripText,
                                  { color: fdr.text, writingDirection: 'ltr' },
                                ]}
                              >
                                {item.opponentShortName} ({item.isHome ? 'H' : 'A'})
                              </Text>
                            </View>
                          );
                        })()
                      )}
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Recent 5-GW Points Sparkline */}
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
        <SectionHeader
          title={t('compare_group_recent_form')}
          icon="bar-chart-outline"
        />

        <View style={styles.sparklineList}>
          {selectedPlayers.map((player, pIdx) => {
            const summary = summariesById[player.id];
            const history = summary?.history ?? [];
            const total5 = history.reduce((sum, h) => sum + h.totalPoints, 0);
            const isLast = pIdx === selectedPlayers.length - 1;

            return (
              <View
                key={player.id}
                style={[
                  styles.sparklinePlayerRow,
                  !isLast && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.hairline,
                    paddingBottom: 12,
                  },
                ]}
              >
                <View style={styles.sparklineHeader}>
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.captionMedium,
                      { color: colors.text, writingDirection: 'ltr' },
                    ]}
                  >
                    {player.web_name}
                  </Text>
                  {!summary?.loading && history.length > 0 ? (
                    <View
                      style={[
                        styles.recentTotalPill,
                        {
                          backgroundColor: colors.primarySoft,
                          borderRadius: radii.pill,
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
                        {t('recent_5gw_total', { pts: total5 })}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {summary?.loading ? (
                  <View style={styles.sparkBarsSkeleton}>
                    {[0, 1, 2, 3, 4].map((idx) => (
                      <Skeleton
                        key={idx}
                        width={42}
                        height={38}
                        borderRadius={radii.xs}
                      />
                    ))}
                  </View>
                ) : history.length === 0 ? (
                  <Text
                    style={[typography.caption, { color: colors.textMuted }]}
                  >
                    {t('recent_history_unavailable')}
                  </Text>
                ) : (
                  <View style={styles.sparkBarsRow}>
                    {history.map((entry) => {
                      const heightRatio =
                        maxSparklinePoints > 0
                          ? Math.max(0, entry.totalPoints) / maxSparklinePoints
                          : 0;
                      const barHeight = Math.max(6, Math.round(heightRatio * 42));
                      const barColor =
                        entry.totalPoints >= 8
                          ? colors.success
                          : entry.totalPoints >= 4
                            ? colors.primary
                            : colors.textMuted;

                      return (
                        <View key={entry.round} style={styles.sparkBarCol}>
                          <Text
                            style={[
                              styles.sparkPointText,
                              TabularNums,
                              { color: colors.text },
                            ]}
                          >
                            {entry.totalPoints}
                          </Text>
                          <View
                            style={[
                              styles.sparkBarTrack,
                              { backgroundColor: colors.surfaceSubtle },
                            ]}
                          >
                            <View
                              style={[
                                styles.sparkBarFill,
                                {
                                  height: barHeight,
                                  backgroundColor: barColor,
                                  borderRadius: 4,
                                },
                              ]}
                            />
                          </View>
                          <Text
                            style={[
                              styles.sparkGwText,
                              TabularNums,
                              { color: colors.textMuted, writingDirection: 'ltr' },
                            ]}
                          >
                            GW{entry.round}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Player Picker Bottom Sheet Modal */}
      <BottomSheetModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title={t('select_player')}
      >
        <View style={styles.pickerContent}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('search_player_placeholder')}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.searchInput,
                {
                  color: colors.text,
                  textAlign: isRTL ? 'right' : 'left',
                },
              ]}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={colors.textMuted}
                />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.posPillsRow}>
            {POSITION_FILTERS.map((pos) => {
              const isActive = positionFilter === pos;
              return (
                <ScalePressable
                  key={pos}
                  onPress={() => setPositionFilter(pos)}
                  haptic="selection"
                  scaleTo={0.95}
                  style={styles.posPillWrap}
                >
                  <View
                    style={[
                      styles.posPill,
                      {
                        backgroundColor: isActive
                          ? colors.primary
                          : colors.surfaceSubtle,
                        borderColor: isActive ? colors.primary : colors.border,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.micro,
                        {
                          color: isActive
                            ? colors.primaryText
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {pos === 'ALL' ? t('all') : pos}
                    </Text>
                  </View>
                </ScalePressable>
              );
            })}
          </View>

          <FlatList
            data={filteredPickerPlayers}
            keyExtractor={(item) => item.id.toString()}
            style={styles.pickerList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const team = teamById.get(item.team);
              const pos = POSITION_BY_TYPE[item.element_type] ?? 'MID';
              const isAlreadySelected =
                selectedIds.includes(item.id) &&
                selectedIds[pickerSlotIndex] !== item.id;

              return (
                <ScalePressable
                  onPress={() => handleSelectPickerPlayer(item.id)}
                  disabled={isAlreadySelected}
                  haptic="selection"
                  scaleTo={0.985}
                >
                  <View
                    style={[
                      styles.pickerRow,
                      {
                        borderBottomColor: colors.hairline,
                        opacity: isAlreadySelected ? 0.45 : 1,
                      },
                    ]}
                  >
                    <PlayerImage image={item.code} size={36} />
                    <View style={styles.pickerInfo}>
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.bodySemibold,
                          { color: colors.text, writingDirection: 'ltr' },
                        ]}
                      >
                        {item.web_name}
                      </Text>
                      <View style={styles.pickerMeta}>
                        <PositionBadge position={pos} />
                        <Text
                          style={[
                            typography.caption,
                            {
                              color: colors.textSecondary,
                              writingDirection: 'ltr',
                            },
                          ]}
                        >
                          {team?.short_name ?? '—'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.pickerStats}>
                      {isAlreadySelected ? (
                        <View
                          style={[
                            styles.selectedTag,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderRadius: radii.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              { color: colors.textMuted },
                            ]}
                          >
                            {t('selected_label')}
                          </Text>
                        </View>
                      ) : (
                        <>
                          <Text
                            style={[
                              typography.bodySemibold,
                              TabularNums,
                              { color: colors.primary },
                            ]}
                          >
                            {item.total_points} {t('pts_short')}
                          </Text>
                          <Text
                            style={[
                              typography.caption,
                              TabularNums,
                              { color: colors.textSecondary },
                            ]}
                          >
                            £{(Number(item.now_cost || 0) / 10).toFixed(1)}m
                          </Text>
                        </>
                      )}
                    </View>
                  </View>
                </ScalePressable>
              );
            }}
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
    padding: 14,
    paddingBottom: 36,
    gap: 12,
  },
  slotsSection: {
    gap: 8,
  },
  slotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  slotCardWrap: {
    flex: 1,
    minWidth: 0,
  },
  slotCard: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  removeBtn: {
    position: 'absolute',
    top: 6,
    end: 6,
    zIndex: 2,
  },
  watchCornerBtn: {
    position: 'absolute',
    top: 6,
    start: 6,
    zIndex: 2,
  },
  slotBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  swapHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  swapHintText: {
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 10,
  },
  addThirdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  matrixHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    gap: 6,
  },
  matrixValueCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 6,
  },
  valuePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    minWidth: 46,
    alignItems: 'center',
  },
  valueText: {
    fontSize: 12.5,
  },
  fixturesContainer: {
    gap: 10,
  },
  fixturePlayerBlock: {
    gap: 6,
  },
  fdrStripRow: {
    flexDirection: 'row',
    gap: 4,
  },
  fdrSlotCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    minWidth: 0,
  },
  fdrGwLabel: {
    fontFamily: FontFamilies.bodyMedium,
    fontSize: 10,
  },
  fdrStripTile: {
    width: '100%',
    height: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  fdrStripText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10,
  },
  fdrDoubleCol: {
    width: '100%',
    gap: 2,
  },
  fdrDoubleMini: {
    width: '100%',
    height: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  fdrDoubleText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 8.5,
  },
  sparklineList: {
    gap: 12,
  },
  sparklinePlayerRow: {
    gap: 8,
  },
  sparklineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recentTotalPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sparkBarsSkeleton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  sparkBarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  sparkBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  sparkPointText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 11,
  },
  sparkBarTrack: {
    width: '72%',
    height: 44,
    borderRadius: 6,
    justifyContent: 'flex-end',
    alignItems: 'center',
    overflow: 'hidden',
  },
  sparkBarFill: {
    width: '100%',
  },
  sparkGwText: {
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 10,
  },
  pickerContent: {
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamilies.bodyRegular,
    fontSize: 14,
    paddingVertical: 2,
  },
  posPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  posPillWrap: {
    flex: 1,
  },
  posPill: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerList: {
    maxHeight: 360,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pickerInfo: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  pickerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickerStats: {
    alignItems: 'flex-end',
    gap: 2,
  },
  selectedTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
});

import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import PlayerImage from '../components/PlayerImage';
import {
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useWatchlistStore } from '../stores/watchlistStore';
import { formatCompactTransfers } from '../utils/fplHelpers';
import { normalize } from '../utils/normalizePlayerName';
import {
  buildPriceChangeList,
  type PriceChangePlayerItem,
  type PriceChangeSort,
  type PriceChangeTab,
} from '../utils/priceChangeUtils';

type Position = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
const POSITIONS: Position[] = ['ALL', 'GK', 'DEF', 'MID', 'FWD'];
const DEFAULT_MAX_ITEMS = 80;

export default function PriceChangesScreen({ navigation, route }: any) {
  const { t, isRTL } = useLanguage();
  const { colors, radii, shadows, typography } = useTheme();
  const { players, teams, isLoading, fetchGlobalData } = useFPLStore();
  const { watchedIds, hydrateWatchlist, toggleWatchlist } = useWatchlistStore();

  useEffect(() => {
    hydrateWatchlist();
  }, [hydrateWatchlist]);

  const [activeTab, setActiveTab] = useState<PriceChangeTab>(
    route?.params?.initialTab === 'falls' ? 'falls' : 'rises'
  );
  const [sortBy, setSortBy] = useState<PriceChangeSort>(
    route?.params?.sortBy === 'transfers' ? 'transfers' : 'target'
  );
  const [selectedPosition, setSelectedPosition] = useState<Position>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (route?.params?.initialTab === 'rises' || route?.params?.initialTab === 'falls') {
      setActiveTab(route.params.initialTab);
    }
    if (route?.params?.sortBy === 'target' || route?.params?.sortBy === 'transfers') {
      setSortBy(route.params.sortBy);
    }
  }, [route?.params?.initialTab, route?.params?.sortBy]);

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  const enrichedList = useMemo(
    () => buildPriceChangeList(players, teams),
    [players, teams]
  );

  const tabOptions: SegmentedOption<PriceChangeTab>[] = useMemo(
    () => [
      { value: 'rises', label: t('predicted_rises'), icon: 'trending-up' },
      { value: 'falls', label: t('predicted_falls'), icon: 'trending-down' },
    ],
    [t]
  );

  const tabPlayers = useMemo(() => {
    const q = normalize(searchQuery.trim());
    return enrichedList.filter((item) => {
      const matchesTab =
        activeTab === 'rises'
          ? item.direction === 'rise' && (item.transfersIn > 0 || item.alreadyChanged)
          : item.direction === 'fall' && (item.transfersOut > 0 || item.alreadyChanged);

      if (!matchesTab) return false;
      if (selectedPosition !== 'ALL' && item.position !== selectedPosition) {
        return false;
      }
      if (q) {
        const matchesName = normalize(item.web_name).includes(q);
        const matchesTeam = normalize(item.team_short_name).includes(q);
        if (!matchesName && !matchesTeam) return false;
      }
      return true;
    });
  }, [enrichedList, activeTab, selectedPosition, searchQuery]);

  const sortedPlayers = useMemo(() => {
    const sorted = [...tabPlayers].sort((a, b) => {
      if (sortBy === 'transfers') {
        return activeTab === 'rises'
          ? b.transfersIn - a.transfersIn || b.netTransfers - a.netTransfers
          : b.transfersOut - a.transfersOut || a.netTransfers - b.netTransfers;
      }
      if (a.alreadyChanged !== b.alreadyChanged) {
        return a.alreadyChanged ? -1 : 1;
      }
      if (b.targetPercent !== a.targetPercent) {
        return b.targetPercent - a.targetPercent;
      }
      return activeTab === 'rises'
        ? b.netTransfers - a.netTransfers
        : a.netTransfers - b.netTransfers;
    });

    return searchQuery.trim() ? sorted : sorted.slice(0, DEFAULT_MAX_ITEMS);
  }, [tabPlayers, sortBy, activeTab, searchQuery]);

  const summaryCounts = useMemo(() => {
    let nearTarget = 0;
    let changedCount = 0;
    for (const item of tabPlayers) {
      if (item.targetPercent >= 90 && !item.alreadyChanged) {
        nearTarget += 1;
      }
      if (item.alreadyChanged) {
        changedCount += 1;
      }
    }
    return { nearTarget, changedCount };
  }, [tabPlayers]);

  const renderCard = ({ item }: { item: PriceChangePlayerItem }) => {
    const isRise = activeTab === 'rises';
    const accentColor = isRise ? colors.priceRise : colors.priceFall;
    const softColor = isRise ? colors.priceRiseSoft : colors.priceFallSoft;
    const priceMillions = (item.now_cost / 10).toFixed(1);
    const changeAmount = (Math.abs(item.costChangeEvent) / 10).toFixed(1);
    const barPct = `${Math.round(item.progressFill * 100)}%` as `${number}%`;

    const statusText = item.alreadyChanged
      ? item.costChangeEvent > 0
        ? t('risen_today', { amount: changeAmount })
        : t('fallen_today', { amount: changeAmount })
      : isRise
        ? t('percent_to_rise', { pct: item.targetPercent })
        : t('percent_to_fall', { pct: item.targetPercent });

    const transferDisplay =
      sortBy === 'transfers'
        ? isRise
          ? `+${formatCompactTransfers(item.transfersIn)}`
          : `-${formatCompactTransfers(item.transfersOut)}`
        : formatCompactTransfers(item.netTransfers, true);

    return (
      <ScalePressable
        onPress={() =>
          navigation.navigate('PlayerInfo', {
            playerId: item.id,
            playerName: item.web_name,
          })
        }
        haptic="selection"
        scaleTo={0.985}
        style={styles.cardWrap}
      >
        <View
          style={[
            styles.card,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: item.alreadyChanged ? accentColor : colors.border,
              borderWidth: item.alreadyChanged ? 1.2 : StyleSheet.hairlineWidth,
              borderRadius: radii.md,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View
              style={[
                styles.avatarBox,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.hairline,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <PlayerImage width={38} height={46} image={item.code} />
            </View>

            <View style={styles.identityCol}>
              <Text
                numberOfLines={1}
                style={[typography.bodySemibold, { color: colors.text }]}
              >
                {item.web_name}
              </Text>
              <View style={styles.metaRow}>
                <Text
                  style={[
                    typography.captionMedium,
                    { color: colors.textSecondary },
                  ]}
                >
                  {item.team_short_name}
                </Text>
                <PositionBadge position={item.position} />
                <Text
                  style={[
                    typography.caption,
                    TabularNums,
                    { color: colors.textMuted },
                  ]}
                >
                  {item.selected_by_percent}%
                </Text>
              </View>
            </View>

            <View style={styles.metricsCol}>
              <Text
                style={[
                  typography.bodySemibold,
                  TabularNums,
                  { color: colors.text },
                ]}
              >
                £{priceMillions}m
              </Text>
              <Text
                style={[
                  typography.captionMedium,
                  TabularNums,
                  { color: accentColor },
                ]}
              >
                {transferDisplay}
              </Text>
            </View>

            <Pressable
              onPress={(e: any) => {
                e?.stopPropagation?.();
                toggleWatchlist(item.id);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('watchlist_add')}
              style={styles.watchStarBtn}
            >
              <Ionicons
                name={watchedIds.includes(item.id) ? 'star' : 'star-outline'}
                size={18}
                color={
                  watchedIds.includes(item.id)
                    ? colors.warning
                    : colors.textMuted
                }
              />
            </Pressable>
          </View>

          <View style={styles.progressSection}>
            <View style={styles.progressLabelRow}>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: softColor,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Ionicons
                  name={isRise ? 'trending-up' : 'trending-down'}
                  size={12}
                  color={accentColor}
                />
                <Text
                  style={[
                    typography.micro,
                    TabularNums,
                    { color: accentColor },
                  ]}
                >
                  {statusText}
                </Text>
              </View>

              <Text
                style={[
                  typography.captionMedium,
                  TabularNums,
                  { color: accentColor },
                ]}
              >
                {item.targetPercent}%
              </Text>
            </View>

            <View
              style={[
                styles.track,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <View
                style={[
                  styles.fill,
                  {
                    width: barPct,
                    backgroundColor: accentColor,
                    borderRadius: radii.pill,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      </ScalePressable>
    );
  };

  const renderHeader = () => (
    <View
      style={[
        styles.headerWrap,
        {
          backgroundColor: colors.background,
          borderBottomColor: colors.hairline,
        },
      ]}
    >
      <SegmentedControl
        options={tabOptions}
        value={activeTab}
        onChange={setActiveTab}
      />

      <View
        style={[
          styles.searchBar,
          {
            backgroundColor: colors.surface,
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
          placeholder={t('search_player_or_team')}
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={styles.filterRow}>
        <View style={styles.posRow}>
          {POSITIONS.map((pos) => {
            const isActive = pos === selectedPosition;
            return (
              <ScalePressable
                key={pos}
                onPress={() => setSelectedPosition(pos)}
                haptic="selection"
                scaleTo={0.96}
                style={styles.posWrap}
              >
                <View
                  style={[
                    styles.posChip,
                    {
                      backgroundColor: isActive
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                      borderColor: isActive ? colors.primary : colors.border,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: isActive ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {pos === 'ALL' ? t('all') : pos}
                  </Text>
                </View>
              </ScalePressable>
            );
          })}
        </View>

        <ScalePressable
          onPress={() =>
            setSortBy((prev) => (prev === 'target' ? 'transfers' : 'target'))
          }
          haptic="selection"
          scaleTo={0.96}
        >
          <View
            style={[
              styles.sortPill,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Ionicons name="swap-vertical" size={14} color={colors.primary} />
            <Text style={[typography.micro, { color: colors.text }]}>
              {sortBy === 'target' ? t('sort_target_pct') : t('sort_gw_transfers')}
            </Text>
          </View>
        </ScalePressable>
      </View>

      <View
        style={[
          styles.summaryStrip,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.md,
          },
        ]}
      >
        <View style={styles.summaryCell}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {t('near_change_count')}
          </Text>
          <Text
            style={[
              typography.statValue,
              TabularNums,
              {
                color:
                  activeTab === 'rises' ? colors.priceRise : colors.priceFall,
              },
            ]}
          >
            {summaryCounts.nearTarget}
          </Text>
        </View>

        <View
          style={[styles.summaryDivider, { backgroundColor: colors.hairline }]}
        />

        <View style={styles.summaryCell}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {t('changed_this_gw')}
          </Text>
          <Text
            style={[typography.statValue, TabularNums, { color: colors.text }]}
          >
            {summaryCounts.changedCount}
          </Text>
        </View>
      </View>
    </View>
  );

  if (isLoading && players.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {renderHeader()}
        <View style={styles.loadingWrap}>
          <SkeletonList count={6} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {renderHeader()}
      <FplStatusBanner onRetry={fetchGlobalData} />

      <FlatList
        data={sortedPlayers}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderCard}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={fetchGlobalData}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons
              name="analytics-outline"
              size={32}
              color={colors.textMuted}
            />
            <Text style={[typography.bodyMedium, { color: colors.text }]}>
              {t('no_price_movers')}
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textSecondary, textAlign: 'center' },
              ]}
            >
              {t('no_price_movers_sub')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  posRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  posWrap: {
    flex: 1,
  },
  posChip: {
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summaryCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
    marginHorizontal: 10,
  },
  loadingWrap: {
    paddingTop: 12,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 10,
  },
  cardWrap: {
    width: '100%',
  },
  card: {
    padding: 12,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarBox: {
    width: 42,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  identityCol: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricsCol: {
    alignItems: 'flex-end',
    gap: 3,
  },
  progressSection: {
    gap: 6,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  track: {
    height: 6,
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    gap: 8,
  },
  watchStarBtn: {
    padding: 4,
    marginStart: 2,
  },
});

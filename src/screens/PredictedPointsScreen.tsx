import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import PlayerImage from '../components/PlayerImage';
import {
  FdrPill,
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useEnrichedPlayers } from '../utils/fplCalculations';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';
import useNav from '../utils/navigationHelper';

const INITIAL_DISPLAY_COUNT = 10;

type PositionFilter = 'All' | 'GK' | 'DEF' | 'MID' | 'FWD';

export const PredictedPointsScreen = () => {
  const { navigate } = useNav();
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const [selectedPosition, setSelectedPosition] = useState<PositionFilter>('All');
  const [showAll, setShowAll] = useState(false);

  const positionOptions: SegmentedOption<PositionFilter>[] = useMemo(
    () => [
      { value: 'All', label: t('all') },
      { value: 'GK', label: 'GK' },
      { value: 'DEF', label: 'DEF' },
      { value: 'MID', label: 'MID' },
      { value: 'FWD', label: 'FWD' },
    ],
    [t]
  );

  const {
    players,
    teams,
    events,
    fixtures,
    currentGameweek,
    nextGameweek,
    isLoading,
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

  const filteredPlayers = useMemo(() => {
    let filtered = [...enrichedPlayers]
      .filter((player: any) => player.minutes > 0)
      .sort((a: any, b: any) => b.predicted_points - a.predicted_points);

    if (selectedPosition !== 'All') {
      filtered = filtered.filter((player: any) => player.position === selectedPosition);
    }

    return filtered;
  }, [enrichedPlayers, selectedPosition]);

  const displayedPlayers = showAll
    ? filteredPlayers
    : filteredPlayers.slice(0, INITIAL_DISPLAY_COUNT);

  const handlePositionChange = (pos: PositionFilter) => {
    setSelectedPosition(pos);
    setShowAll(false);
  };

  const renderPlayerItem = ({ item }: { item: any }) => (
    <ScalePressable
      onPress={() =>
        navigate('PlayerInfo', { playerId: item.id, playerName: item.web_name })
      }
      haptic="selection"
      scaleTo={0.98}
      style={styles.cardWrap}
    >
      <View
        style={[
          styles.playerCard,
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
            styles.avatarFrame,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.hairline,
              borderRadius: radii.sm,
            },
          ]}
        >
          <PlayerImage image={item.code} width={42} height={52} />
        </View>

        <View style={styles.playerContent}>
          <View style={styles.topRow}>
            <View style={styles.nameRow}>
              <Text
                numberOfLines={1}
                style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}
              >
                {item.web_name}
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {item.team_short_name}
              </Text>
            </View>
            <PositionBadge position={item.position} compact />
          </View>

          <View style={[styles.metricsRow, { borderTopColor: colors.hairline }]}>
            <View
              style={[
                styles.predictedPill,
                {
                  backgroundColor: colors.primarySoft,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[typography.statLabel, { color: colors.primary }]}>
                {t('xpts_short')}
              </Text>
              <Text style={[styles.metricValue, TabularNums, { color: colors.primary }]}>
                {Number(item.predicted_points || 0).toFixed(1)}
              </Text>
            </View>

            <View style={styles.metricCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('form')}
              </Text>
              <Text style={[styles.metricValue, TabularNums, { color: colors.text }]}>
                {item.form}
              </Text>
            </View>

            <View style={styles.metricCell}>
              <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                {t('fdr')}
              </Text>
              <FdrPill difficulty={item.fixture_difficulty} size="sm" />
            </View>
          </View>
        </View>
      </View>
    </ScalePressable>
  );

  if (isLoading && !players.length) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 16 }]}>
        <SkeletonList count={6} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FplStatusBanner />
      <View style={styles.filterPad}>
        <SegmentedControl
          options={positionOptions}
          value={selectedPosition}
          onChange={handlePositionChange}
        />
      </View>

      <FlatList
        data={displayedPlayers}
        renderItem={renderPlayerItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <Text
            style={[
              typography.caption,
              TabularNums,
              styles.resultsCount,
              {
                color: colors.textSecondary,
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {t('showing_players_count', {
              shown: displayedPlayers.length,
              total: filteredPlayers.length,
            })}
          </Text>
        }
        ListFooterComponent={
          !showAll && filteredPlayers.length > INITIAL_DISPLAY_COUNT ? (
            <ScalePressable
              onPress={() => setShowAll(true)}
              haptic="selection"
              scaleTo={0.97}
              style={styles.seeMoreWrap}
            >
              <View
                style={[
                  styles.seeMoreBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[typography.captionMedium, TabularNums, { color: colors.primary }]}>
                  {t('see_more', { count: filteredPlayers.length - INITIAL_DISPLAY_COUNT })}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.primary} />
              </View>
            </ScalePressable>
          ) : null
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
  },
  filterPad: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  listContainer: {
    paddingBottom: 32,
  },
  resultsCount: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 8,
  },
  cardWrap: {
    marginHorizontal: 16,
    marginVertical: 5,
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 3,
    paddingHorizontal: 2,
    overflow: 'hidden',
  },
  playerContent: {
    flex: 1,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  predictedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metricCell: {
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  seeMoreWrap: {
    alignItems: 'center',
    paddingTop: 12,
  },
  seeMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

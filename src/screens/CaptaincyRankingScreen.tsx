import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import PlayerImage from '../components/PlayerImage';
import {
  FdrPill,
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SectionHeader,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { useEnrichedPlayers } from '../utils/fplCalculations';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';
import useNav from '../utils/navigationHelper';

const INITIAL_DISPLAY_COUNT = 10;

export const CaptaincyRankingScreen = () => {
  const { navigate } = useNav();
  const { colors, radii, shadows, typography } = useTheme();
  const { t } = useLanguage();
  const [showAll, setShowAll] = useState(false);

  const {
    players,
    teams,
    events,
    fixtures,
    teamId,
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

  const rankedPlayers = useMemo(() => {
    return [...enrichedPlayers]
      .filter((player: any) => player.minutes > 0)
      .sort((a: any, b: any) => b.captain_score - a.captain_score);
  }, [enrichedPlayers]);

  const displayedPlayers = showAll
    ? rankedPlayers
    : rankedPlayers.slice(0, INITIAL_DISPLAY_COUNT);

  const getRankBadgeStyle = (rank: number) => {
    if (rank === 1) return { bg: colors.captain, text: colors.captainText };
    if (rank === 2) return { bg: colors.viceCaptain, text: colors.viceCaptainText };
    if (rank === 3) return { bg: colors.primarySoft, text: colors.primary };
    return { bg: colors.surfaceSubtle, text: colors.textSecondary };
  };

  const renderPlayerItem = ({ item, index }: { item: any; index: number }) => {
    const rank = index + 1;
    const rankStyle = getRankBadgeStyle(rank);

    return (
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
              borderColor: rank === 1 ? colors.captain : colors.border,
              borderWidth: rank === 1 ? 1.5 : StyleSheet.hairlineWidth,
              borderRadius: radii.md,
            },
          ]}
        >
          <View
            style={[
              styles.rankPill,
              { backgroundColor: rankStyle.bg, borderRadius: radii.sm },
            ]}
          >
            <Text style={[typography.captionMedium, TabularNums, { color: rankStyle.text }]}>
              #{rank}
            </Text>
          </View>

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
            <PlayerImage image={item.code} width={46} height={58} />
          </View>

          <View style={styles.playerInfo}>
            <View style={styles.topRow}>
              <View style={styles.nameCluster}>
                <Text
                  numberOfLines={1}
                  style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}
                >
                  {item.web_name}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {item.team_short_name}
                </Text>
                <PositionBadge position={item.position} compact />
              </View>

              <FdrPill
                difficulty={item.fixture_difficulty}
                label={t('fdr_label', { value: item.fixture_difficulty })}
                size="sm"
              />
            </View>

            <View style={[styles.metricsRow, { borderTopColor: colors.hairline }]}>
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
                  {t('xpts_short')}
                </Text>
                <Text style={[styles.metricValue, TabularNums, { color: colors.text }]}>
                  {Number(item.predicted_points || 0).toFixed(1)}
                </Text>
              </View>

              <View
                style={[
                  styles.scoreBadge,
                  {
                    backgroundColor: colors.primarySoft,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[typography.statLabel, { color: colors.primary }]}>
                  {t('captaincy_score')}
                </Text>
                <Text style={[styles.metricValue, TabularNums, { color: colors.primary }]}>
                  {Number(item.captain_score || 0).toFixed(2)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </ScalePressable>
    );
  };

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
      <FlatList
        data={displayedPlayers}
        renderItem={renderPlayerItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            {!teamId ? <EnterTeamIdTextInput compact /> : null}
            <SectionHeader
              title={t('captaincy_rankings')}
              subtitle={t('captaincy_rankings_sub')}
              icon="ribbon-outline"
            />
          </View>
        }
        ListFooterComponent={
          !showAll && rankedPlayers.length > INITIAL_DISPLAY_COUNT ? (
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
                  {t('see_more', { count: rankedPlayers.length - INITIAL_DISPLAY_COUNT })}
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
  headerWrap: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  listContainer: {
    paddingBottom: 32,
  },
  cardWrap: {
    marginHorizontal: 16,
    marginVertical: 5,
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  rankPill: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 3,
    paddingHorizontal: 2,
    overflow: 'hidden',
  },
  playerInfo: {
    flex: 1,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  nameCluster: {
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
    gap: 8,
  },
  metricCell: {
    gap: 2,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'flex-end',
    gap: 1,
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

import { Ionicons } from '@expo/vector-icons';
import { type RouteProp, useRoute } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { fetchPlayerDetails } from '../api/fpl';
import PlayerImage from '../components/PlayerImage';
import {
  FdrPill,
  ScalePressable,
  SectionHeader,
  SkeletonList,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';

type RouteParams = {
  playerId: number;
  fixtureId: number;
  player: any;
};

export const PlayerFixtureInfo = () => {
  const route = useRoute<RouteProp<{ params: RouteParams }, 'params'>>();
  const { playerId, fixtureId: initialFixtureId, player: playerInfo } = route.params;
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();

  const { teams, isLoading, fixtures, currentGameweek } = useFPLStore();
  const [playerData, setPlayerData] = useState<any>(null);
  const [fixtureIndex, setFixtureIndex] = useState(0);
  const [isFetching, setIsFetching] = useState(true);

  useEffect(() => {
    const fetchPlayerData = async () => {
      try {
        setIsFetching(true);
        const data = await fetchPlayerDetails(playerId);
        setPlayerData(data);
      } catch (error) {
        console.error('Error fetching player fixture data:', error);
      } finally {
        setIsFetching(false);
      }
    };
    if (playerId) {
      fetchPlayerData();
    } else {
      setIsFetching(false);
    }
  }, [playerId]);

  const fixtureHistory = useMemo(() => playerData?.history || [], [playerData]);

  useEffect(() => {
    if (!fixtureHistory.length) return;
    const index = fixtureHistory.findIndex(
      (f: any) => f.round === initialFixtureId
    );
    if (index !== -1) setFixtureIndex(index);
  }, [fixtureHistory, initialFixtureId]);

  const nextFixtures = useMemo(() => {
    if (!playerInfo) return [];
    return (fixtures || [])
      .filter(
        (f: any) =>
          (f.team_h === playerInfo.team || f.team_a === playerInfo.team) &&
          f.event >= currentGameweek
      )
      .slice(0, 5)
      .map((f: any) => {
        const isHome = f.team_h === playerInfo.team;
        const opponent = teams.find((tm) => tm.id === (isHome ? f.team_a : f.team_h));
        return {
          event: f.event,
          opponent: opponent?.short_name || '',
          isHome,
          difficulty: isHome ? f.team_h_difficulty : f.team_a_difficulty,
        };
      });
  }, [fixtures, playerInfo, teams, currentGameweek]);

  const currentFixture = fixtureHistory[fixtureIndex];

  const handlePrev = () =>
    setFixtureIndex((prev) => (prev > 0 ? prev - 1 : prev));

  const handleNext = () =>
    setFixtureIndex((prev) =>
      prev < fixtureHistory.length - 1 ? prev + 1 : prev
    );

  const team = useMemo(() => {
    return teams.find((tm) => tm.id === currentFixture?.opponent_team);
  }, [teams, currentFixture]);

  const renderStatTile = (label: string, value: any, accent?: string) => (
    <View
      key={label}
      style={[
        styles.statTile,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.hairline,
          borderRadius: radii.md,
        },
      ]}
    >
      <Text style={[typography.statLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text
        style={[
          typography.statValue,
          TabularNums,
          { color: accent ?? colors.text },
        ]}
      >
        {value ?? '—'}
      </Text>
    </View>
  );

  if (isLoading || isFetching) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 16 }]}>
        <SkeletonList count={4} />
      </View>
    );
  }

  if (!currentFixture) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
        <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
          {t('no_fixture_data')}
        </Text>
      </View>
    );
  }

  const canPrev = fixtureIndex > 0;
  const canNext = fixtureIndex < fixtureHistory.length - 1;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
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
          disabled={!canPrev}
          haptic="selection"
          scaleTo={0.92}
        >
          <View
            style={[
              styles.stepBtn,
              {
                backgroundColor: colors.surfaceSubtle,
                borderRadius: radii.pill,
                opacity: canPrev ? 1 : 0.35,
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
          GW{currentFixture.round} {t('vs')} {team?.short_name || '—'}
        </Text>

        <ScalePressable
          onPress={handleNext}
          disabled={!canNext}
          haptic="selection"
          scaleTo={0.92}
        >
          <View
            style={[
              styles.stepBtn,
              {
                backgroundColor: colors.surfaceSubtle,
                borderRadius: radii.pill,
                opacity: canNext ? 1 : 0.35,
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

      <View
        style={[
          styles.heroCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View
          style={[
            styles.avatarFrame,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.hairline,
              borderRadius: radii.md,
            },
          ]}
        >
          <PlayerImage image={playerInfo?.code} width={84} height={106} />
        </View>

        <View style={styles.playerDetails}>
          <Text style={[typography.h2, { color: colors.text }]}>
            {playerInfo?.web_name ?? 'Player'}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {currentFixture.was_home ? t('vs') : t('at')} {team?.name || '—'}
          </Text>

          <View
            style={[
              styles.pointsBadge,
              {
                backgroundColor: colors.primarySoft,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text style={[typography.statLabel, { color: colors.primary }]}>
              {t('gw_pts')}
            </Text>
            <Text style={[typography.h2, TabularNums, { color: colors.primary }]}>
              {currentFixture.total_points}
            </Text>
          </View>
        </View>
      </View>

      {currentFixture.minutes === 0 && (
        <View
          style={[
            styles.benchCallout,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
          <Text
            style={[
              typography.caption,
              {
                color: colors.textSecondary,
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {t('did_not_play')}
          </Text>
        </View>
      )}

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
        <SectionHeader title={t('match_performance')} icon="stats-chart-outline" />
        <View style={styles.statsGrid}>
          {renderStatTile(t('minutes_played'), currentFixture.minutes)}
          {renderStatTile(t('goals'), currentFixture.goals_scored)}
          {renderStatTile(t('assists'), currentFixture.assists)}
          {renderStatTile(t('clean_sheets'), currentFixture.clean_sheets)}
          {renderStatTile(t('goals_conceded'), currentFixture.goals_conceded)}
          {renderStatTile(t('bonus'), currentFixture.bonus)}
          {renderStatTile(t('bps'), currentFixture.bps)}
          {renderStatTile(t('points'), currentFixture.total_points, colors.primary)}
        </View>
      </View>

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
        <SectionHeader title={t('next_5_fixtures')} icon="calendar-outline" />
        <View style={styles.fixturesList}>
          {nextFixtures.map((fixture: any, index: number) => (
            <View
              key={index}
              style={[
                styles.fixtureItem,
                index < nextFixtures.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <Text style={[typography.captionMedium, TabularNums, { color: colors.textSecondary, width: 52 }]}>
                GW{fixture.event}
              </Text>
              <Text style={[typography.bodyMedium, { color: colors.text, flex: 1 }]}>
                {fixture.isHome ? t('vs') : t('at')} {fixture.opponent}
              </Text>
              <FdrPill difficulty={fixture.difficulty} size="md" />
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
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
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  avatarFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 5,
    paddingHorizontal: 3,
    overflow: 'hidden',
  },
  playerDetails: {
    flex: 1,
    gap: 4,
  },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 4,
  },
  benchCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '48%',
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  fixturesList: {
    gap: 2,
  },
  fixtureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
});

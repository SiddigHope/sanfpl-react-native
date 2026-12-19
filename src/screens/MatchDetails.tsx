import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';
import TeamLogo from '../components/TeamLogo';
import { useFPLStore } from '../stores/fplStore';

export const MatchDetails = ({ route }: any) => {
  const { fixtureId } = route.params || {};
  const { colors, radii, shadows, typography } = useTheme();
  const { t, language, isRTL } = useLanguage();
  const { fixtures, teams, players, refreshFixtures } = useFPLStore();
  const [refreshing, setRefreshing] = useState(false);

  const refreshData = async () => {
    setRefreshing(true);
    try {
      await refreshFixtures();
    } finally {
      setRefreshing(false);
    }
  };

  const fixture = (fixtures || []).find((f: any) => f.id === fixtureId);
  const homeTeam: any = teams.find((tm) => tm.id === fixture?.team_h);
  const awayTeam: any = teams.find((tm) => tm.id === fixture?.team_a);

  const getPlayer = (id: number): any => players.find((p) => p.id === id) || {};

  const getStat = (identifier: string) => {
    const stat = fixture?.stats?.find((s: any) => s.identifier === identifier);
    return {
      home: stat?.h?.map((e: any) => ({ ...getPlayer(e.element), value: e.value })) || [],
      away: stat?.a?.map((e: any) => ({ ...getPlayer(e.element), value: e.value })) || [],
    };
  };

  const goals = getStat('goals_scored');
  const ownGoals = getStat('own_goals');
  const assists = getStat('assists');
  const yellow = getStat('yellow_cards');
  const red = getStat('red_cards');
  const saves = getStat('saves');
  const bonus = getStat('bonus');
  const bps = getStat('bps');
  const defensive = getStat('defensive_contribution');

  const kickoff = fixture
    ? new Date(fixture.kickoff_time).toLocaleString(
        language === 'ar' ? 'ar-EG' : 'en-GB',
        {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }
      )
    : '';

  const renderStatSection = (
    label: string,
    icon: IoniconsName,
    left: any[],
    right: any[],
    accent?: string
  ) => {
    if (!left.length && !right.length) return null;

    return (
      <View
        style={[
          styles.statCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.md,
          },
        ]}
      >
        <View style={[styles.statHeader, { borderBottomColor: colors.hairline }]}>
          <Ionicons name={icon} size={15} color={accent ?? colors.primary} />
          <Text style={[typography.captionMedium, { color: colors.text }]}>{label}</Text>
        </View>

        <View style={styles.statRow}>
          <View style={styles.side}>
            {left.map((p, i) => (
              <View key={i} style={styles.playerEventRow}>
                <Text numberOfLines={1} style={[typography.caption, { color: colors.text }]}>
                  {p.web_name}
                </Text>
                {p.value > 1 ? (
                  <Text style={[typography.micro, TabularNums, { color: colors.primary }]}>
                    ×{p.value}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          <View style={[styles.centerDivider, { backgroundColor: colors.hairline }]} />

          <View style={[styles.side, styles.rightSide]}>
            {right.map((p, i) => (
              <View key={i} style={[styles.playerEventRow, styles.rightEventRow]}>
                {p.value > 1 ? (
                  <Text style={[typography.micro, TabularNums, { color: colors.primary }]}>
                    ×{p.value}
                  </Text>
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[typography.caption, { color: colors.text, textAlign: 'right' }]}
                >
                  {p.web_name}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  };

  if (!fixture) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Ionicons name="football-outline" size={32} color={colors.textMuted} />
        <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
          {t('no_match_data')}
        </Text>
      </View>
    );
  }

  const notStarted = !fixture.started;
  const isLive = Boolean(fixture.started && !fixture.finished);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refreshData}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View
        style={[
          styles.heroCard,
          shadows.md,
          {
            backgroundColor: colors.surface,
            borderColor: isLive ? colors.live : colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View style={styles.heroMetaRow}>
          <Text style={[typography.captionMedium, TabularNums, { color: colors.textSecondary }]}>
            {t('gameweek', { gw: fixture.event })}
          </Text>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isLive
                  ? colors.liveSoft
                  : fixture.finished
                    ? colors.surfaceSubtle
                    : colors.primarySoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            {isLive && <View style={[styles.liveDot, { backgroundColor: colors.live }]} />}
            <Text
              style={[
                typography.micro,
                {
                  color: isLive
                    ? colors.live
                    : fixture.finished
                      ? colors.textSecondary
                      : colors.primary,
                },
              ]}
            >
              {isLive ? t('live') : fixture.finished ? t('full_time') : t('upcoming')}
            </Text>
          </View>
        </View>

        <View style={styles.scoreboard}>
          <View style={styles.teamCol}>
            <TeamLogo code={homeTeam?.code} size={50} alt />
            <Text style={[typography.subtitle, { color: colors.text }]}>
              {homeTeam?.short_name || '—'}
            </Text>
            <Text
              numberOfLines={1}
              style={[typography.caption, { color: colors.textSecondary, textAlign: 'center' }]}
            >
              {homeTeam?.name || ''}
            </Text>
          </View>

          <View
            style={[
              styles.scoreBadge,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Text style={[typography.display, TabularNums, { color: colors.text }]}>
              {isRTL
                ? `${fixture.team_a_score ?? '-'} : ${fixture.team_h_score ?? '-'}`
                : `${fixture.team_h_score ?? '-'} : ${fixture.team_a_score ?? '-'}`}
            </Text>
          </View>

          <View style={styles.teamCol}>
            <TeamLogo code={awayTeam?.code} size={50} alt />
            <Text style={[typography.subtitle, { color: colors.text }]}>
              {awayTeam?.short_name || '—'}
            </Text>
            <Text
              numberOfLines={1}
              style={[typography.caption, { color: colors.textSecondary, textAlign: 'center' }]}
            >
              {awayTeam?.name || ''}
            </Text>
          </View>
        </View>
      </View>

      {notStarted ? (
        <View
          style={[
            styles.upcomingCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <Ionicons name="time-outline" size={28} color={colors.primary} />
          <Text style={[typography.h3, { color: colors.text }]}>
            {t('match_not_started')}
          </Text>
          <Text style={[typography.body, TabularNums, { color: colors.textSecondary }]}>
            {kickoff}
          </Text>
        </View>
      ) : (
        <View style={styles.statsList}>
          {renderStatSection(t('goals'), 'football-outline', goals.home, goals.away, colors.success)}
          {renderStatSection(t('assists'), 'sparkles-outline', assists.home, assists.away, colors.primary)}
          {renderStatSection(t('own_goals'), 'alert-circle-outline', ownGoals.home, ownGoals.away, colors.danger)}
          {renderStatSection(t('yellow_cards'), 'card-outline', yellow.home, yellow.away, colors.warning)}
          {renderStatSection(t('red_cards'), 'ban-outline', red.home, red.away, colors.danger)}
          {renderStatSection(t('saves'), 'hand-left-outline', saves.home, saves.away, colors.info)}
          {renderStatSection(t('bonus'), 'star-outline', bonus.home, bonus.away, colors.captain)}
          {renderStatSection(t('bps'), 'analytics-outline', bps.home, bps.away)}
          {renderStatSection(t('defensive_contributions'), 'shield-outline', defensive.home, defensive.away)}
        </View>
      )}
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
    gap: 10,
  },
  heroCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 16,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  scoreboard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  teamCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  scoreBadge: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingCard: {
    padding: 28,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
  },
  statsList: {
    gap: 10,
  },
  statCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  side: {
    flex: 1,
    gap: 4,
  },
  rightSide: {
    alignItems: 'flex-end',
  },
  centerDivider: {
    width: StyleSheet.hairlineWidth,
    marginHorizontal: 10,
  },
  playerEventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rightEventRow: {
    justifyContent: 'flex-end',
  },
});

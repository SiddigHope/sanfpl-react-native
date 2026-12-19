import { Ionicons } from '@expo/vector-icons';
import moment from 'moment';
import React, { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import TeamLogo from '../components/TeamLogo';
import { FplStatusBanner, ScalePressable, SkeletonList } from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';

interface FixtureSection {
  title: string;
  data: any[];
}

export const FixturesScreen = ({ navigation }: any) => {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, language, isRTL } = useLanguage();
  const { fixtures, teams, events, currentGameweek, isLoading, refreshFixtures } =
    useFPLStore();
  const [weekOffset, setWeekOffset] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const maxGameweek = useMemo(() => {
    if (!Array.isArray(events) || events.length === 0) return 38;
    return Math.max(...events.map((e: any) => Number(e.id || 0)), 38);
  }, [events]);

  const defaultGameweek = useMemo(
    () => resolveDefaultFixturesGameweek(events, currentGameweek),
    [events, currentGameweek]
  );

  const activeGameweek = Math.min(
    maxGameweek,
    Math.max(1, defaultGameweek + weekOffset)
  );
  const getTeam = (id: number): any => teams.find((tm) => tm.id === id);

  const weekFixtures: FixtureSection[] = useMemo(() => {
    const gwFixtures = (fixtures || []).filter((f: any) => f.event === activeGameweek);
    const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
    const grouped = gwFixtures.reduce((acc: Record<string, any[]>, fixture: any) => {
      const date = new Date(fixture.kickoff_time).toLocaleDateString(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      });
      if (!acc[date]) acc[date] = [];
      acc[date].push(fixture);
      return acc;
    }, {});

    return Object.keys(grouped).map((date) => ({
      title: date,
      data: [...grouped[date]].sort(
        (a, b) => new Date(a.kickoff_time).getTime() - new Date(b.kickoff_time).getTime()
      ),
    }));
  }, [fixtures, activeGameweek, language]);

  const refreshData = async () => {
    setRefreshing(true);
    try {
      await refreshFixtures();
    } finally {
      setRefreshing(false);
    }
  };

  const handleNext = () =>
    setWeekOffset((p) => (activeGameweek < maxGameweek ? p + 1 : p));
  const handlePrev = () => setWeekOffset((p) => (activeGameweek > 1 ? p - 1 : p));

  const renderFixture = ({ item }: { item: any }) => {
    const home = getTeam(item.team_h);
    const away = getTeam(item.team_a);
    const isLive = Boolean(item.started && !item.finished);
    const isFinished = Boolean(item.finished);
    const isUpcoming = !item.started;

    return (
      <ScalePressable
        onPress={() => navigation.navigate('MatchDetails', { fixtureId: item.id })}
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
              borderColor: isLive ? colors.live : colors.border,
              borderWidth: isLive ? 1.5 : StyleSheet.hairlineWidth,
              borderRadius: radii.md,
            },
          ]}
        >
          <View style={styles.homeSide}>
            <Text
              numberOfLines={1}
              style={[typography.bodySemibold, { color: colors.text, textAlign: 'right' }]}
            >
              {home?.short_name || '—'}
            </Text>
            <TeamLogo code={home?.code} size={28} />
          </View>

          <View style={styles.centerSlot}>
            {isLive ? (
              <View style={styles.liveWrap}>
                <View
                  style={[
                    styles.liveBadge,
                    { backgroundColor: colors.liveSoft, borderRadius: radii.pill },
                  ]}
                >
                  <View style={[styles.liveDot, { backgroundColor: colors.live }]} />
                  <Text style={[typography.micro, { color: colors.live }]}>
                    {t('live')}
                  </Text>
                </View>
                <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                  {isRTL
                    ? `${item.team_a_score ?? 0} - ${item.team_h_score ?? 0}`
                    : `${item.team_h_score ?? 0} - ${item.team_a_score ?? 0}`}
                </Text>
              </View>
            ) : isFinished ? (
              <View
                style={[
                  styles.scorePill,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                  {isRTL
                    ? `${item.team_a_score ?? 0} - ${item.team_h_score ?? 0}`
                    : `${item.team_h_score ?? 0} - ${item.team_a_score ?? 0}`}
                </Text>
              </View>
            ) : isUpcoming ? (
              <View
                style={[
                  styles.scorePill,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text
                  style={[typography.captionMedium, TabularNums, { color: colors.textSecondary }]}
                >
                  {moment(item.kickoff_time).format('HH:mm')}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.awaySide}>
            <TeamLogo code={away?.code} size={28} />
            <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
              {away?.short_name || '—'}
            </Text>
          </View>
        </View>
      </ScalePressable>
    );
  };

  if (isLoading && !fixtures?.length) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: 16 }]}>
        <SkeletonList count={6} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FplStatusBanner onRetry={refreshData} />
      <View style={styles.tickerBannerWrap}>
        <ScalePressable
          onPress={() => navigation.navigate('FixtureTicker')}
          haptic="selection"
          scaleTo={0.98}
        >
          <View
            style={[
              styles.tickerBanner,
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
                styles.tickerIconBox,
                { backgroundColor: colors.primarySoft, borderRadius: radii.sm },
              ]}
            >
              <Ionicons name="apps-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.tickerBannerText}>
              <Text
                numberOfLines={1}
                style={[
                  typography.captionMedium,
                  {
                    color: colors.text,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('fixture_ticker')}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  typography.micro,
                  {
                    color: colors.textSecondary,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('quick_fixture_ticker_sub')}
              </Text>
            </View>
            <View
              style={[
                styles.tickerPill,
                { backgroundColor: colors.primarySoft, borderRadius: radii.pill },
              ]}
            >
              <Text style={[typography.micro, { color: colors.primary }]}>
                {t('fdr_ticker_shortcut')}
              </Text>
              <Ionicons
                name={isRTL ? 'chevron-back' : 'chevron-forward'}
                size={13}
                color={colors.primary}
              />
            </View>
          </View>
        </ScalePressable>
      </View>

      <View style={styles.stepperWrap}>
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
            disabled={activeGameweek <= 1}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: activeGameweek <= 1 ? 0.35 : 1,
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
            {t('gameweek', { gw: activeGameweek })}
          </Text>

          <ScalePressable
            onPress={handleNext}
            disabled={activeGameweek >= maxGameweek}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: activeGameweek >= maxGameweek ? 0.35 : 1,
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
      </View>

      <SectionList
        sections={weekFixtures}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={refreshData}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section: { title } }) => (
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
            <Text style={[typography.captionMedium, { color: colors.textSecondary }]}>
              {title}
            </Text>
          </View>
        )}
        renderItem={renderFixture}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="football-outline" size={30} color={colors.textMuted} />
            <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
              {t('no_fixtures_gw', { gw: activeGameweek })}
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tickerBannerWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  tickerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  tickerIconBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerBannerText: {
    flex: 1,
    gap: 1,
  },
  tickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  stepperWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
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
  list: {
    paddingBottom: 32,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  cardWrap: {
    marginHorizontal: 16,
    marginVertical: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 8,
  },
  homeSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  awaySide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 8,
  },
  centerSlot: {
    minWidth: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scorePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 68,
    alignItems: 'center',
  },
  liveWrap: {
    alignItems: 'center',
    gap: 3,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  emptyWrap: {
    padding: 40,
    alignItems: 'center',
    gap: 8,
  },
});

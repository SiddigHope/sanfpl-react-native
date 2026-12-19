import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FontFamilies, getFdrColors, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import TeamLogo from '../components/TeamLogo';
import {
  FplStatusBanner,
  ScalePressable,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  buildFixtureTickerMatrix,
  buildOwnedTeamCounts,
  type ClubTickerRow,
  type FdrLevel,
  type TickerDifficultyMode,
  type TickerGwCell,
  type TickerHorizon,
} from '../utils/fixtureTickerUtils';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';

const HEADER_HEIGHT = 36;
const ROW_HEIGHT = 54;
const PINNED_CLUB_WIDTH = 114;

export default function FixtureTickerScreen({ navigation }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    teams,
    fixtures,
    events,
    players,
    userTeam,
    teamId,
    currentGameweek,
    nextGameweek,
    isLoading,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const [horizon, setHorizon] = useState<TickerHorizon>(6);
  const [mode, setMode] = useState<TickerDifficultyMode>('overall');
  const [mySquadOnly, setMySquadOnly] = useState(false);

  useEffect(() => {
    if (teams.length === 0) {
      fetchGlobalData();
    }
  }, [teams.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId && !userTeam && currentGameweek > 0) {
      fetchUserTeam(currentGameweek);
    }
  }, [teamId, userTeam, currentGameweek, fetchUserTeam]);

  const startGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const ownedTeamCounts = useMemo(
    () => buildOwnedTeamCounts(userTeam?.picks, players),
    [userTeam?.picks, players]
  );

  const matrix = useMemo(
    () =>
      buildFixtureTickerMatrix(
        teams,
        fixtures,
        startGw,
        horizon,
        mode,
        ownedTeamCounts
      ),
    [teams, fixtures, startGw, horizon, mode, ownedTeamCounts]
  );

  const visibleRows: ClubTickerRow[] = useMemo(() => {
    if (!mySquadOnly) return matrix.rows;
    return matrix.rows.filter((row) => row.ownedPlayerCount > 0);
  }, [matrix.rows, mySquadOnly]);

  const horizonOptions: SegmentedOption<'3' | '6' | '10'>[] = useMemo(
    () => [
      { value: '3', label: t('next_3_gws') },
      { value: '6', label: t('next_6_gws') },
      { value: '10', label: t('next_10_gws') },
    ],
    [t]
  );

  const modeOptions: SegmentedOption<TickerDifficultyMode>[] = useMemo(
    () => [
      { value: 'overall', label: t('fdr_mode_overall'), icon: 'apps-outline' },
      { value: 'attack', label: t('fdr_mode_attack'), icon: 'flash-outline' },
      { value: 'defence', label: t('fdr_mode_defence'), icon: 'shield-outline' },
    ],
    [t]
  );

  const colWidth = horizon === 3 ? 76 : 66;
  const ownedClubCount = ownedTeamCounts.size;

  const renderCell = (cell: TickerGwCell, isLastRow: boolean) => {
    return (
      <View
        key={cell.event}
        style={[
          styles.gwCell,
          { width: colWidth, height: ROW_HEIGHT },
          !isLastRow && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.hairline,
          },
        ]}
      >
        {cell.isBlank ? (
          <View
            style={[
              styles.singleTile,
              styles.blankTile,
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
                styles.tileText,
                { color: colors.textMuted, writingDirection: 'ltr' },
              ]}
            >
              BGW
            </Text>
          </View>
        ) : cell.isDouble ? (
          <View style={styles.doubleStack}>
            {cell.fixtures.slice(0, 2).map((fix, idx) => {
              const fdr = getFdrColors(fix.activeFdr, colors);
              return (
                <View
                  key={`${fix.fixtureId ?? idx}`}
                  style={[
                    styles.doubleMiniTile,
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
                      styles.doubleTileText,
                      TabularNums,
                      { color: fdr.text, writingDirection: 'ltr' },
                    ]}
                  >
                    {fix.opponentShortName} ({fix.isHome ? 'H' : 'A'})
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          (() => {
            const fix = cell.fixtures[0];
            const fdr = getFdrColors(fix.activeFdr, colors);
            return (
              <View
                style={[
                  styles.singleTile,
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
                    styles.tileText,
                    TabularNums,
                    { color: fdr.text, writingDirection: 'ltr' },
                  ]}
                >
                  {fix.opponentShortName} ({fix.isHome ? 'H' : 'A'})
                </Text>
              </View>
            );
          })()
        )}
      </View>
    );
  };

  if (isLoading && teams.length === 0) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, paddingTop: 16 },
        ]}
      >
        <SkeletonList count={7} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={fetchGlobalData}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <FplStatusBanner onRetry={fetchGlobalData} />

      {/* Controls Card */}
      <View
        style={[
          styles.controlsCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SegmentedControl
          options={horizonOptions}
          value={String(horizon) as '3' | '6' | '10'}
          onChange={(val) => setHorizon(Number(val) as TickerHorizon)}
        />

        <SegmentedControl
          options={modeOptions}
          value={mode}
          onChange={setMode}
        />

        <View style={styles.filterLegendRow}>
          <ScalePressable
            onPress={() => setMySquadOnly((prev) => !prev)}
            haptic="selection"
            scaleTo={0.96}
          >
            <View
              style={[
                styles.squadFilterChip,
                {
                  backgroundColor: mySquadOnly
                    ? colors.primary
                    : colors.surfaceSubtle,
                  borderColor: mySquadOnly ? colors.primary : colors.border,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Ionicons
                name={mySquadOnly ? 'shirt' : 'shirt-outline'}
                size={14}
                color={mySquadOnly ? colors.primaryText : colors.textSecondary}
              />
              <Text
                numberOfLines={1}
                style={[
                  typography.captionMedium,
                  {
                    color: mySquadOnly ? colors.primaryText : colors.text,
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('my_squad_clubs')}
              </Text>
              {ownedClubCount > 0 ? (
                <View
                  style={[
                    styles.countBadge,
                    {
                      backgroundColor: mySquadOnly
                        ? 'rgba(255,255,255,0.22)'
                        : colors.primarySoft,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      TabularNums,
                      {
                        color: mySquadOnly
                          ? colors.primaryText
                          : colors.primary,
                      },
                    ]}
                  >
                    {ownedClubCount}
                  </Text>
                </View>
              ) : null}
            </View>
          </ScalePressable>

          {/* Compact 1-5 FDR Legend */}
          <View style={styles.legendRow}>
            <Text style={[typography.micro, { color: colors.textMuted }]}>
              {t('fdr_easy')}
            </Text>
            {([1, 2, 3, 4, 5] as FdrLevel[]).map((level) => {
              const fdr = getFdrColors(level, colors);
              return (
                <View
                  key={level}
                  style={[
                    styles.legendSwatch,
                    {
                      backgroundColor: fdr.background,
                      borderColor: fdr.border,
                      borderRadius: 4,
                    },
                  ]}
                >
                  <Text style={[styles.legendNum, TabularNums, { color: fdr.text }]}>
                    {level}
                  </Text>
                </View>
              );
            })}
            <Text style={[typography.micro, { color: colors.textMuted }]}>
              {t('fdr_hard')}
            </Text>
          </View>
        </View>
      </View>

      {/* Matrix / Empty State */}
      {mySquadOnly && visibleRows.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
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
              styles.emptyIconWrap,
              { backgroundColor: colors.primarySoft, borderRadius: radii.pill },
            ]}
          >
            <Ionicons name="shirt-outline" size={24} color={colors.primary} />
          </View>
          <Text
            style={[
              typography.subtitle,
              { color: colors.text, textAlign: 'center' },
            ]}
          >
            {t('no_squad_clubs_title')}
          </Text>
          <Text
            style={[
              typography.caption,
              { color: colors.textSecondary, textAlign: 'center' },
            ]}
          >
            {t('no_squad_clubs_desc')}
          </Text>
          <ScalePressable
            onPress={() => navigation.navigate('MyTeam')}
            haptic="selection"
            scaleTo={0.97}
          >
            <View
              style={[
                styles.emptyActionBtn,
                { backgroundColor: colors.primary, borderRadius: radii.pill },
              ]}
            >
              <Text style={[typography.captionMedium, { color: colors.primaryText }]}>
                {t('go_to_my_team')}
              </Text>
            </View>
          </ScalePressable>
        </View>
      ) : (
        <View
          style={[
            styles.matrixCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
            },
          ]}
        >
          <View style={styles.matrixLayout}>
            {/* Pinned Club + Avg Column */}
            <View
              style={[
                styles.pinnedCol,
                {
                  width: PINNED_CLUB_WIDTH,
                  borderEndWidth: StyleSheet.hairlineWidth,
                  borderEndColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.pinnedHeader,
                  {
                    height: HEADER_HEIGHT,
                    backgroundColor: colors.surfaceSubtle,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[typography.micro, { color: colors.textSecondary }]}
                >
                  {t('col_club')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[typography.micro, { color: colors.textSecondary }]}
                >
                  {t('avg_col')}
                </Text>
              </View>

              {visibleRows.map((row, idx) => {
                const isLastRow = idx === visibleRows.length - 1;
                const avgFdr = getFdrColors(
                  Math.round(row.averageDifficulty),
                  colors
                );
                const hasOwned = row.ownedPlayerCount > 0;

                return (
                  <View
                    key={row.teamId}
                    style={[
                      styles.pinnedRow,
                      { height: ROW_HEIGHT },
                      hasOwned && { backgroundColor: colors.primarySoft },
                      !isLastRow && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <View style={styles.clubIdentity}>
                      <TeamLogo code={row.teamCode} size={20} />
                      <View style={styles.clubNameWrap}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.clubShortText,
                            { color: colors.text, writingDirection: 'ltr' },
                          ]}
                        >
                          {row.shortName}
                        </Text>
                        {hasOwned ? (
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.ownedTagText,
                              TabularNums,
                              { color: colors.primary },
                            ]}
                          >
                            ×{row.ownedPlayerCount}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View
                      style={[
                        styles.avgBadge,
                        {
                          backgroundColor: avgFdr.background,
                          borderColor: avgFdr.border,
                          borderRadius: radii.xs,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.avgText,
                          TabularNums,
                          { color: avgFdr.text },
                        ]}
                      >
                        {row.averageDifficulty.toFixed(1)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Horizontally Scrollable GW Grid */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.gwScroll}
            >
              <View>
                <View
                  style={[
                    styles.gwHeaderRow,
                    {
                      height: HEADER_HEIGHT,
                      backgroundColor: colors.surfaceSubtle,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  {matrix.gameweeks.map((gw) => (
                    <View
                      key={gw}
                      style={[styles.gwHeaderCell, { width: colWidth }]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.micro,
                          TabularNums,
                          { color: colors.textSecondary, writingDirection: 'ltr' },
                        ]}
                      >
                        GW{gw}
                      </Text>
                    </View>
                  ))}
                </View>

                {visibleRows.map((row, idx) => {
                  const isLastRow = idx === visibleRows.length - 1;
                  return (
                    <View key={row.teamId} style={styles.gwRow}>
                      {row.cells.map((cell) => renderCell(cell, isLastRow))}
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  controlsCard: {
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  filterLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 2,
  },
  squadFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  countBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSwatch: {
    width: 18,
    height: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendNum: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10,
  },
  emptyCard: {
    padding: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyActionBtn: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  matrixCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  matrixLayout: {
    flexDirection: 'row',
  },
  pinnedCol: {},
  pinnedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  pinnedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 7,
    gap: 4,
  },
  clubIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  clubNameWrap: {
    flex: 1,
    minWidth: 0,
  },
  clubShortText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 12,
    lineHeight: 15,
  },
  ownedTagText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10,
    lineHeight: 12,
  },
  avgBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderWidth: 1,
    minWidth: 32,
    alignItems: 'center',
  },
  avgText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10.5,
  },
  gwScroll: {
    flex: 1,
  },
  gwHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gwHeaderCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gwRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gwCell: {
    paddingHorizontal: 3,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  singleTile: {
    width: '100%',
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  blankTile: {
    borderStyle: 'dashed',
  },
  tileText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 10.5,
  },
  doubleStack: {
    width: '100%',
    gap: 2,
  },
  doubleMiniTile: {
    width: '100%',
    height: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  doubleTileText: {
    fontFamily: FontFamilies.bodySemiBold,
    fontSize: 9.5,
  },
});

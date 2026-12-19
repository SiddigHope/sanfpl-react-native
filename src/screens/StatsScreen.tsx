import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FontFamilies, TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { TranslationKey } from '@/src/i18n/translations';
import { fetchDreamTeam, fetchSetPieceNotes } from '../api/fpl';
import PlayerImage from '../components/PlayerImage';
import TeamLogo from '../components/TeamLogo';
import { TeamPitch } from '../components/TeamPitch';
import {
  FplStatusBanner,
  PositionBadge,
  ScalePressable,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import { buildDreamTeamPitchData } from '../utils/liveMatchdayEngine';
import { normalize } from '../utils/normalizePlayerName';
import {
  buildClubSetPieceGuide,
  computePremierLeagueTable,
  getClubCleanSheetsLeaderboard,
  getPlayerCleanSheetsLeaderboard,
  getStatLeaders,
  type ClubSetPieceGuide,
  type SetPieceTakerEntry,
  type StatLeaderCategory,
} from '../utils/statsUtils';

type StatsMainTab =
  | 'table'
  | 'dream_team'
  | 'clean_sheets'
  | 'leaders'
  | 'set_pieces';
type CleanSheetsSubTab = 'clubs' | 'players';

const LEADER_CATEGORY_OPTIONS: { key: StatLeaderCategory; labelKey: TranslationKey }[] = [
  { key: 'total_points', labelKey: 'cat_total_points' },
  { key: 'form', labelKey: 'cat_form' },
  { key: 'goals_scored', labelKey: 'cat_goals' },
  { key: 'expected_goals', labelKey: 'cat_xg' },
  { key: 'assists', labelKey: 'cat_assists' },
  { key: 'expected_assists', labelKey: 'cat_xa' },
  { key: 'goal_involvements', labelKey: 'cat_gi' },
  { key: 'expected_goal_involvements', labelKey: 'cat_xgi' },
  { key: 'bonus', labelKey: 'cat_bonus' },
  { key: 'bps', labelKey: 'cat_bps' },
  { key: 'ict_index', labelKey: 'cat_ict' },
  { key: 'threat', labelKey: 'cat_threat' },
  { key: 'creativity', labelKey: 'cat_creativity' },
  { key: 'saves', labelKey: 'cat_saves' },
  { key: 'selected_by_percent', labelKey: 'cat_selected' },
];

export default function StatsScreen({ navigation, route }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const { players, teams, fixtures, currentGameweek, isLoading, fetchGlobalData } =
    useFPLStore();

  const initialTabParam: StatsMainTab | undefined = route?.params?.initialTab;
  const [mainTab, setMainTab] = useState<StatsMainTab>(
    initialTabParam || 'table'
  );
  const [dreamTeamGw, setDreamTeamGw] = useState<number>(
    Math.max(1, currentGameweek || 1)
  );
  const [dreamTeamRaw, setDreamTeamRaw] = useState<any | null>(null);
  const [dreamTeamLoading, setDreamTeamLoading] = useState(false);
  const [csTab, setCsTab] = useState<CleanSheetsSubTab>('clubs');
  const [leaderCategory, setLeaderCategory] =
    useState<StatLeaderCategory>('total_points');
  const [setPieceSearch, setSetPieceSearch] = useState('');
  const [expandedClubIds, setExpandedClubIds] = useState<Record<number, boolean>>({});
  const [setPieceNotes, setSetPieceNotes] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (initialTabParam) {
      setMainTab(initialTabParam);
    }
  }, [initialTabParam]);

  useEffect(() => {
    if (currentGameweek > 0) {
      setDreamTeamGw((prev) => (prev <= 1 || prev > currentGameweek ? currentGameweek : prev));
    }
  }, [currentGameweek]);

  useEffect(() => {
    if (mainTab !== 'dream_team' || !dreamTeamGw) return;
    let cancelled = false;
    setDreamTeamLoading(true);
    fetchDreamTeam(dreamTeamGw)
      .then((res) => {
        if (!cancelled) setDreamTeamRaw(res);
      })
      .catch(() => {
        if (!cancelled) setDreamTeamRaw(null);
      })
      .finally(() => {
        if (!cancelled) setDreamTeamLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mainTab, dreamTeamGw]);

  const loadSetPieceNotes = useCallback(async () => {
    try {
      const notes = await fetchSetPieceNotes();
      setSetPieceNotes(notes);
    } catch (err) {
      console.warn('Set-piece notes unavailable:', err);
    }
  }, []);

  useEffect(() => {
    if (!players.length || !teams.length || !fixtures.length) {
      fetchGlobalData();
    }
  }, [players.length, teams.length, fixtures.length, fetchGlobalData]);

  useEffect(() => {
    loadSetPieceNotes();
  }, [loadSetPieceNotes]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const tasks: Promise<any>[] = [fetchGlobalData(), loadSetPieceNotes()];
      if (mainTab === 'dream_team' && dreamTeamGw) {
        tasks.push(
          fetchDreamTeam(dreamTeamGw, true)
            .then(setDreamTeamRaw)
            .catch(() => {})
        );
      }
      await Promise.all(tasks);
    } finally {
      setRefreshing(false);
    }
  };

  const mainTabOptions: SegmentedOption<StatsMainTab>[] = useMemo(
    () => [
      { value: 'table', label: t('pl_table_tab'), icon: 'list-outline' },
      { value: 'dream_team', label: t('dream_team_tab'), icon: 'sparkles-outline' },
      { value: 'clean_sheets', label: t('clean_sheets_tab'), icon: 'shield-outline' },
      { value: 'leaders', label: t('leaders_tab'), icon: 'podium-outline' },
      { value: 'set_pieces', label: t('set_pieces_tab'), icon: 'flag-outline' },
    ],
    [t]
  );

  const playersById = useMemo(() => {
    const map = new Map<number, any>();
    for (const p of players) map.set(Number(p.id), p);
    return map;
  }, [players]);

  const teamsById = useMemo(() => {
    const map = new Map<number, any>();
    for (const tm of teams) map.set(Number(tm.id), tm);
    return map;
  }, [teams]);

  const dreamTeamData = useMemo(
    () => buildDreamTeamPitchData(dreamTeamRaw, playersById, teamsById),
    [dreamTeamRaw, playersById, teamsById]
  );

  const csOptions: SegmentedOption<CleanSheetsSubTab>[] = useMemo(
    () => [
      { value: 'clubs', label: t('clubs_tab'), icon: 'shield-outline' },
      { value: 'players', label: t('players_tab'), icon: 'person-outline' },
    ],
    [t]
  );

  const leagueTable = useMemo(
    () => computePremierLeagueTable(teams, fixtures, players),
    [teams, fixtures, players]
  );

  const clubCleanSheets = useMemo(
    () => getClubCleanSheetsLeaderboard(leagueTable),
    [leagueTable]
  );

  const playerCleanSheets = useMemo(
    () => getPlayerCleanSheetsLeaderboard(players, teams, 20),
    [players, teams]
  );

  const statLeaders = useMemo(
    () => getStatLeaders(players, teams, leaderCategory, 20),
    [players, teams, leaderCategory]
  );

  const setPieceGuide = useMemo(
    () => buildClubSetPieceGuide(teams, players, setPieceNotes),
    [teams, players, setPieceNotes]
  );

  const filteredSetPieceGuide = useMemo(() => {
    const q = normalize(setPieceSearch.trim());
    if (!q) return setPieceGuide;
    return setPieceGuide.filter((club) => {
      if (
        normalize(club.name).includes(q) ||
        normalize(club.short_name).includes(q)
      ) {
        return true;
      }
      const allTakers = [
        ...club.penalties,
        ...club.directFreeKicks,
        ...club.corners,
      ];
      return allTakers.some((taker) => normalize(taker.web_name).includes(q));
    });
  }, [setPieceGuide, setPieceSearch]);

  const toggleClubExpanded = (clubId: number) => {
    setExpandedClubIds((prev) => ({ ...prev, [clubId]: !prev[clubId] }));
  };

  const openPlayer = (id: number, name: string) => {
    navigation.navigate('PlayerInfo', { playerId: id, playerName: name });
  };

  const getZoneColor = (zone: 'ucl' | 'uel' | 'relegation' | null) => {
    if (zone === 'ucl') return colors.primary;
    if (zone === 'uel') return colors.warning;
    if (zone === 'relegation') return colors.danger;
    return 'transparent';
  };

  const renderLeagueTable = () => (
    <View style={styles.sectionBlock}>
      <View
        style={[
          styles.cardContainer,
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
            styles.tableHeaderRow,
            {
              backgroundColor: colors.surfaceSubtle,
              borderBottomColor: colors.hairline,
            },
          ]}
        >
          <Text style={[typography.statLabel, styles.colPos, { color: colors.textMuted }]}>
            {t('col_rank')}
          </Text>
          <Text style={[typography.statLabel, styles.colClub, { color: colors.textMuted }]}>
            {t('col_club')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatSm, { color: colors.textMuted }]}>
            {t('col_mp')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatSm, { color: colors.textMuted }]}>
            {t('col_w')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatSm, { color: colors.textMuted }]}>
            {t('col_d')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatSm, { color: colors.textMuted }]}>
            {t('col_l')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatMd, { color: colors.textMuted }]}>
            {t('col_gd')}
          </Text>
          <Text style={[typography.statLabel, styles.colStatPts, { color: colors.textMuted }]}>
            {t('col_pts')}
          </Text>
        </View>

        {leagueTable.map((row, index) => {
          const isLast = index === leagueTable.length - 1;
          const zoneColor = getZoneColor(row.zone);
          return (
            <View
              key={row.id}
              style={[
                styles.tableRow,
                !isLast && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <View style={[styles.zoneBar, { backgroundColor: zoneColor }]} />
              <Text
                style={[
                  typography.captionMedium,
                  TabularNums,
                  styles.colPos,
                  { color: colors.textSecondary },
                ]}
              >
                {row.position}
              </Text>
              <View style={styles.colClubCell}>
                <TeamLogo code={row.code} size={20} />
                <Text
                  numberOfLines={1}
                  style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}
                >
                  {row.short_name || row.name}
                </Text>
              </View>
              <Text style={[typography.caption, TabularNums, styles.colStatSm, { color: colors.textSecondary }]}>
                {row.mp}
              </Text>
              <Text style={[typography.caption, TabularNums, styles.colStatSm, { color: colors.textSecondary }]}>
                {row.w}
              </Text>
              <Text style={[typography.caption, TabularNums, styles.colStatSm, { color: colors.textSecondary }]}>
                {row.d}
              </Text>
              <Text style={[typography.caption, TabularNums, styles.colStatSm, { color: colors.textSecondary }]}>
                {row.l}
              </Text>
              <Text
                style={[
                  typography.captionMedium,
                  TabularNums,
                  styles.colStatMd,
                  {
                    color:
                      row.gd > 0
                        ? colors.success
                        : row.gd < 0
                          ? colors.danger
                          : colors.textSecondary,
                  },
                ]}
              >
                {row.gd > 0 ? `+${row.gd}` : row.gd}
              </Text>
              <Text
                style={[
                  typography.bodySemibold,
                  TabularNums,
                  styles.colStatPts,
                  { color: colors.text },
                ]}
              >
                {row.pts}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {t('zone_ucl')}
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {t('zone_uel')}
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {t('zone_relegation')}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderCleanSheets = () => (
    <View style={styles.sectionBlock}>
      <SegmentedControl options={csOptions} value={csTab} onChange={setCsTab} />

      {csTab === 'clubs' ? (
        <View
          style={[
            styles.cardContainer,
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
              styles.tableHeaderRow,
              {
                backgroundColor: colors.surfaceSubtle,
                borderBottomColor: colors.hairline,
              },
            ]}
          >
            <Text style={[typography.statLabel, styles.colPos, { color: colors.textMuted }]}>
              {t('col_rank')}
            </Text>
            <Text style={[typography.statLabel, styles.colClub, { color: colors.textMuted }]}>
              {t('col_club')}
            </Text>
            <Text style={[typography.statLabel, styles.colStatMd, { color: colors.textMuted }]}>
              {t('col_cs')}
            </Text>
            <Text style={[typography.statLabel, styles.colStatMd, { color: colors.textMuted }]}>
              {t('col_ga')}
            </Text>
            <Text style={[typography.statLabel, styles.colStatMd, { color: colors.textMuted }]}>
              {t('col_xgc')}
            </Text>
          </View>

          {clubCleanSheets.map((club, idx) => (
            <View
              key={club.id}
              style={[
                styles.tableRow,
                idx < clubCleanSheets.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <Text style={[typography.captionMedium, TabularNums, styles.colPos, { color: colors.textSecondary }]}>
                {idx + 1}
              </Text>
              <View style={styles.colClubCell}>
                <TeamLogo code={club.code} size={22} />
                <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text, flexShrink: 1 }]}>
                  {club.name}
                </Text>
              </View>
              <Text style={[typography.bodySemibold, TabularNums, styles.colStatMd, { color: colors.success }]}>
                {club.cleanSheets}
              </Text>
              <Text style={[typography.caption, TabularNums, styles.colStatMd, { color: colors.textSecondary }]}>
                {club.ga}
              </Text>
              <Text style={[typography.caption, TabularNums, styles.colStatMd, { color: colors.textMuted }]}>
                {club.xgc.toFixed(1)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.cardsStack}>
          {playerCleanSheets.map((item, idx) => (
            <ScalePressable
              key={item.id}
              onPress={() => openPlayer(item.id, item.web_name)}
              haptic="selection"
              scaleTo={0.985}
            >
              <View
                style={[
                  styles.leaderCard,
                  shadows.sm,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text style={[typography.captionMedium, TabularNums, styles.rankNum, { color: colors.textMuted }]}>
                  {idx + 1}
                </Text>
                <View style={[styles.avatarBox, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.sm }]}>
                  <PlayerImage width={36} height={44} image={item.code} />
                </View>
                <View style={styles.leaderIdentity}>
                  <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
                    {item.web_name}
                  </Text>
                  <View style={styles.metaRow}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {item.team_short_name}
                    </Text>
                    <PositionBadge position={item.position} compact />
                    <Text style={[typography.caption, TabularNums, { color: colors.textMuted }]}>
                      £{(item.now_cost / 10).toFixed(1)}m
                    </Text>
                  </View>
                </View>
                <View style={styles.leaderMetricCol}>
                  <Text style={[typography.statValue, TabularNums, { color: colors.success }]}>
                    {item.clean_sheets}
                  </Text>
                  <Text style={[typography.micro, TabularNums, { color: colors.textMuted }]}>
                    {t('col_ga')} {item.goals_conceded}
                  </Text>
                </View>
              </View>
            </ScalePressable>
          ))}
        </View>
      )}
    </View>
  );

  const renderLeaders = () => (
    <View style={styles.sectionBlock}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
      >
        {LEADER_CATEGORY_OPTIONS.map((cat) => {
          const isActive = cat.key === leaderCategory;
          return (
            <ScalePressable
              key={cat.key}
              onPress={() => setLeaderCategory(cat.key)}
              haptic="selection"
              scaleTo={0.96}
            >
              <View
                style={[
                  styles.categoryPill,
                  {
                    backgroundColor: isActive ? colors.primary : colors.surface,
                    borderColor: isActive ? colors.primary : colors.border,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.captionMedium,
                    { color: isActive ? colors.primaryText : colors.text },
                  ]}
                >
                  {t(cat.labelKey)}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </ScrollView>

      <View style={styles.cardsStack}>
        {statLeaders.map((item) => (
          <ScalePressable
            key={`${leaderCategory}-${item.id}`}
            onPress={() => openPlayer(item.id, item.web_name)}
            haptic="selection"
            scaleTo={0.985}
          >
            <View
              style={[
                styles.leaderCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text
                style={[
                  typography.captionMedium,
                  TabularNums,
                  styles.rankNum,
                  { color: item.rank <= 3 ? colors.primary : colors.textMuted },
                ]}
              >
                {item.rank}
              </Text>

              <View
                style={[
                  styles.avatarBox,
                  { backgroundColor: colors.surfaceSubtle, borderRadius: radii.sm },
                ]}
              >
                <PlayerImage width={36} height={44} image={item.code} />
              </View>

              <View style={styles.leaderIdentity}>
                <Text numberOfLines={1} style={[typography.bodySemibold, { color: colors.text }]}>
                  {item.web_name}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {item.team_short_name}
                  </Text>
                  <PositionBadge position={item.position} compact />
                  <Text style={[typography.caption, TabularNums, { color: colors.textMuted }]}>
                    £{(item.now_cost / 10).toFixed(1)}m
                  </Text>
                </View>
              </View>

              <View style={styles.leaderMetricCol}>
                <Text style={[typography.statValue, TabularNums, { color: colors.primary }]}>
                  {item.primaryDisplay}
                </Text>
                <Text style={[typography.micro, TabularNums, { color: colors.textMuted }]}>
                  {t(item.secondaryLabelKey)} {item.secondaryDisplay}
                </Text>
              </View>
            </View>
          </ScalePressable>
        ))}
      </View>
    </View>
  );

  const renderTakerGroup = (label: string, takers: SetPieceTakerEntry[]) => (
    <View style={styles.takerGroup}>
      <Text style={[typography.statLabel, { color: colors.textMuted }]}>{label}</Text>
      {takers.length === 0 ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          {t('no_takers_listed')}
        </Text>
      ) : (
        <View style={styles.takersWrap}>
          {takers.map((taker) => (
            <ScalePressable
              key={`${label}-${taker.id}`}
              onPress={() => openPlayer(taker.id, taker.web_name)}
              haptic="selection"
            >
              <View
                style={[
                  styles.takerChip,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: taker.order === 1 ? colors.primary : colors.border,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.micro,
                    TabularNums,
                    { color: taker.order === 1 ? colors.primary : colors.textMuted },
                  ]}
                >
                  #{taker.order}
                </Text>
                <Text style={[typography.captionMedium, { color: colors.text }]}>
                  {taker.web_name}
                </Text>
              </View>
            </ScalePressable>
          ))}
        </View>
      )}
    </View>
  );

  const renderSetPieceClubCard = (club: ClubSetPieceGuide) => {
    const isExpanded = Boolean(expandedClubIds[club.teamId]) || Boolean(setPieceSearch.trim());
    const primaryPen = club.penalties[0]?.web_name;

    return (
      <View
        key={club.teamId}
        style={[
          styles.setPieceCard,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.md,
          },
        ]}
      >
        <ScalePressable
          onPress={() => toggleClubExpanded(club.teamId)}
          haptic="selection"
          scaleTo={0.99}
        >
          <View style={styles.clubHeaderRow}>
            <View style={styles.clubTitleLeft}>
              <TeamLogo code={club.code} size={26} />
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                {club.name}
              </Text>
            </View>

            <View style={styles.clubHeaderRight}>
              {primaryPen ? (
                <View
                  style={[
                    styles.penMiniBadge,
                    { backgroundColor: colors.primarySoft, borderRadius: radii.pill },
                  ]}
                >
                  <Text style={[typography.micro, { color: colors.primary }]}>
                    {t('pk_short')}: {primaryPen}
                  </Text>
                </View>
              ) : null}
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.textMuted}
              />
            </View>
          </View>
        </ScalePressable>

        {isExpanded && (
          <View style={[styles.clubExpandedBody, { borderTopColor: colors.hairline }]}>
            {renderTakerGroup(t('penalties_label'), club.penalties)}
            {renderTakerGroup(t('direct_fk_label'), club.directFreeKicks)}
            {renderTakerGroup(t('corners_label'), club.corners)}

            {club.notes.length > 0 && (
              <View style={styles.takerGroup}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {t('official_fpl_notes')}
                </Text>
                {club.notes.map((msg, i) => (
                  <Text
                    key={i}
                    style={[
                      typography.caption,
                      { color: colors.textSecondary, lineHeight: 18 },
                    ]}
                  >
                    • {msg}
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderSetPieces = () => (
    <View style={styles.sectionBlock}>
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
          placeholder={t('search_club_or_player')}
          placeholderTextColor={colors.textMuted}
          value={setPieceSearch}
          onChangeText={setSetPieceSearch}
        />
        {setPieceSearch.length > 0 && (
          <Pressable onPress={() => setSetPieceSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={styles.cardsStack}>
        {filteredSetPieceGuide.map(renderSetPieceClubCard)}
      </View>
    </View>
  );

  const renderDreamTeam = () => {
    const maxDreamGw = Math.max(1, currentGameweek || 1);
    const canPrev = dreamTeamGw > 1;
    const canNext = dreamTeamGw < maxDreamGw;

    return (
      <View style={styles.sectionBlock}>
        <View
          style={[
            styles.dreamStepperCard,
            shadows.sm,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.pill,
            },
          ]}
        >
          <ScalePressable
            onPress={() => canPrev && setDreamTeamGw((g) => g - 1)}
            disabled={!canPrev}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.dreamStepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: canPrev ? 1 : 0.4,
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
            {t('dream_team_title', { gw: dreamTeamGw })}
          </Text>

          <ScalePressable
            onPress={() => canNext && setDreamTeamGw((g) => g + 1)}
            disabled={!canNext}
            haptic="selection"
            scaleTo={0.92}
          >
            <View
              style={[
                styles.dreamStepBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderRadius: radii.pill,
                  opacity: canNext ? 1 : 0.4,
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

        {dreamTeamLoading ? (
          <SkeletonList count={5} />
        ) : !dreamTeamData ? (
          <View
            style={[
              styles.dreamEmptyCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
              },
            ]}
          >
            <Ionicons name="sparkles-outline" size={28} color={colors.textMuted} />
            <Text style={[typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
              {t('dream_team_unavailable', { gw: dreamTeamGw })}
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.dreamSummaryCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.lg,
                },
              ]}
            >
              <View style={styles.dreamSummaryCol}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {t('dream_team_total_pts')}
                </Text>
                <Text style={[typography.h2, TabularNums, { color: colors.primary }]}>
                  {dreamTeamData.totalPoints}
                </Text>
              </View>

              <View style={[styles.dreamDivider, { backgroundColor: colors.hairline }]} />

              <View style={styles.dreamSummaryCol}>
                <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                  {t('formation')}
                </Text>
                <Text style={[typography.statValue, TabularNums, { color: colors.text }]}>
                  {dreamTeamData.formation}
                </Text>
              </View>

              {dreamTeamData.topPlayer ? (
                <>
                  <View style={[styles.dreamDivider, { backgroundColor: colors.hairline }]} />
                  <View style={styles.dreamSummaryCol}>
                    <Text style={[typography.statLabel, { color: colors.textMuted }]}>
                      {t('star_of_the_week')}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        typography.captionMedium,
                        TabularNums,
                        { color: colors.captain, writingDirection: 'ltr' },
                      ]}
                    >
                      {dreamTeamData.topPlayer.web_name} ({dreamTeamData.topPlayer.points})
                    </Text>
                  </View>
                </>
              ) : null}
            </View>

            <TeamPitch
              cardMode="points"
              goalkeepers={dreamTeamData.goalkeepers}
              defenders={dreamTeamData.defenders}
              midfielders={dreamTeamData.midfielders}
              forwards={dreamTeamData.forwards}
              bench={[]}
              showBench={false}
              onPlayerPress={(player) => openPlayer(player.id, player.web_name)}
            />
          </>
        )}
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.topTabsScroll}
      >
        {mainTabOptions.map((tab) => {
          const isActive = mainTab === tab.value;
          return (
            <ScalePressable
              key={tab.value}
              onPress={() => setMainTab(tab.value)}
              haptic="selection"
              scaleTo={0.96}
            >
              <View
                style={[
                  styles.topTabPill,
                  {
                    backgroundColor: isActive
                      ? colors.primary
                      : colors.surfaceSubtle,
                    borderColor: isActive ? colors.primary : colors.border,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                {tab.icon ? (
                  <Ionicons
                    name={tab.icon}
                    size={14}
                    color={isActive ? colors.primaryText : colors.textSecondary}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.topTabLabel,
                    {
                      color: isActive
                        ? colors.primaryText
                        : colors.textSecondary,
                      fontFamily: isActive
                        ? FontFamilies.bodySemiBold
                        : FontFamilies.bodyMedium,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </ScrollView>

      <FplStatusBanner onRetry={onRefresh} />

      {isLoading && players.length === 0 ? (
        <SkeletonList count={8} />
      ) : mainTab === 'table' ? (
        renderLeagueTable()
      ) : mainTab === 'dream_team' ? (
        renderDreamTeam()
      ) : mainTab === 'clean_sheets' ? (
        renderCleanSheets()
      ) : mainTab === 'leaders' ? (
        renderLeaders()
      ) : (
        renderSetPieces()
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 36,
    gap: 12,
  },
  topTabsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  topTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  topTabLabel: {
    fontSize: 12.5,
  },
  dreamStepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dreamStepBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dreamSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dreamSummaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  dreamDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  dreamEmptyCard: {
    padding: 28,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  sectionBlock: {
    paddingHorizontal: 16,
    gap: 10,
  },
  cardContainer: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    position: 'relative',
  },
  zoneBar: {
    position: 'absolute',
    start: 0,
    top: 3,
    bottom: 3,
    width: 3,
    borderRadius: 2,
  },
  colPos: {
    width: 24,
    textAlign: 'center',
  },
  colClub: {
    flex: 1,
    paddingHorizontal: 6,
  },
  colClubCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  colStatSm: {
    width: 28,
    textAlign: 'center',
  },
  colStatMd: {
    width: 38,
    textAlign: 'center',
  },
  colStatPts: {
    width: 36,
    textAlign: 'right',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardsStack: {
    gap: 8,
  },
  leaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  rankNum: {
    width: 22,
    textAlign: 'center',
  },
  avatarBox: {
    width: 38,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  leaderIdentity: {
    flex: 1,
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leaderMetricCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  categoryScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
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
  setPieceCard: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  clubHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  clubTitleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clubHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  penMiniBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  clubExpandedBody: {
    padding: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  takerGroup: {
    gap: 5,
  },
  takersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  takerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

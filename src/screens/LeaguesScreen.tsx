import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import { ScalePressable, SectionHeader, SkeletonList } from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  categorizeManagerLeagues,
  type CategorizedLeagueItem,
} from '../utils/leagueUtils';
import { extractManagerIdentity } from '../utils/userTeamSync';

const TEAM_ID_KEY = '@sanfpl:team_id';

export default function LeaguesScreen({ navigation }: any) {
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const {
    teamId,
    setTeamId,
    managerEntry,
    isLoading,
    fetchManagerEntry,
    players,
    fetchGlobalData,
  } = useFPLStore();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const loadSavedTeamId = async () => {
      try {
        const saved = await AsyncStorage.getItem(TEAM_ID_KEY);
        if (saved && !teamId) {
          setTeamId(saved);
        }
      } catch (err) {
        console.error('Error loading team ID:', err);
      }
    };
    loadSavedTeamId();
  }, [teamId, setTeamId]);

  useEffect(() => {
    if (!players.length) {
      fetchGlobalData();
    }
  }, [players.length, fetchGlobalData]);

  useEffect(() => {
    if (teamId) {
      fetchManagerEntry();
    }
  }, [teamId, fetchManagerEntry]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchManagerEntry();
    } finally {
      setRefreshing(false);
    }
  };

  const grouped = useMemo(
    () => categorizeManagerLeagues(managerEntry),
    [managerEntry]
  );

  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );

  if (!teamId) {
    return <EnterTeamIdTextInput />;
  }

  const getTypeBadge = (kind: CategorizedLeagueItem['kind']) => {
    if (kind === 'h2h') {
      return {
        label: t('league_type_h2h'),
        bg: colors.chipSoft,
        fg: colors.chip,
      };
    }
    if (kind === 'global') {
      return {
        label: t('league_type_global'),
        bg: colors.infoSoft,
        fg: colors.info,
      };
    }
    return {
      label: t('league_type_classic'),
      bg: colors.primarySoft,
      fg: colors.primary,
    };
  };

  const renderMovement = (delta: number) => {
    if (delta > 0) {
      return (
        <View style={[styles.deltaPill, { backgroundColor: colors.successSoft, borderRadius: radii.pill }]}>
          <Ionicons name="caret-up" size={11} color={colors.success} />
          <Text style={[typography.micro, TabularNums, { color: colors.success }]}>
            {delta}
          </Text>
        </View>
      );
    }
    if (delta < 0) {
      return (
        <View style={[styles.deltaPill, { backgroundColor: colors.dangerSoft, borderRadius: radii.pill }]}>
          <Ionicons name="caret-down" size={11} color={colors.danger} />
          <Text style={[typography.micro, TabularNums, { color: colors.danger }]}>
            {Math.abs(delta)}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.deltaPill, { backgroundColor: colors.surfaceSubtle, borderRadius: radii.pill }]}>
        <Text style={[typography.micro, TabularNums, { color: colors.textMuted }]}>
          –
        </Text>
      </View>
    );
  };

  const renderSection = (
    title: string,
    icon: 'trophy-outline' | 'git-compare-outline' | 'globe-outline',
    items: CategorizedLeagueItem[]
  ) => {
    if (items.length === 0) return null;

    return (
      <View style={styles.sectionBlock}>
        <SectionHeader title={title} icon={icon} />
        <View style={styles.cardsStack}>
          {items.map((item) => {
            const badge = getTypeBadge(item.kind);
            return (
              <ScalePressable
                key={`${item.kind}-${item.id}`}
                onPress={() =>
                  navigation.navigate('LeagueDetails', {
                    leagueId: item.id,
                    leagueName: item.name,
                    leagueType: item.kind === 'h2h' ? 'h2h' : 'classic',
                  })
                }
                haptic="selection"
                scaleTo={0.985}
              >
                <View
                  style={[
                    styles.leagueCard,
                    shadows.sm,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <View style={styles.leagueLeft}>
                    <Text
                      numberOfLines={1}
                      style={[typography.bodySemibold, { color: colors.text }]}
                    >
                      {item.name}
                    </Text>
                    <View style={styles.metaRow}>
                      <View
                        style={[
                          styles.typePill,
                          { backgroundColor: badge.bg, borderRadius: radii.sm },
                        ]}
                      >
                        <Text style={[typography.micro, { color: badge.fg }]}>
                          {badge.label}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.leagueRight}>
                    <View style={styles.rankGroup}>
                      <Text
                        style={[
                          typography.statValue,
                          TabularNums,
                          { color: colors.text },
                        ]}
                      >
                        #{item.entry_rank > 0 ? item.entry_rank.toLocaleString() : '—'}
                      </Text>
                      {renderMovement(item.rankDelta)}
                    </View>
                    <Ionicons
                      name={isRTL ? 'chevron-back' : 'chevron-forward'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </View>
                </View>
              </ScalePressable>
            );
          })}
        </View>
      </View>
    );
  };

  const totalCount =
    grouped.privateClassic.length + grouped.h2h.length + grouped.globalClassic.length;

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
      {isLoading && !managerEntry ? (
        <SkeletonList count={6} />
      ) : totalCount === 0 ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="podium-outline" size={34} color={colors.textMuted} />
          <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
            {t('no_leagues_found')}
          </Text>
        </View>
      ) : (
        <>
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
          {renderSection(
            t('private_mini_leagues'),
            'trophy-outline',
            grouped.privateClassic
          )}
          {renderSection(
            t('h2h_leagues'),
            'git-compare-outline',
            grouped.h2h
          )}
          {renderSection(
            t('global_club_leagues'),
            'globe-outline',
            grouped.globalClassic
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 32,
    gap: 20,
  },
  sectionBlock: {
    paddingHorizontal: 16,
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
  cardsStack: {
    gap: 8,
  },
  leagueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  leagueLeft: {
    flex: 1,
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  leagueRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rankGroup: {
    alignItems: 'flex-end',
    gap: 3,
  },
  deltaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  emptyWrap: {
    padding: 48,
    alignItems: 'center',
    gap: 10,
  },
});

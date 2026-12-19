import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerCardStats } from '../components/PlayerCardStats';
import {
  FplStatusBanner,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  type SegmentedOption,
} from '../components/ui';
import { useFPLStore } from '../stores/fplStore';
import {
  calculateAvailableFreeTransfers,
  resolveDefaultFixturesGameweek,
} from '../utils/fplHelpers';
import {
  enrichPicksWithInferredPurchasePrice,
  recommendTransfers,
  type DoubleTransferRecommendation,
  type PositionFilter,
  type SingleTransferRecommendation,
} from '../utils/transferEngine';
import {
  buildXPContext,
  calculateMultiHorizonXP,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from '../utils/xpEngine';

export default function TransfersScreen() {
  const { t, isRTL } = useLanguage();
  const { colors, radii, shadows, typography } = useTheme();
  const {
    players,
    teams,
    events,
    fixtures,
    userTeam,
    teamId,
    currentGameweek,
    nextGameweek,
    isLoading,
    bank,
    freeTransfers,
    managerHistory,
    managerTransfers,
    fetchGlobalData,
    fetchUserTeam,
  } = useFPLStore();

  const targetGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const [selectedPosition, setSelectedPosition] = useState<PositionFilter>('ALL');

  const positionOptions: SegmentedOption<PositionFilter>[] = useMemo(
    () => [
      { value: 'ALL', label: t('all') },
      { value: 'GK', label: 'GK' },
      { value: 'DEF', label: 'DEF' },
      { value: 'MID', label: 'MID' },
      { value: 'FWD', label: 'FWD' },
    ],
    [t]
  );

  useEffect(() => {
    if (teamId && currentGameweek) {
      fetchUserTeam(currentGameweek);
    }
  }, [teamId, currentGameweek, fetchUserTeam]);

  const engineOutput = useMemo(() => {
    if (!teamId || !userTeam?.picks?.length || !players.length || !teams.length) {
      return null;
    }

    const resolvedFreeTransfers = managerHistory
      ? calculateAvailableFreeTransfers(managerHistory)
      : freeTransfers || 1;

    const picksWithCost = enrichPicksWithInferredPurchasePrice(
      userTeam.picks,
      managerTransfers
    );

    return recommendTransfers({
      players: players as FPLPlayerRaw[],
      teams: teams as FPLTeamRaw[],
      fixtures: (fixtures || []) as FPLFixtureRaw[],
      currentGameweek: targetGw,
      picks: picksWithCost,
      bank: Number(userTeam?.entry_history?.bank ?? bank ?? 0),
      freeTransfers: resolvedFreeTransfers,
      positionFilter: selectedPosition,
      horizon: 5,
    });
  }, [
    teamId,
    userTeam,
    players,
    teams,
    fixtures,
    targetGw,
    bank,
    managerHistory,
    managerTransfers,
    freeTransfers,
    selectedPosition,
  ]);

  const formatSingleReason = (rec: SingleTransferRecommendation): string => {
    const rd = rec.reasonData;
    if (!rd) return rec.reason;
    const parts: string[] = [
      t('rec_reason_gain', {
        gain: rd.netGain.toFixed(1),
        horizon: rd.horizon,
      }),
    ];
    if (rd.dgwGw) {
      parts.push(t('rec_reason_dgw', { gw: rd.dgwGw }));
    }
    if (rd.sellReasonKey) {
      parts.push(
        t('rec_reason_replaces', {
          reason: t(rd.sellReasonKey as any, rd.sellReasonParams),
        })
      );
    }
    if (!rd.isGk && rd.xgi90 > 0) {
      parts.push(`${rd.xgi90.toFixed(2)} ${t('xgi_label')}/90`);
    } else if (rd.isGk) {
      parts.push(`${rd.rawXP.toFixed(1)} ${t('expected_points_short')}`);
    }
    return parts.join(' • ');
  };

  const formatComboReason = (combo: DoubleTransferRecommendation): string => {
    const rd = combo.reasonData;
    if (!rd) return combo.reason;
    const base = t('combo_reason_summary', {
      gain: rd.netGain.toFixed(1),
      horizon: rd.horizon,
      cost: rd.netCostMillions.toFixed(1),
    });
    return rd.dgwGw
      ? `${base} • ${t('rec_reason_dgw', { gw: rd.dgwGw })}`
      : base;
  };

  const globalRecommendations = useMemo(() => {
    if (teamId || !players.length || !teams.length) return [];

    const context = buildXPContext(
      teams as FPLTeamRaw[],
      (fixtures || []) as FPLFixtureRaw[],
      targetGw
    );
    const posNames = ['GK', 'DEF', 'MID', 'FWD'];

    return players
      .map((p: any) => {
        const position = posNames[p.element_type - 1] || 'MID';
        const multiXP = calculateMultiHorizonXP(
          p as FPLPlayerRaw,
          targetGw,
          context,
          5
        );
        const priceM = Math.max(4.0, (p.now_cost || 50) / 10);
        return {
          ...p,
          team_short_name: context.teamsById.get(p.team)?.short_name || '',
          position,
          xp_5gw: multiXP.totalWeightedXP,
          value_score: multiXP.totalWeightedXP / priceM,
        };
      })
      .filter(
        (p) =>
          (selectedPosition === 'ALL' || p.position === selectedPosition) &&
          (p.minutes || 0) > 0
      )
      .sort((a, b) => b.xp_5gw - a.xp_5gw || b.value_score - a.value_score)
      .slice(0, 6);
  }, [teamId, players, teams, fixtures, targetGw, selectedPosition]);

  const handleRefresh = async () => {
    await fetchGlobalData();
    if (teamId && currentGameweek) {
      await fetchUserTeam(currentGameweek);
    }
  };

  const singleRecommendations = engineOutput?.singleTransfers ?? [];
  const doubleRecommendations = engineOutput?.doubleTransfers ?? [];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <FplStatusBanner onRetry={handleRefresh} />
      <View style={styles.filterPad}>
        <SegmentedControl
          options={positionOptions}
          value={selectedPosition}
          onChange={setSelectedPosition}
        />
      </View>

      {isLoading && players.length === 0 ? (
        <SkeletonList count={5} />
      ) : !teamId ? (
        <View style={styles.section}>
          <View style={styles.sectionPad}>
            <EnterTeamIdTextInput compact />
          </View>

          <View style={styles.sectionPad}>
            <SectionHeader
              title={t('popular_transfers_global')}
              subtitle={t('popular_transfers_sub')}
              icon="trending-up-outline"
            />
          </View>

          {globalRecommendations.map((p) => (
            <PlayerCardStats
              key={p.id}
              name={p.web_name}
              showPhoto
              player={p}
              opta_code={p.opta_code}
              team={p.team_short_name}
              position={p.position}
              price={p.now_cost}
              points={Math.round(p.xp_5gw * 10) / 10}
              form={p.form}
            />
          ))}
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionPad}>
            <SectionHeader
              title={t('recommended_transfers')}
              subtitle={t('recommended_transfers_sub')}
              icon="swap-horizontal-outline"
            />
          </View>

          {singleRecommendations.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.lg,
                },
              ]}
            >
              <Ionicons name="checkmark-done-circle-outline" size={28} color={colors.success} />
              <Text
                style={[
                  typography.bodyMedium,
                  {
                    color: colors.text,
                    textAlign: 'center',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('no_recommendations')}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.textSecondary,
                    textAlign: 'center',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
              >
                {t('no_recommendations_sub')}
              </Text>
            </View>
          ) : (
            singleRecommendations.map((rec, index) => {
              const isHit = rec.transferType === 'HIT_WORTH_IT';
              return (
                <View
                  key={`${rec.sell.id}-${rec.buy.id}-${index}`}
                  style={[
                    styles.recCard,
                    shadows.sm,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.lg,
                    },
                  ]}
                >
                  <View style={styles.recBadgeRow}>
                    <View
                      style={[
                        styles.typeBadge,
                        {
                          backgroundColor: isHit ? colors.warningSoft : colors.primarySoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Ionicons
                        name={isHit ? 'flash-outline' : 'swap-horizontal'}
                        size={12}
                        color={isHit ? colors.warning : colors.primary}
                      />
                      <Text
                        style={[
                          typography.micro,
                          { color: isHit ? colors.warning : colors.primary },
                        ]}
                      >
                        {isHit ? t('hit_worth_it') : t('free_transfer')}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.gainPill,
                        {
                          backgroundColor: colors.priceRiseSoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.captionMedium,
                          TabularNums,
                          { color: colors.priceRise },
                        ]}
                      >
                        +{rec.netGain5GW.toFixed(1)} xP
                      </Text>
                    </View>
                  </View>

                  <View style={styles.transferPair}>
                    <View style={styles.playerCol}>
                      <View
                        style={[
                          styles.directionPill,
                          {
                            backgroundColor: colors.priceFallSoft,
                            borderRadius: radii.pill,
                          },
                        ]}
                      >
                        <Ionicons name="arrow-up-circle" size={12} color={colors.transferOut} />
                        <Text style={[typography.micro, TabularNums, { color: colors.transferOut }]}>
                          {t('out_label')} · £{(rec.sellingPrice / 10).toFixed(1)}m
                        </Text>
                      </View>
                      <PlayerCard
                        name={rec.sell.web_name}
                        team={rec.sell.team_short_name}
                        position={rec.sell.position}
                        price={rec.sellingPrice}
                        form={String(rec.sell.form ?? '0')}
                        player_image
                        player={rec.sell}
                        statusColor={colors.transferOut}
                        cardWidth={112}
                      />
                    </View>

                    <View
                      style={[
                        styles.swapCircle,
                        {
                          backgroundColor: colors.primarySoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Ionicons
                        name={isRTL ? 'arrow-back' : 'arrow-forward'}
                        size={18}
                        color={colors.primary}
                      />
                    </View>

                    <View style={styles.playerCol}>
                      <View
                        style={[
                          styles.directionPill,
                          {
                            backgroundColor: colors.priceRiseSoft,
                            borderRadius: radii.pill,
                          },
                        ]}
                      >
                        <Ionicons name="arrow-down-circle" size={12} color={colors.transferIn} />
                        <Text style={[typography.micro, TabularNums, { color: colors.transferIn }]}>
                          {t('in_label')} · £{(rec.buyPrice / 10).toFixed(1)}m
                        </Text>
                      </View>
                      <PlayerCard
                        name={rec.buy.web_name}
                        team={rec.buy.team_short_name}
                        position={rec.buy.position}
                        price={rec.buyPrice}
                        form={String(rec.buy.form ?? '0')}
                        player_image
                        player={rec.buy}
                        statusColor={colors.transferIn}
                        cardWidth={112}
                      />
                    </View>
                  </View>

                  <View
                    style={[
                      styles.reasonBox,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <Ionicons name="bulb-outline" size={16} color={colors.warning} />
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: colors.textSecondary,
                          flex: 1,
                          writingDirection: isRTL ? 'rtl' : 'ltr',
                        },
                      ]}
                    >
                      {formatSingleReason(rec)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}

          {doubleRecommendations.length > 0 && (
            <View style={styles.comboSection}>
              <View style={styles.sectionPad}>
                <SectionHeader
                  title={t('double_combos')}
                  subtitle={t('double_combos_sub')}
                  icon="git-compare-outline"
                />
              </View>

              {doubleRecommendations.map((combo, index) => (
                <View
                  key={`combo-${combo.legs[0].sell.id}-${combo.legs[1].sell.id}-${index}`}
                  style={[
                    styles.recCard,
                    shadows.sm,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.lg,
                    },
                  ]}
                >
                  <View style={styles.recBadgeRow}>
                    <View
                      style={[
                        styles.typeBadge,
                        {
                          backgroundColor: combo.hitJustified
                            ? colors.warningSoft
                            : colors.primarySoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.micro,
                          { color: combo.hitJustified ? colors.warning : colors.primary },
                        ]}
                      >
                        {combo.hitJustified ? t('hit_combo') : t('two_free_transfers')}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.gainPill,
                        {
                          backgroundColor: colors.priceRiseSoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.captionMedium,
                          TabularNums,
                          { color: colors.priceRise },
                        ]}
                      >
                        +{combo.combinedNetGain5GW.toFixed(1)} xP
                      </Text>
                    </View>
                  </View>

                  {combo.legs.map((leg, legIdx) => (
                    <View
                      key={`${leg.sell.id}-${leg.buy.id}-${legIdx}`}
                      style={[
                        styles.comboLegRow,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <Text style={[typography.captionMedium, { color: colors.transferOut, flex: 1 }]}>
                        {leg.sell.web_name} (£{(leg.sellingPrice / 10).toFixed(1)}m)
                      </Text>
                      <Ionicons
                        name={isRTL ? 'arrow-back' : 'arrow-forward'}
                        size={14}
                        color={colors.primary}
                      />
                      <Text
                        style={[
                          typography.captionMedium,
                          { color: colors.transferIn, flex: 1, textAlign: 'right' },
                        ]}
                      >
                        {leg.buy.web_name} (£{(leg.buyPrice / 10).toFixed(1)}m)
                      </Text>
                    </View>
                  ))}

                  <Text
                    style={[
                      typography.caption,
                      {
                        color: colors.textSecondary,
                        writingDirection: isRTL ? 'rtl' : 'ltr',
                      },
                    ]}
                  >
                    {formatComboReason(combo)}
                  </Text>
                </View>
              ))}
            </View>
          )}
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
    paddingTop: 14,
    paddingBottom: 32,
    gap: 16,
  },
  filterPad: {
    paddingHorizontal: 16,
  },
  section: {
    gap: 10,
  },
  sectionPad: {
    paddingHorizontal: 16,
    marginBottom: 2,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyCard: {
    marginHorizontal: 16,
    padding: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
  },
  recCard: {
    marginHorizontal: 16,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  recBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  gainPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  transferPair: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  playerCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  directionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  swapCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
  },
  comboSection: {
    gap: 10,
    marginTop: 8,
  },
  comboLegRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
});

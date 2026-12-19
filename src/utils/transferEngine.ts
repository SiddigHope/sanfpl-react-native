import type { TranslationKey } from '../i18n/translations';
import {
  buildXPContext,
  calculateMultiHorizonXP,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
  type MultiHorizonXPResult,
  type PlayerSummaryCache,
} from './xpEngine';

export const FREE_TRANSFER_THRESHOLD = 3.5;
export const HIT_GAIN_THRESHOLD = 7.5;
export const FORCED_OUT_HIT_THRESHOLD = 4.0;
export const MAX_PLAYERS_PER_CLUB = 3;
export const IN_FORM_THRESHOLD = 5.5;
export const IN_FORM_OVERRIDE_NET_GAIN = 6.5;

export type PositionFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
export type TransferBadgeType = 'FREE_TRANSFER' | 'HIT_WORTH_IT';

export interface SquadPickRaw {
  element: number;
  position: number;
  multiplier: number;
  is_captain?: boolean;
  is_vice_captain?: boolean;
  selling_price?: number;
  purchase_price?: number;
}

export interface DecoratedPlayer extends FPLPlayerRaw {
  team_short_name: string;
  position: string;
  fixture_difficulty: number;
  predicted_points: number;
  xp_5gw: number;
  xgi_per_90: number;
  p_play: number;
  p_60: number;
  is_dgw: boolean;
  is_bgw: boolean;
  dgw_gameweeks: number[];
  bgw_gameweeks: number[];
}

export interface SellCandidateEvaluation {
  player: DecoratedPlayer;
  pick: SquadPickRaw;
  sellingPrice: number;
  xpResult: MultiHorizonXPResult;
  xpPerMillion: number;
  sellScore: number;
  isForcedOut: boolean;
  isProtectedCore: boolean;
  isInFormProtected: boolean;
  toughFixtureCount: number;
  avgUpcomingFdr: number;
  sellReasons: string[];
  primarySellReasonKey: TranslationKey | null;
  primarySellReasonParams?: Record<string, string | number>;
}

export interface TransferReasonData {
  netGain: number;
  horizon: number;
  dgwGw: number | null;
  sellReasonKey: TranslationKey | null;
  sellReasonParams?: Record<string, string | number>;
  xgi90: number;
  rawXP: number;
  isGk: boolean;
}

export interface DoubleTransferReasonData {
  netGain: number;
  horizon: number;
  netCostMillions: number;
  dgwGw: number | null;
}

export interface SingleTransferRecommendation {
  sell: DecoratedPlayer;
  buy: DecoratedPlayer;
  sellingPrice: number;
  buyPrice: number;
  sellXP5GW: number;
  buyXP5GW: number;
  netGain5GW: number;
  sellScore: number;
  hitJustified: boolean;
  transferType: TransferBadgeType;
  reason: string;
  reasonData?: TransferReasonData;
  tags: string[];
}

export interface DoubleTransferLeg {
  sell: DecoratedPlayer;
  buy: DecoratedPlayer;
  sellingPrice: number;
  buyPrice: number;
  sellXP5GW: number;
  buyXP5GW: number;
  netGain5GW: number;
}

export interface DoubleTransferRecommendation {
  legs: [DoubleTransferLeg, DoubleTransferLeg];
  combinedSellPrice: number;
  combinedBuyPrice: number;
  combinedNetGain5GW: number;
  hitJustified: boolean;
  transferType: TransferBadgeType;
  reason: string;
  reasonData?: DoubleTransferReasonData;
  tags: string[];
}

export interface RecommendTransfersParams {
  players: FPLPlayerRaw[];
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  currentGameweek: number;
  picks: SquadPickRaw[];
  bank: number;
  freeTransfers?: number;
  positionFilter?: PositionFilter;
  horizon?: number;
  maxSingleRecommendations?: number;
  maxDoubleRecommendations?: number;
  playerSummaries?: Record<number, PlayerSummaryCache>;
}

export interface TransferEngineOutput {
  singleTransfers: SingleTransferRecommendation[];
  doubleTransfers: DoubleTransferRecommendation[];
  sellCandidates: SellCandidateEvaluation[];
  hasZeroBenchCover: boolean;
  playableBenchCount: number;
}

const POSITION_NAMES = ['GK', 'DEF', 'MID', 'FWD'] as const;

const POSITION_VALUE_BASELINES: Record<number, number> = {
  1: 3.4,
  2: 3.4,
  3: 3.2,
  4: 3.0,
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function enrichPicksWithInferredPurchasePrice(
  picks: SquadPickRaw[],
  transfers?: any[]
): SquadPickRaw[] {
  if (!Array.isArray(picks) || !Array.isArray(transfers) || transfers.length === 0) {
    return picks;
  }

  const latestInCostByElement = new Map<number, number>();
  const sortedTransfers = [...transfers].sort(
    (a, b) =>
      Number(b?.event ?? 0) - Number(a?.event ?? 0) ||
      String(b?.time ?? '').localeCompare(String(a?.time ?? ''))
  );

  for (const tr of sortedTransfers) {
    const elId = Number(tr?.element_in);
    const inCost = Number(tr?.element_in_cost);
    if (Number.isFinite(elId) && Number.isFinite(inCost) && inCost > 0 && !latestInCostByElement.has(elId)) {
      latestInCostByElement.set(elId, inCost);
    }
  }

  return picks.map((pick) => {
    if (
      (typeof pick.selling_price === 'number' && pick.selling_price > 0) ||
      (typeof pick.purchase_price === 'number' && pick.purchase_price > 0)
    ) {
      return pick;
    }
    const inferredCost = latestInCostByElement.get(Number(pick.element));
    return inferredCost ? { ...pick, purchase_price: inferredCost } : pick;
  });
}

export function resolveSellingPrice(
  pick: Partial<SquadPickRaw> | undefined,
  player: FPLPlayerRaw
): number {
  if (pick && typeof pick.selling_price === 'number' && pick.selling_price > 0) {
    return pick.selling_price;
  }
  if (pick && typeof pick.purchase_price === 'number' && pick.purchase_price > 0) {
    if (player.now_cost > pick.purchase_price) {
      return (
        pick.purchase_price +
        Math.floor((player.now_cost - pick.purchase_price) / 2)
      );
    }
    return player.now_cost;
  }
  return player.now_cost;
}

export function canSatisfyClubLimit(
  squadPlayers: FPLPlayerRaw[],
  outgoingIds: number[],
  incomingPlayers: FPLPlayerRaw[]
): boolean {
  const outSet = new Set(outgoingIds);
  const remaining = squadPlayers.filter((p) => !outSet.has(p.id));
  const remainingIds = new Set(remaining.map((p) => p.id));

  for (const incoming of incomingPlayers) {
    if (remainingIds.has(incoming.id)) {
      return false;
    }
    remainingIds.add(incoming.id);
  }

  const clubCounts: Record<number, number> = {};
  for (const p of [...remaining, ...incomingPlayers]) {
    clubCounts[p.team] = (clubCounts[p.team] || 0) + 1;
    if (clubCounts[p.team] > MAX_PLAYERS_PER_CLUB) {
      return false;
    }
  }

  return true;
}

function decoratePlayer(
  player: FPLPlayerRaw,
  teamsById: Map<number, FPLTeamRaw>,
  multiXP: MultiHorizonXPResult
): DecoratedPlayer {
  const gw0 = multiXP.perGameweek[0];
  return {
    ...player,
    team_short_name: teamsById.get(player.team)?.short_name || '',
    position: POSITION_NAMES[player.element_type - 1] || 'MID',
    fixture_difficulty: gw0?.effectiveDifficulty ?? 3,
    predicted_points: round1(gw0?.xp ?? 0),
    xp_5gw: multiXP.totalWeightedXP,
    xgi_per_90: gw0?.xGIPer90 ?? 0,
    p_play: gw0?.pPlay ?? 0,
    p_60: gw0?.p60 ?? 0,
    is_dgw: multiXP.hasDGW,
    is_bgw: Boolean(gw0?.isBlank),
    dgw_gameweeks: multiXP.dgwGameweeks,
    bgw_gameweeks: multiXP.bgwGameweeks,
  };
}

function canSellCandidate(
  candidate: SellCandidateEvaluation,
  netGain5GW: number
): boolean {
  if (!candidate.isInFormProtected) return true;
  if (candidate.xpResult.hasBGW) return true;
  return (
    netGain5GW >= IN_FORM_OVERRIDE_NET_GAIN && candidate.toughFixtureCount >= 2
  );
}

export function evaluateSellCandidates(
  squadEntries: {
    player: DecoratedPlayer;
    pick: SquadPickRaw;
    xpResult: MultiHorizonXPResult;
  }[],
  playerSummaries?: Record<number, PlayerSummaryCache>
): SellCandidateEvaluation[] {
  return squadEntries
    .map(({ player, pick, xpResult }) => {
      const sellingPrice = resolveSellingPrice(pick, player);
      const gw0 = xpResult.perGameweek[0];
      const status = String(player.status || 'a').toLowerCase();
      const chance =
        player.chance_of_playing_next_round !== null &&
        player.chance_of_playing_next_round !== undefined
          ? player.chance_of_playing_next_round
          : status === 'a'
            ? 100
            : 50;

      const formNum = parseFloat(String(player.form ?? '0')) || 0;
      const recentHistory = playerSummaries?.[player.id]?.history;
      let recentAvgPoints = 0;
      if (recentHistory && recentHistory.length > 0) {
        const last4 = [...recentHistory]
          .sort((a, b) => (b.round ?? 0) - (a.round ?? 0))
          .slice(0, 4);
        recentAvgPoints =
          last4.reduce((sum, item) => sum + (item.total_points ?? 0), 0) /
          last4.length;
      }

      const activeFixtures = xpResult.perGameweek.filter((gw) => !gw.isBlank);
      const toughFixtureCount = activeFixtures.filter(
        (gw) => gw.effectiveDifficulty >= 4
      ).length;
      const avgUpcomingFdr =
        activeFixtures.length > 0
          ? activeFixtures.reduce((sum, gw) => sum + gw.effectiveDifficulty, 0) /
            activeFixtures.length
          : 3;

      const isInFormProtected =
        status === 'a' &&
        (formNum >= IN_FORM_THRESHOLD || recentAvgPoints >= IN_FORM_THRESHOLD);

      let sellScore = 0;
      let isForcedOut = false;
      let isProtectedCore = false;
      const sellReasons: string[] = [];
      let primarySellReasonKey: TranslationKey | null = null;
      let primarySellReasonParams: Record<string, string | number> | undefined;

      if (status !== 'a' && status !== 'd') {
        sellScore += 50;
        isForcedOut = true;
        sellReasons.push(status === 's' ? 'Suspended' : 'Injured');
        primarySellReasonKey =
          status === 's' ? 'sell_reason_suspended' : 'sell_reason_injured';
      } else if (chance <= 50 || status === 'd') {
        sellScore += chance <= 50 ? 32 : 18;
        if (chance <= 25) isForcedOut = true;
        sellReasons.push(`Doubtful (${chance}%)`);
        primarySellReasonKey = 'sell_reason_doubtful';
        primarySellReasonParams = { chance };
      } else if (chance <= 75) {
        sellScore += 14;
        sellReasons.push(`Injury flag (${chance}%)`);
        primarySellReasonKey = 'sell_reason_injury_flag';
        primarySellReasonParams = { chance };
      }

      if (gw0 && gw0.p60 < 0.65 && status === 'a') {
        sellScore += Math.round((0.65 - gw0.p60) * 45);
        sellReasons.push('Minutes risk');
        if (!primarySellReasonKey) {
          primarySellReasonKey = 'sell_reason_minutes_risk';
        }
      }

      if (gw0?.isBlank) {
        sellScore += 26;
        isForcedOut = true;
        sellReasons.push(`Blank GW${gw0.gameweek}`);
        if (!primarySellReasonKey) {
          primarySellReasonKey = 'sell_reason_bgw';
          primarySellReasonParams = { gw: gw0.gameweek };
        }
      } else if (xpResult.hasBGW) {
        sellScore += 12;
        sellReasons.push(`Upcoming BGW${xpResult.bgwGameweeks[0]}`);
        if (!primarySellReasonKey) {
          primarySellReasonKey = 'sell_reason_upcoming_bgw';
          primarySellReasonParams = { gw: xpResult.bgwGameweeks[0] };
        }
      }

      if (
        status === 'a' &&
        formNum < 3.5 &&
        (avgUpcomingFdr >= 3.3 || toughFixtureCount >= 2)
      ) {
        sellScore += 22;
        sellReasons.push('Cold form & tough fixtures');
        if (!primarySellReasonKey) {
          primarySellReasonKey = 'sell_reason_cold_tough';
        }
      }

      const priceMillions = Math.max(4.0, player.now_cost / 10);
      const xpPerMillion = xpResult.totalWeightedXP / priceMillions;
      const baseline = POSITION_VALUE_BASELINES[player.element_type] ?? 3.2;
      if (!isInFormProtected && xpPerMillion < baseline) {
        sellScore += Math.min(20, Math.round((baseline - xpPerMillion) * 14));
      }

      const xgi90 = gw0?.xGIPer90 ?? 0;
      if (
        status === 'a' &&
        (gw0?.p60 ?? 0) >= 0.78 &&
        !gw0?.isBlank &&
        (xgi90 >= 0.55 || xpResult.totalWeightedXP >= 23)
      ) {
        isProtectedCore = true;
        sellScore = Math.max(0, sellScore - 15);
      }

      if (isInFormProtected && !xpResult.hasBGW) {
        sellScore = 0;
      }

      return {
        player,
        pick,
        sellingPrice,
        xpResult,
        xpPerMillion: round2(xpPerMillion),
        sellScore,
        isForcedOut,
        isProtectedCore,
        isInFormProtected,
        toughFixtureCount,
        avgUpcomingFdr: round2(avgUpcomingFdr),
        sellReasons,
        primarySellReasonKey,
        primarySellReasonParams,
      };
    })
    .sort((a, b) => b.sellScore - a.sellScore || a.xpPerMillion - b.xpPerMillion);
}

function buildTransferReason(
  sellEval: SellCandidateEvaluation,
  buyPlayer: DecoratedPlayer,
  buyXP: MultiHorizonXPResult,
  netGain5GW: number,
  horizon: number
): { reason: string; reasonData: TransferReasonData; tags: string[] } {
  const parts: string[] = [`+${netGain5GW.toFixed(1)} xP over next ${horizon} GWs`];
  const tags: string[] = [`+${netGain5GW.toFixed(1)} xP`];

  if (buyXP.hasDGW) {
    parts.push(`Upcoming DGW (GW${buyXP.dgwGameweeks[0]})`);
    tags.push(`DGW${buyXP.dgwGameweeks[0]}`);
  }

  if (sellEval.sellReasons.length > 0) {
    parts.push(`Replaces ${sellEval.sellReasons[0].toLowerCase()}`);
  }

  if (buyPlayer.xgi_per_90 > 0 && buyPlayer.element_type >= 2) {
    parts.push(`${buyPlayer.xgi_per_90.toFixed(2)} xGI/90`);
    tags.push(`${buyPlayer.xgi_per_90.toFixed(2)} xGI/90`);
  } else if (buyPlayer.element_type === 1) {
    parts.push(`${buyXP.totalRawXP.toFixed(1)} raw xP`);
  }

  return {
    reason: parts.join(' • '),
    reasonData: {
      netGain: netGain5GW,
      horizon,
      dgwGw: buyXP.hasDGW ? buyXP.dgwGameweeks[0] : null,
      sellReasonKey: sellEval.primarySellReasonKey,
      sellReasonParams: sellEval.primarySellReasonParams,
      xgi90: buyPlayer.xgi_per_90,
      rawXP: buyXP.totalRawXP,
      isGk: buyPlayer.element_type === 1,
    },
    tags,
  };
}

export function recommendTransfers(
  params: RecommendTransfersParams
): TransferEngineOutput {
  const {
    players,
    teams,
    fixtures,
    currentGameweek,
    picks,
    bank,
    freeTransfers = 1,
    positionFilter = 'ALL',
    horizon = 5,
    maxSingleRecommendations = 5,
    maxDoubleRecommendations = 3,
    playerSummaries,
  } = params;

  if (!players.length || !teams.length || !picks.length) {
    return {
      singleTransfers: [],
      doubleTransfers: [],
      sellCandidates: [],
      hasZeroBenchCover: false,
      playableBenchCount: 0,
    };
  }

  const context = buildXPContext(teams, fixtures, currentGameweek, playerSummaries);
  const xpByPlayerId = new Map<number, MultiHorizonXPResult>();
  const decoratedById = new Map<number, DecoratedPlayer>();

  for (const player of players) {
    const multi = calculateMultiHorizonXP(player, currentGameweek, context, horizon);
    xpByPlayerId.set(player.id, multi);
    decoratedById.set(player.id, decoratePlayer(player, context.teamsById, multi));
  }

  const squadEntries: {
    player: DecoratedPlayer;
    pick: SquadPickRaw;
    xpResult: MultiHorizonXPResult;
  }[] = [];

  for (const pick of picks) {
    const player = decoratedById.get(pick.element);
    const xpResult = xpByPlayerId.get(pick.element);
    if (player && xpResult) {
      squadEntries.push({ player, pick, xpResult });
    }
  }

  const squadPlayers = squadEntries.map((e) => e.player);
  const benchEntries = squadEntries.filter(
    (e) => e.pick.multiplier === 0 || e.pick.position >= 12
  );
  const playableBenchCount = benchEntries.filter((e) => {
    const gw0 = e.xpResult.perGameweek[0];
    return Boolean(gw0 && !gw0.isBlank && gw0.pPlay >= 0.5);
  }).length;
  const hasZeroBenchCover = playableBenchCount === 0;

  const sellCandidates = evaluateSellCandidates(squadEntries, playerSummaries);
  const filteredSellCandidates =
    positionFilter === 'ALL'
      ? sellCandidates
      : sellCandidates.filter((c) => c.player.position === positionFilter);

  const safeBank = Math.max(0, Number(bank || 0));

  const allSingleMoves: (SingleTransferRecommendation & { rankScore: number })[] = [];

  for (const candidate of filteredSellCandidates) {
    const availableBudget = safeBank + candidate.sellingPrice;
    let bestForSell: (SingleTransferRecommendation & { rankScore: number }) | null = null;

    for (const buyer of decoratedById.values()) {
      if (buyer.element_type !== candidate.player.element_type) continue;
      if (buyer.now_cost > availableBudget) continue;
      if (!canSatisfyClubLimit(squadPlayers, [candidate.player.id], [buyer])) continue;

      const buyXP = xpByPlayerId.get(buyer.id)!;
      const netGain5GW = round2(buyXP.totalWeightedXP - candidate.xpResult.totalWeightedXP);

      if (!canSellCandidate(candidate, netGain5GW)) continue;

      const minRequiredGain = candidate.isForcedOut ? 1.5 : FREE_TRANSFER_THRESHOLD;
      if (netGain5GW < minRequiredGain) continue;

      const hitJustified =
        netGain5GW >= HIT_GAIN_THRESHOLD ||
        (candidate.isForcedOut &&
          hasZeroBenchCover &&
          netGain5GW >= FORCED_OUT_HIT_THRESHOLD);

      const transferType: TransferBadgeType =
        freeTransfers >= 1 ? 'FREE_TRANSFER' : hitJustified ? 'HIT_WORTH_IT' : 'FREE_TRANSFER';

      if (freeTransfers === 0 && !hitJustified) {
        continue;
      }

      const rankScore = netGain5GW + candidate.sellScore * 0.08;
      if (!bestForSell || rankScore > bestForSell.rankScore) {
        const { reason, reasonData, tags } = buildTransferReason(
          candidate,
          buyer,
          buyXP,
          netGain5GW,
          horizon
        );
        const badgeLabel =
          hitJustified && freeTransfers === 0 ? '-4 Hit Worth It' : 'Free Transfer';

        bestForSell = {
          sell: candidate.player,
          buy: buyer,
          sellingPrice: candidate.sellingPrice,
          buyPrice: buyer.now_cost,
          sellXP5GW: candidate.xpResult.totalWeightedXP,
          buyXP5GW: buyXP.totalWeightedXP,
          netGain5GW,
          sellScore: candidate.sellScore,
          hitJustified,
          transferType,
          reason,
          reasonData,
          tags: [badgeLabel, ...tags],
          rankScore,
        };
      }
    }

    if (bestForSell) {
      allSingleMoves.push(bestForSell);
    }
  }

  allSingleMoves.sort((a, b) => b.rankScore - a.rankScore);
  const singleTransfers: SingleTransferRecommendation[] = allSingleMoves
    .slice(0, maxSingleRecommendations)
    .map(({ rankScore: _rankScore, ...rest }) => rest);

  // 2-Transfer Combo Suggestions
  const bestSingleGain = singleTransfers[0]?.netGain5GW ?? 0;

  const topSellPoolMap = new Map<number, SellCandidateEvaluation>();
  filteredSellCandidates.slice(0, 5).forEach((c) => topSellPoolMap.set(c.player.id, c));
  sellCandidates
    .filter((c) => c.player.now_cost >= 75 && !c.isProtectedCore && !c.isInFormProtected)
    .slice(0, 3)
    .forEach((c) => topSellPoolMap.set(c.player.id, c));
  const sellPool = Array.from(topSellPoolMap.values());

  const topBuyersByPos = new Map<number, DecoratedPlayer[]>();
  for (const pos of [1, 2, 3, 4]) {
    const posBuyers = Array.from(decoratedById.values())
      .filter((p) => p.element_type === pos)
      .sort((a, b) => b.xp_5gw - a.xp_5gw)
      .slice(0, 12);
    topBuyersByPos.set(pos, posBuyers);
  }

  const doubleCandidates: (DoubleTransferRecommendation & { rankScore: number })[] = [];

  for (let i = 0; i < sellPool.length; i++) {
    for (let j = i + 1; j < sellPool.length; j++) {
      const sellA = sellPool[i];
      const sellB = sellPool[j];

      if (
        positionFilter !== 'ALL' &&
        sellA.player.position !== positionFilter &&
        sellB.player.position !== positionFilter
      ) {
        continue;
      }

      const combinedSellPrice = sellA.sellingPrice + sellB.sellingPrice;
      const totalBudget = safeBank + combinedSellPrice;

      const buyersA = topBuyersByPos.get(sellA.player.element_type) ?? [];
      const buyersB = topBuyersByPos.get(sellB.player.element_type) ?? [];

      let bestPairForSells: (DoubleTransferRecommendation & { rankScore: number }) | null =
        null;

      for (const buyA of buyersA) {
        for (const buyB of buyersB) {
          if (buyA.id === buyB.id) continue;
          const combinedBuyPrice = buyA.now_cost + buyB.now_cost;
          if (combinedBuyPrice > totalBudget) continue;
          if (
            !canSatisfyClubLimit(
              squadPlayers,
              [sellA.player.id, sellB.player.id],
              [buyA, buyB]
            )
          ) {
            continue;
          }

          const buyAXP = xpByPlayerId.get(buyA.id)!;
          const buyBXP = xpByPlayerId.get(buyB.id)!;

          const gainA = round2(buyAXP.totalWeightedXP - sellA.xpResult.totalWeightedXP);
          const gainB = round2(buyBXP.totalWeightedXP - sellB.xpResult.totalWeightedXP);

          if (!canSellCandidate(sellA, gainA) || !canSellCandidate(sellB, gainB)) {
            continue;
          }

          const combinedNetGain5GW = round2(gainA + gainB);

          if (combinedNetGain5GW < 6.5) continue;
          if (combinedNetGain5GW < bestSingleGain + 3.5) continue;

          const unlocksBudgetUpgrade =
            (buyA.now_cost > safeBank + sellA.sellingPrice ||
              buyB.now_cost > safeBank + sellB.sellingPrice) &&
            combinedNetGain5GW >= 8.0;
          const bothLegsPositive = gainA >= 2.0 && gainB >= 2.0;
          if (!unlocksBudgetUpgrade && !bothLegsPositive) continue;

          const hitJustified =
            freeTransfers >= 2
              ? false
              : freeTransfers === 1
                ? combinedNetGain5GW >= 11.0
                : combinedNetGain5GW >= 15.0;

          const transferType: TransferBadgeType =
            freeTransfers >= 2 ? 'FREE_TRANSFER' : 'HIT_WORTH_IT';

          if (freeTransfers < 2 && !hitJustified) continue;

          const rankScore =
            combinedNetGain5GW +
            (unlocksBudgetUpgrade ? 1.5 : 0) +
            (sellA.sellScore + sellB.sellScore) * 0.04;

          if (!bestPairForSells || rankScore > bestPairForSells.rankScore) {
            const actionLabel =
              freeTransfers >= 2 ? '2 Free Transfers' : '-4 Hit Combo';
            const reasonParts = [
              `+${combinedNetGain5GW.toFixed(1)} xP over ${horizon} GWs`,
            ];
            if (unlocksBudgetUpgrade) {
              reasonParts.push('Unlocks premium upgrade via funds reallocation');
            }
            if (buyAXP.hasDGW || buyBXP.hasDGW) {
              const dgw = buyAXP.dgwGameweeks[0] ?? buyBXP.dgwGameweeks[0];
              reasonParts.push(`Targets DGW${dgw}`);
            }

            bestPairForSells = {
              legs: [
                {
                  sell: sellA.player,
                  buy: buyA,
                  sellingPrice: sellA.sellingPrice,
                  buyPrice: buyA.now_cost,
                  sellXP5GW: sellA.xpResult.totalWeightedXP,
                  buyXP5GW: buyAXP.totalWeightedXP,
                  netGain5GW: gainA,
                },
                {
                  sell: sellB.player,
                  buy: buyB,
                  sellingPrice: sellB.sellingPrice,
                  buyPrice: buyB.now_cost,
                  sellXP5GW: sellB.xpResult.totalWeightedXP,
                  buyXP5GW: buyBXP.totalWeightedXP,
                  netGain5GW: gainB,
                },
              ],
              combinedSellPrice,
              combinedBuyPrice,
              combinedNetGain5GW,
              hitJustified,
              transferType,
              reason: reasonParts.join(' • '),
              reasonData: {
                netGain: combinedNetGain5GW,
                horizon,
                netCostMillions: round1((combinedBuyPrice - combinedSellPrice) / 10),
                dgwGw:
                  buyAXP.hasDGW || buyBXP.hasDGW
                    ? buyAXP.dgwGameweeks[0] ?? buyBXP.dgwGameweeks[0]
                    : null,
              },
              tags: [actionLabel, `+${combinedNetGain5GW.toFixed(1)} xP`],
              rankScore,
            };
          }
        }
      }

      if (bestPairForSells) {
        doubleCandidates.push(bestPairForSells);
      }
    }
  }

  doubleCandidates.sort((a, b) => b.rankScore - a.rankScore);
  const doubleTransfers: DoubleTransferRecommendation[] = doubleCandidates
    .slice(0, maxDoubleRecommendations)
    .map(({ rankScore: _rankScore, ...rest }) => rest);

  return {
    singleTransfers,
    doubleTransfers,
    sellCandidates,
    hasZeroBenchCover,
    playableBenchCount,
  };
}

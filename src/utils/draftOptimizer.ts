import type { TranslationKey } from '../i18n/translations';
import {
  optimizeTeam,
  type EnrichedPlayer,
} from './fplCalculations';
import type { SquadPickRaw } from './transferEngine';
import {
  buildXPContext,
  calculateCaptaincyScore,
  calculateMultiHorizonXP,
  calculatePlayerXP,
  formatNextOpponent,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
  type MultiHorizonXPResult,
  type PlayerXPResult,
} from './xpEngine';

export const DRAFT_BUDGET = 1000; // £100.0m in FPL API scale
export const MAX_PER_CLUB = 3;
export const DRAFT_QUOTAS: Record<number, number> = {
  1: 2,
  2: 5,
  3: 5,
  4: 3,
};

export const WILDCARD_DECAY = [
  1.0, 0.96, 0.92, 0.88, 0.84, 0.8, 0.76, 0.72,
] as const;

export type DraftMode = 'next_gw' | 'wildcard' | 'free_hit';
export type ChipName = 'wildcard' | 'freehit' | 'bboost' | '3xc';

export interface DraftPlayerCandidate {
  raw: FPLPlayerRaw;
  enriched: EnrichedPlayer;
  gw1XP: PlayerXPResult;
  multiXP: MultiHorizonXPResult;
  objectiveScore: number;
}

export interface DraftResult {
  mode: DraftMode;
  targetGameweek: number;
  formation: string;
  squad: EnrichedPlayer[];
  starting: EnrichedPlayer[];
  bench: EnrichedPlayer[];
  captain: EnrichedPlayer | null;
  viceCaptain: EnrichedPlayer | null;
  totalCost: number;
  remainingBudget: number;
  startingCost: number;
  benchCost: number;
  startingXIProjectedXP: number;
  totalSquadProjectedXP: number;
  squad5GWXP: number;
  isValid: boolean;
}

export interface DgwEventInfo {
  event: number;
  teams: { id: number; short_name: string; fixtureCount: number }[];
}

export interface BgwEventInfo {
  event: number;
  teams: { id: number; short_name: string }[];
}

export interface DgwsAndBgwsSummary {
  dgws: DgwEventInfo[];
  bgws: BgwEventInfo[];
}

export interface ChipRecommendation {
  chip: ChipName;
  status: 'available' | 'played';
  playedEvent: number | null;
  recommendedGw: number | null;
  confidence: 'high' | 'medium' | 'low';
  metricLabelKey: TranslationKey;
  metricValue: string;
  reasonKey: TranslationKey;
  reasonParams: Record<string, string | number>;
}

export interface ChipsStrategyResult {
  dgwsAndBgws: DgwsAndBgwsSummary;
  chips: ChipRecommendation[];
  userBenchXP: number | null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeObjectiveScore(
  player: FPLPlayerRaw,
  gw1XP: PlayerXPResult,
  multi3XP: MultiHorizonXPResult,
  multi8XP: MultiHorizonXPResult,
  mode: DraftMode
): number {
  const form = Number(player.form || 0) || 0;
  const ict = Number(player.ict_index || 0) || 0;
  const threat = Number(player.threat || 0) || 0;
  const minutes = Number(player.minutes || 0) || 0;
  const games = Math.max(1, minutes / 90);
  const ictPerGame = minutes > 0 ? ict / games : 0;
  const threatPerGame = minutes > 0 ? threat / games : 0;
  const priceM = Math.max(4.0, (player.now_cost || 40) / 10);
  const status = String(player.status || 'a').toLowerCase();
  const chance =
    player.chance_of_playing_next_round !== null &&
    player.chance_of_playing_next_round !== undefined
      ? player.chance_of_playing_next_round
      : status === 'a'
        ? 100
        : 50;

  if (mode === 'next_gw') {
    // Balanced sustainable 15-man squad: 50/50 blend of next-GW xP and 3-GW average xP
    const avg3GwXP = multi3XP.totalWeightedXP / 2.85;
    const blend = 0.5 * gw1XP.xp + 0.5 * avg3GwXP;
    const statusFactor = status === 'd' ? 0.65 : chance < 100 ? chance / 100 : 1.0;
    const rotationFactor = gw1XP.p60 < 0.78 ? 0.8 : 1.0;
    return round2(blend * statusFactor * rotationFactor + form * 0.08);
  }

  if (mode === 'wildcard') {
    // Long-term 6-8 GW horizon: nailedness, form, ICT, xGI/90, value efficiency, spike dampening
    const nailedMultiplier =
      gw1XP.p60 >= 0.85 ? 1.12 : gw1XP.p60 < 0.75 ? 0.72 : 0.96;
    const avg8GwXP = multi8XP.totalWeightedXP / Math.max(1, multi8XP.horizon);
    const spikeDampening = 0.35 * Math.max(0, gw1XP.xp - avg8GwXP);
    const valueEfficiency = (multi8XP.totalWeightedXP / priceM) * 2.2;
    const baseScore =
      multi8XP.totalWeightedXP * nailedMultiplier +
      valueEfficiency +
      form * 0.65 +
      ictPerGame * 0.25 +
      gw1XP.xGIPer90 * 3.8 -
      spikeDampening;
    return round2(Math.max(0, baseScore));
  }

  // free_hit: Exclusive 1-GW maximum upside, ignoring future fixtures
  if (gw1XP.isBlank || gw1XP.xp <= 0) return 0;

  const dgwBoost = gw1XP.isDouble ? 2.8 : 0;
  const fdr = gw1XP.effectiveDifficulty || 3;
  const fdrBoost = fdr <= 2 ? 1.25 : fdr >= 4 ? -1.1 : 0;
  const attackerCeiling =
    gw1XP.xGPer90 * 2.6 +
    threatPerGame * 0.04 +
    (player.penalties_order === 1 ? 0.85 : 0);

  return round2(Math.max(0, gw1XP.xp + dgwBoost + fdrBoost + attackerCeiling));
}

function isClubLimitSatisfied(squad: DraftPlayerCandidate[]): boolean {
  const counts: Record<number, number> = {};
  for (const item of squad) {
    counts[item.raw.team] = (counts[item.raw.team] || 0) + 1;
    if (counts[item.raw.team] > MAX_PER_CLUB) return false;
  }
  return true;
}

function validateSquadRules(squad: DraftPlayerCandidate[]): boolean {
  if (squad.length !== 15) return false;
  const totalCost = squad.reduce((sum, p) => sum + p.raw.now_cost, 0);
  if (totalCost > DRAFT_BUDGET) return false;

  const ids = new Set(squad.map((p) => p.raw.id));
  if (ids.size !== 15) return false;

  const posCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const p of squad) {
    posCounts[p.raw.element_type] = (posCounts[p.raw.element_type] || 0) + 1;
  }
  for (const pos of [1, 2, 3, 4]) {
    if (posCounts[pos] !== DRAFT_QUOTAS[pos]) return false;
  }

  return isClubLimitSatisfied(squad);
}

export function buildOptimalDraftSquad(params: {
  players: FPLPlayerRaw[];
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  targetGameweek: number;
  mode: DraftMode;
  currentGameweek?: number;
}): DraftResult {
  const {
    players,
    teams,
    fixtures,
    targetGameweek,
    mode,
    currentGameweek = targetGameweek,
  } = params;

  if (!players.length || !teams.length) {
    return {
      mode,
      targetGameweek,
      formation: '3-4-3',
      squad: [],
      starting: [],
      bench: [],
      captain: null,
      viceCaptain: null,
      totalCost: 0,
      remainingBudget: DRAFT_BUDGET,
      startingCost: 0,
      benchCost: 0,
      startingXIProjectedXP: 0,
      totalSquadProjectedXP: 0,
      squad5GWXP: 0,
      isValid: false,
    };
  }

  const context = buildXPContext(teams, fixtures, currentGameweek);

  const candidates: DraftPlayerCandidate[] = players
    .filter((p) => {
      if (!DRAFT_QUOTAS[p.element_type] || !p.now_cost || p.now_cost <= 0) {
        return false;
      }
      const status = String(p.status || 'a').toLowerCase();
      if (mode === 'wildcard') {
        return status === 'a';
      }
      return status === 'a' || status === 'd';
    })
    .map((raw) => {
      const gw1XP = calculatePlayerXP(raw, targetGameweek, context);
      const multi3XP = calculateMultiHorizonXP(raw, targetGameweek, context, 3);
      const multi8XP = calculateMultiHorizonXP(
        raw,
        targetGameweek,
        context,
        8,
        WILDCARD_DECAY
      );
      const multi5XP = calculateMultiHorizonXP(raw, targetGameweek, context, 5);
      const team = context.teamsById.get(raw.team);
      const nextOpp = formatNextOpponent(raw.team, targetGameweek, context);
      const predictedPoints = round1(gw1XP.xp);
      const enriched: EnrichedPlayer = {
        ...raw,
        id: raw.id,
        web_name: raw.web_name,
        team: raw.team,
        team_short_name: team?.short_name || '',
        element_type: raw.element_type,
        position: ['GK', 'DEF', 'MID', 'FWD'][raw.element_type - 1] || 'MID',
        now_cost: raw.now_cost,
        form: String(raw.form ?? '0'),
        total_points: Number(raw.total_points ?? 0),
        minutes: Number(raw.minutes ?? 0),
        goals_scored: Number(raw.goals_scored ?? 0),
        assists: Number(raw.assists ?? 0),
        clean_sheets: Number(raw.clean_sheets ?? 0),
        goals_conceded: Number(raw.goals_conceded ?? 0),
        own_goals: Number(raw.own_goals ?? 0),
        penalties_saved: Number(raw.penalties_saved ?? 0),
        penalties_missed: Number(raw.penalties_missed ?? 0),
        yellow_cards: Number(raw.yellow_cards ?? 0),
        red_cards: Number(raw.red_cards ?? 0),
        saves: Number(raw.saves ?? 0),
        bonus: Number(raw.bonus ?? 0),
        bps: Number(raw.bps ?? 0),
        influence: String(raw.influence ?? '0'),
        creativity: String(raw.creativity ?? '0'),
        threat: String(raw.threat ?? '0'),
        ict_index: String(raw.ict_index ?? '0'),
        chance_of_playing_next_round: raw.chance_of_playing_next_round ?? null,
        chance_of_playing_this_round: raw.chance_of_playing_this_round ?? null,
        fixture_difficulty: gw1XP.effectiveDifficulty || 3,
        predicted_points: predictedPoints,
        captain_score: calculateCaptaincyScore(gw1XP),
        p_play: gw1XP.pPlay,
        p_60: gw1XP.p60,
        expected_minutes: gw1XP.expectedMinutes,
        xg_per_90: gw1XP.xGPer90,
        xa_per_90: gw1XP.xAPer90,
        xgi_per_90: gw1XP.xGIPer90,
        xp_5gw:
          mode === 'wildcard'
            ? multi8XP.totalWeightedXP
            : multi5XP.totalWeightedXP,
        is_dgw: gw1XP.isDouble,
        is_bgw: gw1XP.isBlank,
        xp_breakdown: gw1XP.breakdown,
        next_opponent_label: nextOpp.label,
        next_opponent_fdr: nextOpp.fdr,
      };
      const objectiveScore = computeObjectiveScore(
        raw,
        gw1XP,
        multi3XP,
        multi8XP,
        mode
      );

      return {
        raw,
        enriched,
        gw1XP,
        multiXP: mode === 'wildcard' ? multi8XP : multi5XP,
        objectiveScore,
      };
    });

  const byPos = (pos: number) =>
    candidates.filter((c) => c.raw.element_type === pos);

  // Phase A: Feasible cheapest baseline obeying 2/5/5/3 and <= 3 per club
  const squad: DraftPlayerCandidate[] = [];
  const clubCounts: Record<number, number> = {};
  const selectedIds = new Set<number>();

  for (const pos of [1, 2, 3, 4]) {
    const quota = DRAFT_QUOTAS[pos];
    const cheapestPool = [...byPos(pos)].sort((a, b) => {
      if (mode === 'free_hit') {
        // For Free Hit bench fodder, prefer cheap playable assets (minutes > 0)
        const aPlayable = (a.raw.minutes || 0) > 180 ? 1 : 0;
        const bPlayable = (b.raw.minutes || 0) > 180 ? 1 : 0;
        if (a.raw.now_cost !== b.raw.now_cost) {
          return a.raw.now_cost - b.raw.now_cost;
        }
        return bPlayable - aPlayable || b.objectiveScore - a.objectiveScore;
      }
      return a.raw.now_cost - b.raw.now_cost || b.objectiveScore - a.objectiveScore;
    });

    for (const candidate of cheapestPool) {
      if (squad.filter((s) => s.raw.element_type === pos).length >= quota) break;
      const clubCount = clubCounts[candidate.raw.team] || 0;
      if (clubCount >= MAX_PER_CLUB) continue;

      squad.push(candidate);
      selectedIds.add(candidate.raw.id);
      clubCounts[candidate.raw.team] = clubCount + 1;
    }
  }

  let totalCost = squad.reduce((sum, p) => sum + p.raw.now_cost, 0);

  if (squad.length < 15 || totalCost > DRAFT_BUDGET) {
    return {
      mode,
      targetGameweek,
      formation: '3-4-3',
      squad: squad.map((s) => s.enriched),
      starting: [],
      bench: [],
      captain: null,
      viceCaptain: null,
      totalCost,
      remainingBudget: DRAFT_BUDGET - totalCost,
      startingCost: 0,
      benchCost: 0,
      startingXIProjectedXP: 0,
      totalSquadProjectedXP: 0,
      squad5GWXP: 0,
      isValid: false,
    };
  }

  // Slot priority weights differentiate the 3 modes cleanly without 3-4-3 bias:
  // Dynamically evaluate all 7 legal FPL formations by objectiveScore for the current 15 players.
  const LEGAL_FORMATIONS: [number, number, number][] = [
    [3, 4, 3],
    [3, 5, 2],
    [4, 3, 3],
    [4, 4, 2],
    [4, 5, 1],
    [5, 3, 2],
    [5, 4, 1],
  ];

  const getStarterIdSet = (): Set<number> => {
    const byObj = (pos: number) =>
      squad
        .filter((s) => s.raw.element_type === pos)
        .sort((a, b) => b.objectiveScore - a.objectiveScore || b.raw.now_cost - a.raw.now_cost);
    const gks = byObj(1);
    const defs = byObj(2);
    const mids = byObj(3);
    const fwds = byObj(4);

    let bestIds: number[] = [];
    let bestTotal = -Infinity;

    for (const [nDef, nMid, nFwd] of LEGAL_FORMATIONS) {
      if (gks.length < 1 || defs.length < nDef || mids.length < nMid || fwds.length < nFwd) {
        continue;
      }
      const line = [
        gks[0],
        ...defs.slice(0, nDef),
        ...mids.slice(0, nMid),
        ...fwds.slice(0, nFwd),
      ];
      const total = line.reduce((sum, item) => sum + item.objectiveScore, 0);
      if (total > bestTotal) {
        bestTotal = total;
        bestIds = line.map((item) => item.raw.id);
      }
    }

    return new Set(bestIds);
  };

  let cachedStarterIds = getStarterIdSet();
  const refreshStarterIds = () => {
    cachedStarterIds = getStarterIdSet();
  };

  const getSlotPriorityWeight = (index: number) => {
    const item = squad[index];
    if (cachedStarterIds.has(item.raw.id)) return 1.0;
    if (mode === 'free_hit') return 0;
    if (mode === 'wildcard') return 0.85;
    return 0.55;
  };

  const topPoolByPos = new Map<number, DraftPlayerCandidate[]>();
  for (const pos of [1, 2, 3, 4]) {
    const sorted = [...byPos(pos)]
      .sort((a, b) => b.objectiveScore - a.objectiveScore)
      .slice(0, 50);
    topPoolByPos.set(pos, sorted);
  }

  // Phase B: Greedy marginal-value upgrades
  for (let iter = 0; iter < 95; iter++) {
    let bestMove: {
      slotIdx: number;
      replacement: DraftPlayerCandidate;
      efficiency: number;
    } | null = null;

    for (let i = 0; i < squad.length; i++) {
      const current = squad[i];
      const slotWeight = getSlotPriorityWeight(i);
      if (slotWeight <= 0) continue;

      const pool = topPoolByPos.get(current.raw.element_type) ?? [];

      for (const candidate of pool) {
        if (selectedIds.has(candidate.raw.id)) continue;
        if (
          mode === 'next_gw' &&
          slotWeight < 1 &&
          candidate.gw1XP.pPlay < 0.6
        ) {
          continue;
        }
        const costDelta = candidate.raw.now_cost - current.raw.now_cost;
        if (totalCost + costDelta > DRAFT_BUDGET) continue;

        const scoreDelta = candidate.objectiveScore - current.objectiveScore;
        if (scoreDelta <= 0.01) continue;

        const newClubCount =
          (clubCounts[candidate.raw.team] || 0) +
          (candidate.raw.team === current.raw.team ? 0 : 1);
        if (newClubCount > MAX_PER_CLUB) continue;

        const weightedGain = scoreDelta * slotWeight;
        const efficiency =
          costDelta <= 0
            ? weightedGain * 100 - costDelta
            : weightedGain / Math.max(1, costDelta);

        if (!bestMove || efficiency > bestMove.efficiency) {
          bestMove = { slotIdx: i, replacement: candidate, efficiency };
        }
      }
    }

    if (!bestMove) break;

    const old = squad[bestMove.slotIdx];
    selectedIds.delete(old.raw.id);
    clubCounts[old.raw.team] = Math.max(0, (clubCounts[old.raw.team] || 1) - 1);

    squad[bestMove.slotIdx] = bestMove.replacement;
    selectedIds.add(bestMove.replacement.raw.id);
    clubCounts[bestMove.replacement.raw.team] =
      (clubCounts[bestMove.replacement.raw.team] || 0) + 1;
    totalCost += bestMove.replacement.raw.now_cost - old.raw.now_cost;
    refreshStarterIds();
  }

  // Phase C: Pure score-maximizing swaps with remaining budget
  for (let iter = 0; iter < 35; iter++) {
    let bestSwap: {
      slotIdx: number;
      replacement: DraftPlayerCandidate;
      gain: number;
    } | null = null;

    for (let i = 0; i < squad.length; i++) {
      const current = squad[i];
      const slotWeight = getSlotPriorityWeight(i);
      if (slotWeight <= 0) continue;

      const pool = topPoolByPos.get(current.raw.element_type) ?? [];

      for (const candidate of pool) {
        if (selectedIds.has(candidate.raw.id)) continue;
        const costDelta = candidate.raw.now_cost - current.raw.now_cost;
        if (totalCost + costDelta > DRAFT_BUDGET) continue;

        const gain = (candidate.objectiveScore - current.objectiveScore) * slotWeight;
        if (gain <= 0.02) continue;

        const newClubCount =
          (clubCounts[candidate.raw.team] || 0) +
          (candidate.raw.team === current.raw.team ? 0 : 1);
        if (newClubCount > MAX_PER_CLUB) continue;

        if (!bestSwap || gain > bestSwap.gain) {
          bestSwap = { slotIdx: i, replacement: candidate, gain };
        }
      }
    }

    if (!bestSwap) break;

    const old = squad[bestSwap.slotIdx];
    selectedIds.delete(old.raw.id);
    clubCounts[old.raw.team] = Math.max(0, (clubCounts[old.raw.team] || 1) - 1);

    squad[bestSwap.slotIdx] = bestSwap.replacement;
    selectedIds.add(bestSwap.replacement.raw.id);
    clubCounts[bestSwap.replacement.raw.team] =
      (clubCounts[bestSwap.replacement.raw.team] || 0) + 1;
    totalCost += bestSwap.replacement.raw.now_cost - old.raw.now_cost;
    refreshStarterIds();
  }

  // Phase D (Free Hit / High-Ceiling Starter Polish): 2-for-2 starter reallocation
  if (mode === 'free_hit') {
    for (let pass = 0; pass < 4; pass++) {
      let bestPair: {
        idxA: number;
        idxB: number;
        repA: DraftPlayerCandidate;
        repB: DraftPlayerCandidate;
        netGain: number;
      } | null = null;

      const starterIndices = squad
        .map((_, idx) => idx)
        .filter((idx) => getSlotPriorityWeight(idx) === 1.0);

      for (let a = 0; a < starterIndices.length; a++) {
        for (let b = a + 1; b < starterIndices.length; b++) {
          const idxA = starterIndices[a];
          const idxB = starterIndices[b];
          const curA = squad[idxA];
          const curB = squad[idxB];

          const poolA = (topPoolByPos.get(curA.raw.element_type) ?? []).slice(0, 15);
          const poolB = (topPoolByPos.get(curB.raw.element_type) ?? []).slice(0, 15);

          for (const repA of poolA) {
            if (selectedIds.has(repA.raw.id)) continue;
            for (const repB of poolB) {
              if (repB.raw.id === repA.raw.id || selectedIds.has(repB.raw.id)) {
                continue;
              }
              const newCost =
                totalCost -
                curA.raw.now_cost -
                curB.raw.now_cost +
                repA.raw.now_cost +
                repB.raw.now_cost;
              if (newCost > DRAFT_BUDGET) continue;

              const netGain =
                repA.objectiveScore +
                repB.objectiveScore -
                (curA.objectiveScore + curB.objectiveScore);
              if (netGain <= 0.15) continue;

              const tempCounts: Record<number, number> = { ...clubCounts };
              tempCounts[curA.raw.team] = Math.max(0, (tempCounts[curA.raw.team] || 1) - 1);
              tempCounts[curB.raw.team] = Math.max(0, (tempCounts[curB.raw.team] || 1) - 1);
              tempCounts[repA.raw.team] = (tempCounts[repA.raw.team] || 0) + 1;
              tempCounts[repB.raw.team] = (tempCounts[repB.raw.team] || 0) + 1;
              if (
                tempCounts[repA.raw.team] > MAX_PER_CLUB ||
                tempCounts[repB.raw.team] > MAX_PER_CLUB
              ) {
                continue;
              }

              if (!bestPair || netGain > bestPair.netGain) {
                bestPair = { idxA, idxB, repA, repB, netGain };
              }
            }
          }
        }
      }

      if (!bestPair) break;
      const oldA = squad[bestPair.idxA];
      const oldB = squad[bestPair.idxB];
      selectedIds.delete(oldA.raw.id);
      selectedIds.delete(oldB.raw.id);
      clubCounts[oldA.raw.team] = Math.max(0, (clubCounts[oldA.raw.team] || 1) - 1);
      clubCounts[oldB.raw.team] = Math.max(0, (clubCounts[oldB.raw.team] || 1) - 1);

      squad[bestPair.idxA] = bestPair.repA;
      squad[bestPair.idxB] = bestPair.repB;
      selectedIds.add(bestPair.repA.raw.id);
      selectedIds.add(bestPair.repB.raw.id);
      clubCounts[bestPair.repA.raw.team] = (clubCounts[bestPair.repA.raw.team] || 0) + 1;
      clubCounts[bestPair.repB.raw.team] = (clubCounts[bestPair.repB.raw.team] || 0) + 1;
      totalCost +=
        bestPair.repA.raw.now_cost +
        bestPair.repB.raw.now_cost -
        oldA.raw.now_cost -
        oldB.raw.now_cost;
    }
  }

  const enrichedSquad = squad.map((s) => s.enriched);
  const optimized = optimizeTeam(enrichedSquad);

  const startingDefs = optimized.starting.filter((p) => p.position === 'DEF').length;
  const startingMids = optimized.starting.filter((p) => p.position === 'MID').length;
  const startingFwds = optimized.starting.filter((p) => p.position === 'FWD').length;
  const formation = `${startingDefs}-${startingMids}-${startingFwds}`;

  const startingCost = optimized.starting.reduce(
    (sum, p) => sum + (p.now_cost || 0),
    0
  );
  const benchCost = optimized.bench.reduce(
    (sum, p) => sum + (p.now_cost || 0),
    0
  );

  const startingXP = optimized.starting.reduce(
    (sum, p) => sum + (p.predicted_points || 0),
    0
  );
  const captainBonus = optimized.captain?.predicted_points || 0;
  const totalSquadXP = enrichedSquad.reduce(
    (sum, p) => sum + (p.predicted_points || 0),
    0
  );
  const squad5GWXP = squad.reduce(
    (sum, s) => sum + s.multiXP.totalWeightedXP,
    0
  );

  return {
    mode,
    targetGameweek,
    formation,
    squad: enrichedSquad,
    starting: optimized.starting,
    bench: optimized.bench,
    captain: optimized.captain ?? null,
    viceCaptain: optimized.viceCaptain ?? null,
    totalCost,
    remainingBudget: DRAFT_BUDGET - totalCost,
    startingCost,
    benchCost,
    startingXIProjectedXP: round1(startingXP + captainBonus),
    totalSquadProjectedXP: round1(totalSquadXP),
    squad5GWXP: round1(squad5GWXP),
    isValid: validateSquadRules(squad),
  };
}

export function detectUpcomingDGWsAndBGWs(
  teams: FPLTeamRaw[],
  fixtures: FPLFixtureRaw[],
  startGameweek: number,
  endGameweek: number = 38
): DgwsAndBgwsSummary {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeFixtures = Array.isArray(fixtures) ? fixtures : [];

  const countsByEvent = new Map<number, Map<number, number>>();

  for (const f of safeFixtures) {
    if (
      f.event === null ||
      f.event === undefined ||
      f.event < startGameweek ||
      f.event > endGameweek
    ) {
      continue;
    }
    let eventMap = countsByEvent.get(f.event);
    if (!eventMap) {
      eventMap = new Map<number, number>();
      countsByEvent.set(f.event, eventMap);
    }
    eventMap.set(f.team_h, (eventMap.get(f.team_h) || 0) + 1);
    eventMap.set(f.team_a, (eventMap.get(f.team_a) || 0) + 1);
  }

  const dgws: DgwEventInfo[] = [];
  const bgws: BgwEventInfo[] = [];

  const sortedEvents = Array.from(countsByEvent.keys()).sort((a, b) => a - b);

  for (const event of sortedEvents) {
    const eventMap = countsByEvent.get(event)!;
    const dgwTeams: { id: number; short_name: string; fixtureCount: number }[] = [];
    const bgwTeams: { id: number; short_name: string }[] = [];

    for (const team of safeTeams) {
      const count = eventMap.get(team.id) || 0;
      if (count > 1) {
        dgwTeams.push({
          id: team.id,
          short_name: team.short_name,
          fixtureCount: count,
        });
      } else if (count === 0) {
        bgwTeams.push({
          id: team.id,
          short_name: team.short_name,
        });
      }
    }

    if (dgwTeams.length > 0) {
      dgws.push({ event, teams: dgwTeams });
    }
    if (bgwTeams.length > 0) {
      bgws.push({ event, teams: bgwTeams });
    }
  }

  return { dgws, bgws };
}

export function analyzeChipsStrategy(params: {
  players: FPLPlayerRaw[];
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  currentGameweek: number;
  nextGameweek: number;
  bootstrapChips?: any[];
  managerHistory?: { chips?: { name: string; event: number }[] } | null;
  userTeamPicks?: SquadPickRaw[];
}): ChipsStrategyResult {
  const {
    players,
    teams,
    fixtures,
    currentGameweek,
    nextGameweek,
    managerHistory,
    userTeamPicks,
  } = params;

  const targetGw = Math.max(1, nextGameweek || currentGameweek || 1);
  const dgwsAndBgws = detectUpcomingDGWsAndBGWs(teams, fixtures, targetGw, 38);

  const usedChipMap = new Map<ChipName, number>();
  const playedChips = managerHistory?.chips ?? [];
  for (const c of playedChips) {
    const normalized = String(c.name || '').toLowerCase() as ChipName;
    if (
      normalized === 'wildcard' ||
      normalized === 'freehit' ||
      normalized === 'bboost' ||
      normalized === '3xc'
    ) {
      const prev = usedChipMap.get(normalized);
      if (prev === undefined || c.event > prev) {
        usedChipMap.set(normalized, c.event);
      }
    }
  }

  const context = buildXPContext(teams, fixtures, targetGw);

  let userBenchXP: number | null = null;
  if (userTeamPicks?.length && players.length) {
    const benchPicks = userTeamPicks.filter(
      (p) => p.multiplier === 0 || p.position >= 12
    );
    const totalBench = benchPicks.reduce((sum, pick) => {
      const player = players.find((pl) => pl.id === pick.element);
      if (!player) return sum;
      return sum + calculatePlayerXP(player, targetGw, context).xp;
    }, 0);
    userBenchXP = round1(totalBench);
  }

  const firstDGW = dgwsAndBgws.dgws[0] ?? null;
  const biggestBGW =
    [...dgwsAndBgws.bgws].sort((a, b) => b.teams.length - a.teams.length)[0] ??
    null;

  const tcEvalGw = firstDGW ? firstDGW.event : targetGw;
  let topCaptainName = '—';
  let topCaptainXP = 0;

  for (const player of players) {
    const xpRes = calculatePlayerXP(player, tcEvalGw, context);
    if (xpRes.xp > topCaptainXP) {
      topCaptainXP = xpRes.xp;
      topCaptainName = player.web_name;
    }
  }
  topCaptainXP = round1(topCaptainXP);

  const wcPlayed = usedChipMap.get('wildcard') ?? null;
  const fhPlayed = usedChipMap.get('freehit') ?? null;
  const bbPlayed = usedChipMap.get('bboost') ?? null;
  const tcPlayed = usedChipMap.get('3xc') ?? null;

  const wcTargetGw = firstDGW
    ? Math.max(targetGw, firstDGW.event - 1)
    : targetGw;

  const chips: ChipRecommendation[] = [
    {
      chip: 'wildcard',
      status: wcPlayed !== null ? 'played' : 'available',
      playedEvent: wcPlayed,
      recommendedGw: wcPlayed !== null ? null : wcTargetGw,
      confidence: wcPlayed !== null ? 'low' : firstDGW ? 'high' : 'medium',
      metricLabelKey: 'target_window',
      metricValue: wcPlayed !== null ? `GW ${wcPlayed}` : `GW ${wcTargetGw}`,
      reasonKey:
        wcPlayed !== null
          ? 'chip_wc_reason_played'
          : firstDGW
            ? 'chip_wc_reason_dgw'
            : 'chip_wc_reason_normal',
      reasonParams: {
        gw: wcPlayed ?? (firstDGW ? firstDGW.event : wcTargetGw),
      },
    },
    {
      chip: 'freehit',
      status: fhPlayed !== null ? 'played' : 'available',
      playedEvent: fhPlayed,
      recommendedGw:
        fhPlayed !== null
          ? null
          : biggestBGW
            ? biggestBGW.event
            : firstDGW
              ? firstDGW.event
              : targetGw,
      confidence:
        fhPlayed !== null
          ? 'low'
          : biggestBGW || firstDGW
            ? 'high'
            : 'medium',
      metricLabelKey: 'target_window',
      metricValue:
        fhPlayed !== null
          ? `GW ${fhPlayed}`
          : `GW ${biggestBGW?.event ?? firstDGW?.event ?? targetGw}`,
      reasonKey:
        fhPlayed !== null
          ? 'chip_fh_reason_played'
          : biggestBGW
            ? 'chip_fh_reason_bgw'
            : 'chip_fh_reason_dgw',
      reasonParams: {
        gw: fhPlayed ?? biggestBGW?.event ?? firstDGW?.event ?? targetGw,
        count: biggestBGW?.teams.length ?? firstDGW?.teams.length ?? 0,
      },
    },
    {
      chip: 'bboost',
      status: bbPlayed !== null ? 'played' : 'available',
      playedEvent: bbPlayed,
      recommendedGw:
        bbPlayed !== null ? null : firstDGW ? firstDGW.event : targetGw,
      confidence:
        bbPlayed !== null
          ? 'low'
          : firstDGW && (userBenchXP ?? 0) >= 14
            ? 'high'
            : 'medium',
      metricLabelKey:
        bbPlayed !== null || userBenchXP === null
          ? 'target_window'
          : 'projected_xp',
      metricValue:
        bbPlayed !== null
          ? `GW ${bbPlayed}`
          : userBenchXP !== null
            ? `${userBenchXP.toFixed(1)} xP`
            : `GW ${firstDGW?.event ?? targetGw}`,
      reasonKey:
        bbPlayed !== null
          ? 'chip_bb_reason_played'
          : firstDGW && (userBenchXP ?? 16) >= 14
            ? 'chip_bb_reason_ready'
            : 'chip_bb_reason_build',
      reasonParams: {
        gw: bbPlayed ?? firstDGW?.event ?? targetGw,
        xp: (userBenchXP ?? 0).toFixed(1),
      },
    },
    {
      chip: '3xc',
      status: tcPlayed !== null ? 'played' : 'available',
      playedEvent: tcPlayed,
      recommendedGw:
        tcPlayed !== null ? null : firstDGW ? firstDGW.event : targetGw,
      confidence: tcPlayed !== null ? 'low' : firstDGW ? 'high' : 'medium',
      metricLabelKey: 'projected_xp',
      metricValue:
        tcPlayed !== null ? `GW ${tcPlayed}` : `${topCaptainXP.toFixed(1)} xP`,
      reasonKey:
        tcPlayed !== null
          ? 'chip_tc_reason_played'
          : firstDGW
            ? 'chip_tc_reason_dgw'
            : 'chip_tc_reason_wait',
      reasonParams: {
        gw: tcPlayed ?? tcEvalGw,
        name: topCaptainName,
        xp: topCaptainXP.toFixed(1),
      },
    },
  ];

  return {
    dgwsAndBgws,
    chips,
    userBenchXP,
  };
}

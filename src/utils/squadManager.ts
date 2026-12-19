import { optimizeTeam, type EnrichedPlayer } from './fplCalculations';
import {
  canSatisfyClubLimit,
  enrichPicksWithInferredPurchasePrice,
  resolveSellingPrice,
  type SquadPickRaw,
} from './transferEngine';
import {
  buildXPContext,
  calculateCaptaincyScore,
  calculateMultiHorizonXP,
  calculatePlayerXP,
  formatNextOpponent,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from './xpEngine';

export interface SquadPlayerNode extends FPLPlayerRaw {
  team_short_name: string;
  position: string;
  total_points: number;
  is_captain: boolean;
  is_vice_captain: boolean;
  isBenched: boolean;
  isBenchGoalkeeper: boolean;
  selling_price: number;
  purchase_price?: number;
  next_opponent_label: string;
  next_opponent_fdr: number;
  xp_5gw?: number;
}

export interface SquadSnapshot {
  starting: SquadPlayerNode[];
  bench: SquadPlayerNode[];
  bank: number;
  transfersMade: number;
  extraTransferCost: number;
}

export interface ManagedSquadState {
  starting: SquadPlayerNode[];
  bench: SquadPlayerNode[];
  bank: number;
  freeTransfers: number;
  transfersMade: number;
  extraTransferCost: number;
  history: SquadSnapshot[];
}

export interface ReplacementCandidate extends FPLPlayerRaw {
  team_short_name: string;
  position: string;
  next_opponent_label: string;
  next_opponent_fdr: number;
  xp_5gw: number;
}

const POSITION_NAMES = ['GK', 'DEF', 'MID', 'FWD'] as const;

export function getFormationCounts(starting: { element_type: number }[]) {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const p of starting) {
    counts[p.element_type] = (counts[p.element_type] || 0) + 1;
  }
  return counts;
}

export function getFormationString(starting: { element_type: number }[]): string {
  const counts = getFormationCounts(starting);
  return `${counts[2]}-${counts[3]}-${counts[4]}`;
}

export function isValidFPLFormation(starting: { element_type: number }[]): boolean {
  if (starting.length !== 11) return false;
  const counts = getFormationCounts(starting);
  return (
    counts[1] === 1 &&
    counts[2] >= 3 &&
    counts[2] <= 5 &&
    counts[3] >= 2 &&
    counts[3] <= 5 &&
    counts[4] >= 1 &&
    counts[4] <= 3
  );
}

export function canSwapPlayers(
  starting: SquadPlayerNode[],
  bench: SquadPlayerNode[],
  starterId: number,
  benchId: number
): { valid: boolean; reason?: string } {
  const starterIdx = starting.findIndex((p) => p.id === starterId);
  const benchIdx = bench.findIndex((p) => p.id === benchId);

  if (starterIdx === -1 || benchIdx === -1) {
    return { valid: false, reason: 'invalid_selection' };
  }

  const starter = starting[starterIdx];
  const benchPlayer = bench[benchIdx];

  if (
    (starter.element_type === 1 && benchPlayer.element_type !== 1) ||
    (starter.element_type !== 1 && benchPlayer.element_type === 1)
  ) {
    return { valid: false, reason: 'gk_only_gk' };
  }

  const nextStarting = [...starting];
  nextStarting[starterIdx] = benchPlayer;

  if (!isValidFPLFormation(nextStarting)) {
    return { valid: false, reason: 'invalid_formation' };
  }

  return { valid: true };
}

export function swapStarterAndBench(
  starting: SquadPlayerNode[],
  bench: SquadPlayerNode[],
  starterId: number,
  benchId: number
): { starting: SquadPlayerNode[]; bench: SquadPlayerNode[] } {
  const check = canSwapPlayers(starting, bench, starterId, benchId);
  if (!check.valid) {
    return { starting, bench };
  }

  const starterIdx = starting.findIndex((p) => p.id === starterId);
  const benchIdx = bench.findIndex((p) => p.id === benchId);
  const outStarter = starting[starterIdx];
  const inBench = bench[benchIdx];

  const nextStarting = starting.map((p, idx) =>
    idx === starterIdx
      ? {
          ...inBench,
          isBenched: false,
          isBenchGoalkeeper: false,
          is_captain: outStarter.is_captain,
          is_vice_captain: outStarter.is_vice_captain,
        }
      : p
  );

  const nextBench = bench.map((p, idx) =>
    idx === benchIdx
      ? {
          ...outStarter,
          isBenched: true,
          isBenchGoalkeeper: outStarter.element_type === 1,
          is_captain: false,
          is_vice_captain: false,
        }
      : p
  );

  // Pin bench goalkeeper in slot 0
  const benchGkIdx = nextBench.findIndex((p) => p.element_type === 1);
  if (benchGkIdx > 0) {
    const [gk] = nextBench.splice(benchGkIdx, 1);
    nextBench.unshift(gk);
  }

  return { starting: nextStarting, bench: nextBench };
}

export function setSquadCaptain(
  starting: SquadPlayerNode[],
  playerId: number
): SquadPlayerNode[] {
  const existsInStarting = starting.some((p) => p.id === playerId);
  if (!existsInStarting) return starting;

  const previousCaptain = starting.find((p) => p.is_captain);
  const targetWasVice = starting.find((p) => p.id === playerId)?.is_vice_captain;

  return starting.map((p) => {
    if (p.id === playerId) {
      return { ...p, is_captain: true, is_vice_captain: false };
    }
    if (targetWasVice && previousCaptain && p.id === previousCaptain.id) {
      return { ...p, is_captain: false, is_vice_captain: true };
    }
    return { ...p, is_captain: false };
  });
}

export function setSquadViceCaptain(
  starting: SquadPlayerNode[],
  playerId: number
): SquadPlayerNode[] {
  const existsInStarting = starting.some((p) => p.id === playerId);
  if (!existsInStarting) return starting;

  const previousVice = starting.find((p) => p.is_vice_captain);
  const targetWasCaptain = starting.find((p) => p.id === playerId)?.is_captain;

  return starting.map((p) => {
    if (p.id === playerId) {
      return { ...p, is_vice_captain: true, is_captain: false };
    }
    if (targetWasCaptain && previousVice && p.id === previousVice.id) {
      return { ...p, is_vice_captain: false, is_captain: true };
    }
    return { ...p, is_vice_captain: false };
  });
}

export function getEligibleReplacements(params: {
  allPlayers: FPLPlayerRaw[];
  squadPlayers: SquadPlayerNode[];
  outPlayer: SquadPlayerNode;
  bank: number;
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  targetGw: number;
}): ReplacementCandidate[] {
  const {
    allPlayers,
    squadPlayers,
    outPlayer,
    bank,
    teams,
    fixtures,
    targetGw,
  } = params;

  const availableBudget = Math.max(0, bank) + outPlayer.selling_price;
  const context = buildXPContext(teams, fixtures, targetGw);

  return allPlayers
    .filter((candidate) => {
      if (candidate.element_type !== outPlayer.element_type) return false;
      if (candidate.now_cost > availableBudget) return false;
      return canSatisfyClubLimit(squadPlayers, [outPlayer.id], [candidate]);
    })
    .map((candidate) => {
      const nextOpp = formatNextOpponent(candidate.team, targetGw, context);
      const multiXP = calculateMultiHorizonXP(candidate, targetGw, context, 5);
      return {
        ...candidate,
        team_short_name: context.teamsById.get(candidate.team)?.short_name ?? '',
        position: POSITION_NAMES[candidate.element_type - 1] ?? 'MID',
        total_points: candidate.total_points ?? 0,
        next_opponent_label: nextOpp.label,
        next_opponent_fdr: nextOpp.fdr,
        xp_5gw: multiXP.totalWeightedXP,
      };
    })
    .sort((a, b) => b.xp_5gw - a.xp_5gw || (b.total_points ?? 0) - (a.total_points ?? 0));
}

export function buildInitialManagedSquad(params: {
  picks: SquadPickRaw[];
  players: FPLPlayerRaw[];
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  targetGw: number;
  bank: number;
  freeTransfers?: number;
  managerTransfers?: any[];
}): ManagedSquadState {
  const {
    picks,
    players,
    teams,
    fixtures,
    targetGw,
    bank,
    freeTransfers = 1,
    managerTransfers,
  } = params;

  const context = buildXPContext(teams, fixtures, targetGw);
  const starting: SquadPlayerNode[] = [];
  const bench: SquadPlayerNode[] = [];

  const enrichedPicks = enrichPicksWithInferredPurchasePrice(
    picks,
    managerTransfers
  );
  const sortedPicks = [...enrichedPicks].sort((a, b) => a.position - b.position);

  for (const pick of sortedPicks) {
    const raw = players.find((p) => p.id === pick.element);
    if (!raw) continue;

    const isBenched = pick.multiplier === 0 || pick.position > 11;
    const nextOpp = formatNextOpponent(raw.team, targetGw, context);
    const multiXP = calculateMultiHorizonXP(raw, targetGw, context, 5);
    const sellingPrice = resolveSellingPrice(pick, raw);

    const node: SquadPlayerNode = {
      ...raw,
      team_short_name: context.teamsById.get(raw.team)?.short_name ?? '',
      position: POSITION_NAMES[raw.element_type - 1] ?? 'MID',
      total_points: raw.total_points ?? 0,
      is_captain: Boolean(pick.is_captain),
      is_vice_captain: Boolean(pick.is_vice_captain),
      isBenched,
      isBenchGoalkeeper: isBenched && raw.element_type === 1,
      selling_price: sellingPrice,
      purchase_price: pick.purchase_price,
      next_opponent_label: nextOpp.label,
      next_opponent_fdr: nextOpp.fdr,
      xp_5gw: multiXP.totalWeightedXP,
    };

    if (isBenched) {
      bench.push(node);
    } else {
      starting.push(node);
    }
  }

  return {
    starting,
    bench,
    bank: Number(bank || 0),
    freeTransfers,
    transfersMade: 0,
    extraTransferCost: 0,
    history: [],
  };
}

export function snapshotManagedState(state: ManagedSquadState): SquadSnapshot {
  return {
    starting: state.starting.map((p) => ({ ...p })),
    bench: state.bench.map((p) => ({ ...p })),
    bank: state.bank,
    transfersMade: state.transfersMade,
    extraTransferCost: state.extraTransferCost,
  };
}

export function applyTransferToSquad(
  state: ManagedSquadState,
  outPlayerId: number,
  inCandidate: ReplacementCandidate
): ManagedSquadState {
  const allSquad = [...state.starting, ...state.bench];
  const outPlayer = allSquad.find((p) => p.id === outPlayerId);
  if (!outPlayer) return state;

  const availableBudget = state.bank + outPlayer.selling_price;
  if (inCandidate.now_cost > availableBudget) return state;
  if (inCandidate.element_type !== outPlayer.element_type) return state;
  if (!canSatisfyClubLimit(allSquad, [outPlayerId], [inCandidate])) return state;

  const snapshot = snapshotManagedState(state);
  const nextBank = availableBudget - inCandidate.now_cost;
  const nextTransfersMade = state.transfersMade + 1;
  const nextExtraCost =
    Math.max(0, nextTransfersMade - state.freeTransfers) * 4;

  const replacementNode: SquadPlayerNode = {
    ...inCandidate,
    total_points: inCandidate.total_points ?? 0,
    is_captain: outPlayer.is_captain,
    is_vice_captain: outPlayer.is_vice_captain,
    isBenched: outPlayer.isBenched,
    isBenchGoalkeeper: outPlayer.isBenchGoalkeeper,
    selling_price: inCandidate.now_cost,
    purchase_price: inCandidate.now_cost,
  };

  return {
    ...state,
    starting: state.starting.map((p) =>
      p.id === outPlayerId ? replacementNode : p
    ),
    bench: state.bench.map((p) =>
      p.id === outPlayerId ? replacementNode : p
    ),
    bank: nextBank,
    transfersMade: nextTransfersMade,
    extraTransferCost: nextExtraCost,
    history: [...state.history, snapshot],
  };
}

export function setSquadFreeTransfers(
  state: ManagedSquadState,
  nextFreeTransfers: number
): ManagedSquadState {
  const clamped = Math.max(1, Math.min(5, Math.round(nextFreeTransfers)));
  const extraTransferCost = Math.max(0, state.transfersMade - clamped) * 4;
  return {
    ...state,
    freeTransfers: clamped,
    extraTransferCost,
  };
}

export function undoManagedSquad(state: ManagedSquadState): ManagedSquadState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  return {
    ...state,
    starting: prev.starting,
    bench: prev.bench,
    bank: prev.bank,
    transfersMade: prev.transfersMade,
    extraTransferCost: prev.extraTransferCost,
    history: state.history.slice(0, -1),
  };
}

export interface OptimizeManagedSquadResult {
  nextState: ManagedSquadState;
  formation: string;
  beforeXP: number;
  afterXP: number;
  xpGain: number;
  captainName: string;
  viceCaptainName: string;
}

/**
 * Evaluates all 15 current squad players (including staged transfers/swaps) and selects
 * the highest-xP legal Starting XI, optimal bench order, and Captain/Vice-Captain.
 */
export function optimizeManagedSquad(params: {
  state: ManagedSquadState;
  teams: FPLTeamRaw[];
  fixtures: FPLFixtureRaw[];
  targetGw: number;
}): OptimizeManagedSquadResult {
  const { state, teams, fixtures, targetGw } = params;
  const allNodes = [...state.starting, ...state.bench];
  const context = buildXPContext(teams, fixtures, targetGw);

  const nodeById = new Map<number, SquadPlayerNode>();
  const xpById = new Map<number, number>();
  const enrichedList: EnrichedPlayer[] = allNodes.map((node) => {
    nodeById.set(node.id, node);
    const xpResult = calculatePlayerXP(node, targetGw, context);
    const predictedPoints = Math.round(xpResult.xp * 10) / 10;
    const captainScore = calculateCaptaincyScore(xpResult);
    xpById.set(node.id, predictedPoints);

    return {
      ...node,
      position: POSITION_NAMES[node.element_type - 1] ?? node.position,
      predicted_points: predictedPoints,
      captain_score: captainScore,
      p_play: xpResult.pPlay,
      p_60: xpResult.p60,
      expected_minutes: xpResult.expectedMinutes,
      fixture_difficulty: xpResult.effectiveDifficulty || 3,
      xg_per_90: xpResult.xGPer90,
      xa_per_90: xpResult.xAPer90,
      xgi_per_90: xpResult.xGIPer90,
    } as unknown as EnrichedPlayer;
  });

  const beforeBaseXP = state.starting.reduce(
    (sum, p) => sum + (xpById.get(p.id) ?? 0),
    0
  );
  const currentCaptain = state.starting.find((p) => p.is_captain);
  const beforeXP =
    Math.round(
      (beforeBaseXP + (currentCaptain ? xpById.get(currentCaptain.id) ?? 0 : 0)) *
        10
    ) / 10;

  const optimized = optimizeTeam(enrichedList);
  const snapshot = snapshotManagedState(state);

  const starting: SquadPlayerNode[] = optimized.starting.map((p) => {
    const orig = nodeById.get(p.id)!;
    return {
      ...orig,
      isBenched: false,
      isBenchGoalkeeper: false,
      is_captain: Boolean(p.is_captain),
      is_vice_captain: Boolean(p.is_vice_captain),
    };
  });

  const bench: SquadPlayerNode[] = optimized.bench.map((p) => {
    const orig = nodeById.get(p.id)!;
    return {
      ...orig,
      isBenched: true,
      isBenchGoalkeeper: orig.element_type === 1,
      is_captain: false,
      is_vice_captain: false,
    };
  });

  const afterBaseXP = starting.reduce(
    (sum, p) => sum + (xpById.get(p.id) ?? 0),
    0
  );
  const nextCaptain = starting.find((p) => p.is_captain);
  const nextVice = starting.find((p) => p.is_vice_captain);
  const afterXP =
    Math.round(
      (afterBaseXP + (nextCaptain ? xpById.get(nextCaptain.id) ?? 0 : 0)) * 10
    ) / 10;

  return {
    nextState: {
      ...state,
      starting,
      bench,
      history: [...state.history, snapshot],
    },
    formation: optimized.formation,
    beforeXP,
    afterXP,
    xpGain: Math.round((afterXP - beforeXP) * 10) / 10,
    captainName: nextCaptain?.web_name ?? optimized.captain?.web_name ?? '',
    viceCaptainName: nextVice?.web_name ?? optimized.viceCaptain?.web_name ?? '',
  };
}

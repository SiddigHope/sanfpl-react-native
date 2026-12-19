import {
  canSwapPlayers,
  getFormationString,
  setSquadCaptain,
  setSquadViceCaptain,
  swapStarterAndBench,
  type ManagedSquadState,
  type ReplacementCandidate,
  type SquadPlayerNode,
} from './squadManager';
import { canSatisfyClubLimit } from './transferEngine';
import {
  buildXPContext,
  calculatePlayerXP,
  formatNextOpponent,
  type FPLFixtureRaw,
  type FPLTeamRaw,
} from './xpEngine';

export type PlannerChip = 'wildcard' | 'freehit' | 'bboost' | '3xc';

export interface PlannedTransfer {
  outId: number;
  inCandidate: ReplacementCandidate;
}

export interface PlannedSwap {
  starterId: number;
  benchId: number;
}

export interface OptimizedOrderSnapshot {
  startingIds: number[];
  benchIds: number[];
  captainId: number;
  viceCaptainId: number;
}

export interface GwPlanOverride {
  transfers: PlannedTransfer[];
  swaps: PlannedSwap[];
  captainId?: number;
  viceCaptainId?: number;
  activeChip: PlannerChip | null;
  optimizedOrder?: OptimizedOrderSnapshot;
}

export interface UsedChipHistoryItem {
  name: string;
  event: number;
}

export interface MultiGwPlanState {
  startGw: number;
  horizon: number;
  baseSquad: ManagedSquadState;
  usedChipsHistory: UsedChipHistoryItem[];
  overridesByGw: Record<number, GwPlanOverride>;
  historyStack: Record<number, GwPlanOverride>[];
}

export interface ComputedGwState {
  gw: number;
  starting: SquadPlayerNode[];
  bench: SquadPlayerNode[];
  bank: number;
  freeTransfersAvailable: number;
  transfersMade: number;
  hitCost: number;
  activeChip: PlannerChip | null;
  projectedXP: number;
  netXP: number;
  formation: string;
  hasOverrides: boolean;
}

export interface ComputedMultiGwPlan {
  gameweeks: number[];
  weeks: ComputedGwState[];
  cumulativeProjectedXP: number;
  totalHits: number;
  cumulativeNetXP: number;
}

export interface ChipAvailabilityResult {
  available: boolean;
  reason?: 'used_in_history' | 'planned_other_gw';
  usedGw?: number;
}

function emptyOverride(): GwPlanOverride {
  return {
    transfers: [],
    swaps: [],
    activeChip: null,
  };
}

function cloneOverride(ov: GwPlanOverride | undefined): GwPlanOverride {
  if (!ov) return emptyOverride();
  return {
    transfers: ov.transfers.map((tr) => ({
      outId: tr.outId,
      inCandidate: { ...tr.inCandidate },
    })),
    swaps: ov.swaps.map((sw) => ({ ...sw })),
    captainId: ov.captainId,
    viceCaptainId: ov.viceCaptainId,
    activeChip: ov.activeChip,
    optimizedOrder: ov.optimizedOrder
      ? {
          startingIds: [...ov.optimizedOrder.startingIds],
          benchIds: [...ov.optimizedOrder.benchIds],
          captainId: ov.optimizedOrder.captainId,
          viceCaptainId: ov.optimizedOrder.viceCaptainId,
        }
      : undefined,
  };
}

function cloneOverridesMap(
  map: Record<number, GwPlanOverride>
): Record<number, GwPlanOverride> {
  const copy: Record<number, GwPlanOverride> = {};
  for (const [k, v] of Object.entries(map)) {
    copy[Number(k)] = cloneOverride(v);
  }
  return copy;
}

function isOverrideEmpty(ov: GwPlanOverride | undefined): boolean {
  if (!ov) return true;
  return (
    ov.transfers.length === 0 &&
    ov.swaps.length === 0 &&
    ov.captainId === undefined &&
    ov.viceCaptainId === undefined &&
    ov.activeChip === null &&
    ov.optimizedOrder === undefined
  );
}

/**
 * 2026/27 FPL rules grant a fresh chip set in each half of the season (GW 1–19 and GW 20–38).
 */
export function getChipSeasonHalf(gw: number): 1 | 2 {
  return gw <= 19 ? 1 : 2;
}

export function createInitialMultiGwPlan(params: {
  startGw: number;
  horizon?: number;
  baseSquad: ManagedSquadState;
  usedChipsHistory?: UsedChipHistoryItem[];
}): MultiGwPlanState {
  const safeStartGw = Math.max(1, Math.min(38, Math.round(params.startGw || 1)));
  const safeHorizon = Math.max(1, Math.min(6, params.horizon ?? 6));

  return {
    startGw: safeStartGw,
    horizon: safeHorizon,
    baseSquad: params.baseSquad,
    usedChipsHistory: Array.isArray(params.usedChipsHistory)
      ? params.usedChipsHistory
      : [],
    overridesByGw: {},
    historyStack: [],
  };
}

export function getChipAvailability(
  chip: PlannerChip,
  gw: number,
  planState: MultiGwPlanState
): ChipAvailabilityResult {
  const targetHalf = getChipSeasonHalf(gw);

  // 1. Check historical chip usage from /entry/{id}/history/ inside the same season half
  const historicalMatch = planState.usedChipsHistory.find(
    (c) =>
      String(c.name || '').toLowerCase() === chip &&
      getChipSeasonHalf(Number(c.event)) === targetHalf
  );
  if (historicalMatch) {
    return {
      available: false,
      reason: 'used_in_history',
      usedGw: Number(historicalMatch.event),
    };
  }

  // 2. Check if already planned in another GW of the same season half
  for (const [plannedGwStr, ov] of Object.entries(planState.overridesByGw)) {
    const plannedGw = Number(plannedGwStr);
    if (
      plannedGw !== gw &&
      ov?.activeChip === chip &&
      getChipSeasonHalf(plannedGw) === targetHalf
    ) {
      return {
        available: false,
        reason: 'planned_other_gw',
        usedGw: plannedGw,
      };
    }
  }

  return { available: true };
}

function updateGwOverride(
  state: MultiGwPlanState,
  gw: number,
  updater: (current: GwPlanOverride) => GwPlanOverride
): MultiGwPlanState {
  const prevSnapshot = cloneOverridesMap(state.overridesByGw);
  const nextOverrides = cloneOverridesMap(state.overridesByGw);
  const updated = updater(cloneOverride(nextOverrides[gw]));
  if (isOverrideEmpty(updated)) {
    delete nextOverrides[gw];
  } else {
    nextOverrides[gw] = updated;
  }

  return {
    ...state,
    overridesByGw: nextOverrides,
    historyStack: [...state.historyStack, prevSnapshot],
  };
}

export function planTransferInGw(
  state: MultiGwPlanState,
  gw: number,
  outId: number,
  inCandidate: ReplacementCandidate
): MultiGwPlanState {
  return updateGwOverride(state, gw, (ov) => {
    ov.transfers.push({ outId, inCandidate });
    return ov;
  });
}

export function planSwapInGw(
  state: MultiGwPlanState,
  gw: number,
  starterId: number,
  benchId: number
): MultiGwPlanState {
  return updateGwOverride(state, gw, (ov) => {
    ov.swaps.push({ starterId, benchId });
    return ov;
  });
}

export function planCaptainInGw(
  state: MultiGwPlanState,
  gw: number,
  playerId: number
): MultiGwPlanState {
  return updateGwOverride(state, gw, (ov) => {
    if (ov.viceCaptainId === playerId && ov.captainId !== undefined) {
      ov.viceCaptainId = ov.captainId;
    } else if (ov.viceCaptainId === playerId) {
      ov.viceCaptainId = undefined;
    }
    ov.captainId = playerId;
    return ov;
  });
}

export function planViceCaptainInGw(
  state: MultiGwPlanState,
  gw: number,
  playerId: number
): MultiGwPlanState {
  return updateGwOverride(state, gw, (ov) => {
    if (ov.captainId === playerId && ov.viceCaptainId !== undefined) {
      ov.captainId = ov.viceCaptainId;
    } else if (ov.captainId === playerId) {
      ov.captainId = undefined;
    }
    ov.viceCaptainId = playerId;
    return ov;
  });
}

export function planOptimizeInGw(
  state: MultiGwPlanState,
  gw: number,
  startingIds: number[],
  benchIds: number[],
  captainId: number,
  viceCaptainId: number
): MultiGwPlanState {
  return updateGwOverride(state, gw, (ov) => {
    ov.optimizedOrder = {
      startingIds: [...startingIds],
      benchIds: [...benchIds],
      captainId,
      viceCaptainId,
    };
    ov.swaps = [];
    ov.captainId = captainId;
    ov.viceCaptainId = viceCaptainId;
    return ov;
  });
}

export function toggleChipInGw(
  state: MultiGwPlanState,
  gw: number,
  chip: PlannerChip
): MultiGwPlanState {
  const currentActive = state.overridesByGw[gw]?.activeChip ?? null;
  if (currentActive === chip) {
    return updateGwOverride(state, gw, (ov) => {
      ov.activeChip = null;
      return ov;
    });
  }

  const check = getChipAvailability(chip, gw, state);
  if (!check.available) {
    return state;
  }

  return updateGwOverride(state, gw, (ov) => {
    ov.activeChip = chip;
    return ov;
  });
}

export function setPlanBaseFreeTransfers(
  state: MultiGwPlanState,
  nextFreeTransfers: number
): MultiGwPlanState {
  const clamped = Math.max(1, Math.min(5, Math.round(nextFreeTransfers)));
  if (clamped === state.baseSquad.freeTransfers) return state;

  return {
    ...state,
    baseSquad: {
      ...state.baseSquad,
      freeTransfers: clamped,
      extraTransferCost: Math.max(0, state.baseSquad.transfersMade - clamped) * 4,
    },
  };
}

export function resetGwPlan(
  state: MultiGwPlanState,
  gw: number
): MultiGwPlanState {
  if (!state.overridesByGw[gw]) return state;
  const prevSnapshot = cloneOverridesMap(state.overridesByGw);
  const nextOverrides = cloneOverridesMap(state.overridesByGw);
  delete nextOverrides[gw];

  return {
    ...state,
    overridesByGw: nextOverrides,
    historyStack: [...state.historyStack, prevSnapshot],
  };
}

export function resetFullPlan(state: MultiGwPlanState): MultiGwPlanState {
  if (Object.keys(state.overridesByGw).length === 0) return state;
  const prevSnapshot = cloneOverridesMap(state.overridesByGw);
  return {
    ...state,
    overridesByGw: {},
    historyStack: [...state.historyStack, prevSnapshot],
  };
}

export function undoMultiGwPlan(state: MultiGwPlanState): MultiGwPlanState {
  if (state.historyStack.length === 0) return state;
  const prevOverrides = state.historyStack[state.historyStack.length - 1];
  return {
    ...state,
    overridesByGw: prevOverrides,
    historyStack: state.historyStack.slice(0, -1),
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function computeMultiGwPlan(
  state: MultiGwPlanState,
  teams: FPLTeamRaw[],
  fixtures: FPLFixtureRaw[]
): ComputedMultiGwPlan {
  const gameweeks: number[] = [];
  const endGw = Math.min(38, state.startGw + state.horizon - 1);
  for (let gw = state.startGw; gw <= endGw; gw++) {
    gameweeks.push(gw);
  }

  const xpContext = buildXPContext(teams, fixtures, state.startGw);

  let carryStarting = state.baseSquad.starting.map((p) => ({ ...p }));
  let carryBench = state.baseSquad.bench.map((p) => ({ ...p }));
  let carryBank = state.baseSquad.bank;
  let carryFT = Math.max(1, Math.min(5, state.baseSquad.freeTransfers || 1));

  const weeks: ComputedGwState[] = [];
  let cumulativeProjectedXP = 0;
  let totalHits = 0;
  let cumulativeNetXP = 0;

  for (const gw of gameweeks) {
    // Snapshot pre-GW squad so Free Hit cleanly reverts in GW+1
    const preGwStarting = carryStarting.map((p) => ({ ...p }));
    const preGwBench = carryBench.map((p) => ({ ...p }));
    const preGwBank = carryBank;

    let curStarting = carryStarting.map((p) => ({ ...p }));
    let curBench = carryBench.map((p) => ({ ...p }));
    let curBank = carryBank;
    const ftAvailable = carryFT;

    const override = state.overridesByGw[gw];
    const activeChip: PlannerChip | null = override?.activeChip ?? null;
    let transfersMade = 0;

    // 1. Apply transfers sequentially for this GW
    if (override?.transfers.length) {
      for (const tr of override.transfers) {
        const allSquad = [...curStarting, ...curBench];
        const outNode = allSquad.find((p) => p.id === tr.outId);
        if (!outNode) continue;

        const availableBudget = curBank + outNode.selling_price;
        if (tr.inCandidate.now_cost > availableBudget) continue;
        if (tr.inCandidate.element_type !== outNode.element_type) continue;
        if (!canSatisfyClubLimit(allSquad, [tr.outId], [tr.inCandidate])) {
          continue;
        }

        curBank = availableBudget - tr.inCandidate.now_cost;
        transfersMade += 1;

        const replacementNode: SquadPlayerNode = {
          ...tr.inCandidate,
          total_points: tr.inCandidate.total_points ?? 0,
          is_captain: outNode.is_captain,
          is_vice_captain: outNode.is_vice_captain,
          isBenched: outNode.isBenched,
          isBenchGoalkeeper: outNode.isBenchGoalkeeper,
          selling_price: tr.inCandidate.now_cost,
          purchase_price: tr.inCandidate.now_cost,
        };

        curStarting = curStarting.map((p) =>
          p.id === tr.outId ? replacementNode : p
        );
        curBench = curBench.map((p) =>
          p.id === tr.outId ? replacementNode : p
        );
      }
    }

    // 2. Apply optimization ordering if present for this GW
    if (override?.optimizedOrder) {
      const opt = override.optimizedOrder;
      const nodeMap = new Map<number, SquadPlayerNode>();
      for (const p of [...curStarting, ...curBench]) {
        nodeMap.set(p.id, p);
      }

      const nextStarting: SquadPlayerNode[] = [];
      for (const id of opt.startingIds) {
        const node = nodeMap.get(id);
        if (node) {
          nextStarting.push({
            ...node,
            isBenched: false,
            isBenchGoalkeeper: false,
            is_captain: id === opt.captainId,
            is_vice_captain: id === opt.viceCaptainId,
          });
          nodeMap.delete(id);
        }
      }
      const nextBench: SquadPlayerNode[] = [];
      for (const id of opt.benchIds) {
        const node = nodeMap.get(id);
        if (node) {
          nextBench.push({
            ...node,
            isBenched: true,
            isBenchGoalkeeper: node.element_type === 1,
            is_captain: false,
            is_vice_captain: false,
          });
          nodeMap.delete(id);
        }
      }
      if (nextStarting.length === 11 && nextBench.length === 4) {
        curStarting = nextStarting;
        curBench = nextBench;
      }
    }

    // 3. Apply bench/starter swaps for this GW
    if (override?.swaps.length) {
      for (const sw of override.swaps) {
        const check = canSwapPlayers(curStarting, curBench, sw.starterId, sw.benchId);
        if (check.valid) {
          const swapped = swapStarterAndBench(
            curStarting,
            curBench,
            sw.starterId,
            sw.benchId
          );
          curStarting = swapped.starting;
          curBench = swapped.bench;
        }
      }
    }

    // 4. Apply C / VC selection for this GW
    if (override?.captainId !== undefined) {
      curStarting = setSquadCaptain(curStarting, override.captainId);
    }
    if (override?.viceCaptainId !== undefined) {
      curStarting = setSquadViceCaptain(curStarting, override.viceCaptainId);
    }

    // Ensure at least one Captain exists in Starting XI
    if (!curStarting.some((p) => p.is_captain) && curStarting.length > 0) {
      curStarting = setSquadCaptain(curStarting, curStarting[0].id);
    }

    // 5. Enrich opponent badges & calculate xP for this specific GW
    const startingEnriched = curStarting.map((p) => {
      const opp = formatNextOpponent(p.team, gw, xpContext);
      return {
        ...p,
        next_opponent_label: opp.label,
        next_opponent_fdr: opp.fdr,
      };
    });
    const benchEnriched = curBench.map((p) => {
      const opp = formatNextOpponent(p.team, gw, xpContext);
      return {
        ...p,
        next_opponent_label: opp.label,
        next_opponent_fdr: opp.fdr,
      };
    });

    const starterXPs = startingEnriched.map((p) =>
      calculatePlayerXP(p, gw, xpContext).xp
    );
    const startingSum = starterXPs.reduce((sum, x) => sum + x, 0);
    const capIdx = startingEnriched.findIndex((p) => p.is_captain);
    const capXP = capIdx >= 0 ? starterXPs[capIdx] : 0;
    const capExtraMultiplier = activeChip === '3xc' ? 2 : 1; // 3x total for TC, 2x normally
    const benchBonusXP =
      activeChip === 'bboost'
        ? benchEnriched.reduce(
            (sum, p) => sum + calculatePlayerXP(p, gw, xpContext).xp,
            0
          )
        : 0;

    const projectedXP = round1(startingSum + capXP * capExtraMultiplier + benchBonusXP);
    const hitCost =
      activeChip === 'wildcard' || activeChip === 'freehit'
        ? 0
        : Math.max(0, transfersMade - ftAvailable) * 4;
    const netXP = round1(projectedXP - hitCost);

    weeks.push({
      gw,
      starting: startingEnriched,
      bench: benchEnriched,
      bank: curBank,
      freeTransfersAvailable: ftAvailable,
      transfersMade,
      hitCost,
      activeChip,
      projectedXP,
      netXP,
      formation: getFormationString(startingEnriched),
      hasOverrides: !isOverrideEmpty(override),
    });

    cumulativeProjectedXP = round1(cumulativeProjectedXP + projectedXP);
    totalHits += hitCost;
    cumulativeNetXP = round1(cumulativeNetXP + netXP);

    // 6. Propagate squad & Free Transfers to GW + 1
    if (activeChip === 'freehit') {
      // Free Hit reverts squad & bank to pre-FH state and preserves banked FTs
      carryStarting = preGwStarting;
      carryBench = preGwBench;
      carryBank = preGwBank;
      carryFT = ftAvailable;
    } else if (activeChip === 'wildcard') {
      // Wildcard carries the rebuilt squad forward and preserves banked FTs
      carryStarting = startingEnriched;
      carryBench = benchEnriched;
      carryBank = curBank;
      carryFT = ftAvailable;
    } else {
      carryStarting = startingEnriched;
      carryBench = benchEnriched;
      carryBank = curBank;
      carryFT = Math.min(5, Math.max(0, ftAvailable - transfersMade) + 1);
    }
  }

  return {
    gameweeks,
    weeks,
    cumulativeProjectedXP,
    totalHits,
    cumulativeNetXP,
  };
}

import {
  simulateAutoSubs,
  type LiveMatchdayElement,
} from './liveMatchdayEngine';

export interface RawLeagueSummary {
  id: number;
  name: string;
  short_name?: string | null;
  league_type?: string;
  scoring?: string;
  entry_rank: number;
  entry_last_rank: number;
  entry_can_leave?: boolean;
  entry_can_admin?: boolean;
}

export interface CategorizedLeagueItem extends RawLeagueSummary {
  kind: 'classic' | 'h2h' | 'global';
  rankDelta: number;
}

export interface CategorizedLeagues {
  privateClassic: CategorizedLeagueItem[];
  h2h: CategorizedLeagueItem[];
  globalClassic: CategorizedLeagueItem[];
}

export interface StandingsRowRaw {
  id?: number;
  event_total: number;
  player_name: string;
  rank: number;
  last_rank: number;
  rank_sort?: number;
  total: number;
  entry: number;
  entry_name: string;
  matches_played?: number;
  matches_won?: number;
  matches_drawn?: number;
  matches_lost?: number;
  points_for?: number;
}

export interface LiveStandingsRow extends StandingsRowRaw {
  officialRank: number;
  officialEventTotal: number;
  officialTotal: number;
  liveGwPoints: number;
  liveTotal: number;
  displayRank: number;
  displayGwPoints: number;
  displayTotal: number;
  rankDelta: number;
  gapToLeader: number;
  isLiveRecalculated: boolean;
  hitCost: number;
  activeChip: string | null;
}

export interface LiveElementMetrics {
  points: number;
  bps: number;
  minutes: number;
}

export interface LiveManagerScoreResult {
  liveGwPoints: number;
  rawPoints: number;
  hitCost: number;
  activeChip: string | null;
}

export interface DifferentialPlayerItem {
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  position: 'GK' | 'DEF' | 'MID' | 'FWD';
  now_cost: number;
  code: number;
  points: number;
  is_captain: boolean;
  is_vice_captain: boolean;
  isBenched: boolean;
}

export interface SquadDifferentialsResult {
  myDifferentials: DifferentialPlayerItem[];
  rivalDifferentials: DifferentialPlayerItem[];
  sharedCount: number;
}

export interface TransferSwapDetail {
  elementIn: number;
  inName: string;
  inTeam: string;
  inPosition: string;
  inCost: number;
  elementOut: number;
  outName: string;
  outTeam: string;
  outPosition: string;
  outCost: number;
  time?: string;
}

export interface GwTransferLogEntry {
  event: number;
  transferCount: number;
  hitCost: number;
  chip: string | null;
  costStatus: 'free' | 'hit' | 'wildcard' | 'freehit';
  swaps: TransferSwapDetail[];
}

export interface RivalTransferHistorySummary {
  seasonTotalTransfers: number;
  seasonTotalHitCost: number;
  currentGwSummary: GwTransferLogEntry;
  previousGwLogs: GwTransferLogEntry[];
}

const POSITION_NAMES: ('GK' | 'DEF' | 'MID' | 'FWD')[] = ['GK', 'DEF', 'MID', 'FWD'];

function computeRankDelta(currentRank: number, lastRank: number): number {
  if (!currentRank || !lastRank) return 0;
  return lastRank - currentRank;
}

/**
 * Groups `entry/{id}/` leagues into Private Classic (`league_type === 'x'`),
 * Head-to-Head (`leagues.h2h`), and Global/Club (`league_type === 's'`).
 */
export function categorizeManagerLeagues(entryData: any): CategorizedLeagues {
  const classicList: RawLeagueSummary[] = Array.isArray(entryData?.leagues?.classic)
    ? entryData.leagues.classic
    : [];
  const h2hList: RawLeagueSummary[] = Array.isArray(entryData?.leagues?.h2h)
    ? entryData.leagues.h2h
    : [];

  const privateClassic: CategorizedLeagueItem[] = [];
  const globalClassic: CategorizedLeagueItem[] = [];

  for (const league of classicList) {
    const rankDelta = computeRankDelta(
      Number(league.entry_rank ?? 0),
      Number(league.entry_last_rank ?? 0)
    );
    if (league.league_type === 'x') {
      privateClassic.push({ ...league, kind: 'classic', rankDelta });
    } else {
      globalClassic.push({ ...league, kind: 'global', rankDelta });
    }
  }

  const h2h: CategorizedLeagueItem[] = h2hList.map((league) => ({
    ...league,
    kind: 'h2h',
    rankDelta: computeRankDelta(
      Number(league.entry_rank ?? 0),
      Number(league.entry_last_rank ?? 0)
    ),
  }));

  return { privateClassic, h2h, globalClassic };
}

/**
 * Defaults League Details to Live Provisional when the active GW is currently underway (`is_current && !data_checked`).
 */
export function shouldDefaultToLiveStandings(
  events: any[] | null | undefined,
  currentGameweek?: number
): boolean {
  if (!Array.isArray(events) || events.length === 0) return false;
  const current =
    events.find((e) => e?.is_current) ??
    events.find((e) => Number(e?.id) === Number(currentGameweek));
  if (!current) return false;
  return Boolean(current.is_current === true && current.data_checked === false);
}

/**
 * Indexes `/event/{gw}/live/` elements by player ID for fast lookup.
 */
export function buildLivePointsMap(
  liveData: any
): Map<number, LiveElementMetrics> {
  const map = new Map<number, LiveElementMetrics>();
  const elements = Array.isArray(liveData?.elements) ? liveData.elements : [];

  for (const el of elements) {
    const id = Number(el?.id);
    if (!Number.isFinite(id)) continue;
    map.set(id, {
      points: Number(el?.stats?.total_points ?? 0),
      bps: Number(el?.stats?.bps ?? 0),
      minutes: Number(el?.stats?.minutes ?? 0),
    });
  }

  return map;
}

/**
 * Calculates live GW points from a manager's picks + live player points,
 * accounting for provisional BPS & auto-subs (when matchdayContext is supplied),
 * C/TC multipliers, Bench Boost, and transfer hit costs.
 */
export function calculateLiveManagerScore(
  picksData: any,
  livePointsMap: Map<number, LiveElementMetrics>,
  matchdayContext?: {
    playersById: Map<number, any>;
    gwFixtures: any[];
    liveMatchdayMap: Map<number, LiveMatchdayElement>;
  }
): LiveManagerScoreResult {
  if (matchdayContext) {
    const sim = simulateAutoSubs({
      picksData,
      playersById: matchdayContext.playersById,
      gwFixtures: matchdayContext.gwFixtures,
      liveMatchdayMap: matchdayContext.liveMatchdayMap,
    });
    return {
      liveGwPoints: sim.liveNetPoints,
      rawPoints: sim.liveRawPoints,
      hitCost: sim.hitCost,
      activeChip: sim.activeChip,
    };
  }

  const picks = Array.isArray(picksData?.picks) ? picksData.picks : [];
  const activeChip: string | null = picksData?.active_chip ?? null;
  const hitCost = Math.max(
    0,
    Number(picksData?.entry_history?.event_transfers_cost ?? 0)
  );
  const isBenchBoost = activeChip === 'bboost';

  let rawPoints = 0;
  for (const pick of picks) {
    const elId = Number(pick?.element);
    const liveStats = livePointsMap.get(elId);
    const playerPoints = liveStats?.points ?? 0;
    const rawMultiplier = Number(pick?.multiplier ?? 0);
    const effectiveMultiplier = isBenchBoost
      ? rawMultiplier > 0
        ? rawMultiplier
        : 1
      : rawMultiplier;
    rawPoints += playerPoints * effectiveMultiplier;
  }

  return {
    liveGwPoints: rawPoints - hitCost,
    rawPoints,
    hitCost,
    activeChip,
  };
}

/**
 * Recalculates Classic standings rows with Live Provisional points,
 * sorts descending by live total, and computes live rank changes & gap to #1.
 */
export function recalculateLiveClassicStandings(
  rows: StandingsRowRaw[],
  liveScoresByEntryId: Map<number, LiveManagerScoreResult>,
  mode: 'live' | 'official' = 'live'
): LiveStandingsRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const enriched: LiveStandingsRow[] = rows.map((row) => {
    const liveScore = liveScoresByEntryId.get(Number(row.entry));
    const hasLive = mode === 'live' && Boolean(liveScore);
    const liveGwPoints = hasLive ? liveScore!.liveGwPoints : Number(row.event_total ?? 0);
    const priorTotal = Number(row.total ?? 0) - Number(row.event_total ?? 0);
    const liveTotal = hasLive ? priorTotal + liveGwPoints : Number(row.total ?? 0);

    return {
      ...row,
      officialRank: Number(row.rank ?? 0),
      officialEventTotal: Number(row.event_total ?? 0),
      officialTotal: Number(row.total ?? 0),
      liveGwPoints,
      liveTotal,
      displayRank: Number(row.rank ?? 0),
      displayGwPoints: hasLive ? liveGwPoints : Number(row.event_total ?? 0),
      displayTotal: hasLive ? liveTotal : Number(row.total ?? 0),
      rankDelta: computeRankDelta(Number(row.rank ?? 0), Number(row.last_rank ?? 0)),
      gapToLeader: 0,
      isLiveRecalculated: hasLive,
      hitCost: liveScore?.hitCost ?? 0,
      activeChip: liveScore?.activeChip ?? null,
    };
  });

  if (mode === 'live') {
    enriched.sort(
      (a, b) =>
        b.displayTotal - a.displayTotal ||
        b.displayGwPoints - a.displayGwPoints ||
        a.officialRank - b.officialRank
    );
  }

  const leaderTotal = enriched[0]?.displayTotal ?? 0;

  return enriched.map((row, idx) => {
    const displayRank = mode === 'live' ? idx + 1 : row.officialRank || idx + 1;
    const rankDelta =
      mode === 'live' && row.officialRank > 0
        ? row.officialRank - displayRank
        : row.rankDelta;

    return {
      ...row,
      displayRank,
      rankDelta,
      gapToLeader: Math.max(0, leaderTotal - row.displayTotal),
    };
  });
}

/**
 * Executes async tasks sequentially in small concurrent batches to respect API rate limits.
 */
export async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<R>
): Promise<(R | null)[]> {
  const results: (R | null)[] = [];
  const step = Math.max(1, batchSize);

  for (let i = 0; i < items.length; i += step) {
    const chunk = items.slice(i, i + step);
    const settled = await Promise.all(
      chunk.map((item) => worker(item).catch(() => null))
    );
    results.push(...settled);
  }

  return results;
}

/**
 * Compares your 15-man picks vs. a rival's 15-man picks to extract differentials and shared players.
 */
export function computeSquadDifferentials(params: {
  myPicks: any[];
  rivalPicks: any[];
  playersById: Map<number, any>;
  teamsById: Map<number, any>;
  livePointsMap?: Map<number, LiveElementMetrics>;
}): SquadDifferentialsResult {
  const { myPicks, rivalPicks, playersById, teamsById, livePointsMap } = params;

  const myIds = new Set<number>(
    (myPicks || []).map((p) => Number(p?.element)).filter(Number.isFinite)
  );
  const rivalIds = new Set<number>(
    (rivalPicks || []).map((p) => Number(p?.element)).filter(Number.isFinite)
  );

  let sharedCount = 0;
  for (const id of rivalIds) {
    if (myIds.has(id)) sharedCount += 1;
  }

  const mapPick = (pick: any): DifferentialPlayerItem | null => {
    const id = Number(pick?.element);
    const raw = playersById.get(id);
    if (!raw) return null;
    const team = teamsById.get(Number(raw.team));
    const live = livePointsMap?.get(id);

    return {
      id,
      web_name: String(raw.web_name || ''),
      team: Number(raw.team),
      team_short_name: String(team?.short_name || ''),
      position: POSITION_NAMES[Number(raw.element_type ?? 3) - 1] ?? 'MID',
      now_cost: Number(raw.now_cost ?? 0),
      code: Number(raw.code ?? 0),
      points: live ? live.points : Number(raw.event_points ?? 0),
      is_captain: Boolean(pick?.is_captain),
      is_vice_captain: Boolean(pick?.is_vice_captain),
      isBenched: Number(pick?.multiplier ?? 0) === 0,
    };
  };

  const myDifferentials = (myPicks || [])
    .filter((p) => !rivalIds.has(Number(p?.element)))
    .map(mapPick)
    .filter((item): item is DifferentialPlayerItem => item !== null)
    .sort((a, b) => b.now_cost - a.now_cost);

  const rivalDifferentials = (rivalPicks || [])
    .filter((p) => !myIds.has(Number(p?.element)))
    .map(mapPick)
    .filter((item): item is DifferentialPlayerItem => item !== null)
    .sort((a, b) => b.now_cost - a.now_cost);

  return {
    myDifferentials,
    rivalDifferentials,
    sharedCount,
  };
}

/**
 * Reconstructs a rival's current GW and historical transfer activity, chip tags, and hit points.
 */
export function buildRivalTransferHistory(params: {
  currentGw: number;
  history: any;
  transfers: any[];
  playersById: Map<number, any>;
  teamsById: Map<number, any>;
  currentEntryHistory?: any;
  currentActiveChip?: string | null;
}): RivalTransferHistorySummary {
  const {
    currentGw,
    history,
    transfers,
    playersById,
    teamsById,
    currentEntryHistory,
    currentActiveChip,
  } = params;

  const chipsByEvent = new Map<number, string>();
  if (Array.isArray(history?.chips)) {
    for (const c of history.chips) {
      if (c?.event && c?.name) {
        chipsByEvent.set(Number(c.event), String(c.name));
      }
    }
  }
  if (currentActiveChip) {
    chipsByEvent.set(currentGw, currentActiveChip);
  }

  const transfersByEvent = new Map<number, TransferSwapDetail[]>();
  for (const tr of Array.isArray(transfers) ? transfers : []) {
    const gw = Number(tr?.event);
    if (!Number.isFinite(gw)) continue;

    const inRaw = playersById.get(Number(tr.element_in));
    const outRaw = playersById.get(Number(tr.element_out));
    const inTeam = teamsById.get(Number(inRaw?.team));
    const outTeam = teamsById.get(Number(outRaw?.team));

    const detail: TransferSwapDetail = {
      elementIn: Number(tr.element_in),
      inName: String(inRaw?.web_name ?? `#${tr.element_in}`),
      inTeam: String(inTeam?.short_name ?? ''),
      inPosition: POSITION_NAMES[Number(inRaw?.element_type ?? 3) - 1] ?? 'MID',
      inCost: Number(tr.element_in_cost ?? inRaw?.now_cost ?? 0),
      elementOut: Number(tr.element_out),
      outName: String(outRaw?.web_name ?? `#${tr.element_out}`),
      outTeam: String(outTeam?.short_name ?? ''),
      outPosition: POSITION_NAMES[Number(outRaw?.element_type ?? 3) - 1] ?? 'MID',
      outCost: Number(tr.element_out_cost ?? outRaw?.now_cost ?? 0),
      time: tr?.time ? String(tr.time) : undefined,
    };

    const existing = transfersByEvent.get(gw) ?? [];
    existing.push(detail);
    transfersByEvent.set(gw, existing);
  }

  const historyRows: any[] = Array.isArray(history?.current)
    ? [...history.current].sort((a, b) => Number(b.event) - Number(a.event))
    : [];

  let seasonTotalTransfers = 0;
  let seasonTotalHitCost = 0;

  for (const row of historyRows) {
    seasonTotalTransfers += Math.max(0, Number(row?.event_transfers ?? 0));
    seasonTotalHitCost += Math.max(0, Number(row?.event_transfers_cost ?? 0));
  }

  const currentHistoryRow = historyRows.find(
    (row) => Number(row?.event) === Number(currentGw)
  );
  if (!currentHistoryRow && currentEntryHistory) {
    seasonTotalTransfers += Math.max(
      0,
      Number(currentEntryHistory?.event_transfers ?? 0)
    );
    seasonTotalHitCost += Math.max(
      0,
      Number(currentEntryHistory?.event_transfers_cost ?? 0)
    );
  }

  const resolveCostStatus = (
    hitCost: number,
    chip: string | null
  ): 'free' | 'hit' | 'wildcard' | 'freehit' => {
    const normalized = String(chip || '').toLowerCase();
    if (normalized === 'wildcard') return 'wildcard';
    if (normalized === 'freehit') return 'freehit';
    if (hitCost > 0) return 'hit';
    return 'free';
  };

  const makeEntry = (gw: number, row?: any): GwTransferLogEntry => {
    const swaps = transfersByEvent.get(gw) ?? [];
    const transferCount = Math.max(
      swaps.length,
      Number(row?.event_transfers ?? 0)
    );
    const hitCost = Math.max(0, Number(row?.event_transfers_cost ?? 0));
    const chip = chipsByEvent.get(gw) ?? null;

    return {
      event: gw,
      transferCount,
      hitCost,
      chip,
      costStatus: resolveCostStatus(hitCost, chip),
      swaps,
    };
  };

  const currentGwSummary = makeEntry(
    currentGw,
    currentHistoryRow ?? currentEntryHistory
  );

  const seenEvents = new Set<number>([currentGw]);
  const previousGwLogs: GwTransferLogEntry[] = [];

  for (const row of historyRows) {
    const gw = Number(row?.event);
    if (!Number.isFinite(gw) || seenEvents.has(gw) || gw > currentGw) continue;
    seenEvents.add(gw);
    previousGwLogs.push(makeEntry(gw, row));
  }

  for (const gw of transfersByEvent.keys()) {
    if (seenEvents.has(gw) || gw >= currentGw) continue;
    seenEvents.add(gw);
    previousGwLogs.push(makeEntry(gw));
  }

  previousGwLogs.sort((a, b) => b.event - a.event);

  return {
    seasonTotalTransfers,
    seasonTotalHitCost,
    currentGwSummary,
    previousGwLogs,
  };
}

export type LeagueEoFilter = 'all' | 'threats' | 'differentials';
export type LeagueEoUserStatus =
  | 'owned_captain'
  | 'owned'
  | 'threat'
  | 'not_owned';

export interface LeagueEoPlayerRow {
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  position: 'GK' | 'DEF' | 'MID' | 'FWD';
  now_cost: number;
  code: number;
  ownersCount: number;
  captainsCount: number;
  ownershipPct: number;
  captaincyPct: number;
  effectiveOwnershipPct: number;
  userStatus: LeagueEoUserStatus;
}

/**
 * Aggregates picks across sampled mini-league managers to compute:
 * - Ownership % (`owners / sampleSize * 100`)
 * - Captaincy % (`captains / sampleSize * 100`)
 * - Effective Ownership % (`sum(effectiveMultiplier) / sampleSize * 100`)
 */
export function computeLeagueEffectiveOwnership(params: {
  managerPicksList: any[];
  myPicks?: any[] | null;
  playersById: Map<number, any>;
  teamsById: Map<number, any>;
}): LeagueEoPlayerRow[] {
  const { managerPicksList, myPicks, playersById, teamsById } = params;
  const validManagers = (managerPicksList || []).filter((m) =>
    Array.isArray(m?.picks)
  );
  const sampleSize = validManagers.length;
  if (sampleSize === 0) return [];

  const myOwnedIds = new Set<number>();
  const myCaptainIds = new Set<number>();
  for (const p of Array.isArray(myPicks) ? myPicks : []) {
    const id = Number(p?.element);
    if (!Number.isFinite(id)) continue;
    myOwnedIds.add(id);
    if (p?.is_captain || Number(p?.multiplier ?? 0) >= 2) {
      myCaptainIds.add(id);
    }
  }

  const aggByPlayer = new Map<
    number,
    { ownersCount: number; captainsCount: number; multiplierSum: number }
  >();

  for (const manager of validManagers) {
    const isBenchBoost = manager?.active_chip === 'bboost';
    for (const pick of manager.picks) {
      const id = Number(pick?.element);
      if (!Number.isFinite(id)) continue;
      const rawMult = Number(pick?.multiplier ?? 0);
      const effectiveMult = isBenchBoost
        ? rawMult > 0
          ? rawMult
          : 1
        : rawMult;
      const isCap = Boolean(pick?.is_captain) || rawMult >= 2;

      const cur = aggByPlayer.get(id) ?? {
        ownersCount: 0,
        captainsCount: 0,
        multiplierSum: 0,
      };
      cur.ownersCount += 1;
      if (isCap) cur.captainsCount += 1;
      cur.multiplierSum += Math.max(0, effectiveMult);
      aggByPlayer.set(id, cur);
    }
  }

  const rows: LeagueEoPlayerRow[] = [];
  const round1 = (val: number) => Math.round(val * 10) / 10;

  for (const [id, agg] of aggByPlayer.entries()) {
    const raw = playersById.get(id);
    if (!raw) continue;
    const team = teamsById.get(Number(raw.team));

    const ownershipPct = round1((agg.ownersCount / sampleSize) * 100);
    const captaincyPct = round1((agg.captainsCount / sampleSize) * 100);
    const effectiveOwnershipPct = round1((agg.multiplierSum / sampleSize) * 100);

    let userStatus: LeagueEoUserStatus;
    if (myCaptainIds.has(id)) {
      userStatus = 'owned_captain';
    } else if (myOwnedIds.has(id)) {
      userStatus = 'owned';
    } else if (effectiveOwnershipPct >= 50) {
      userStatus = 'threat';
    } else {
      userStatus = 'not_owned';
    }

    rows.push({
      id,
      web_name: String(raw.web_name ?? ''),
      team: Number(raw.team),
      team_short_name: String(team?.short_name ?? ''),
      position: POSITION_NAMES[Number(raw.element_type ?? 3) - 1] ?? 'MID',
      now_cost: Number(raw.now_cost ?? 0),
      code: Number(raw.code ?? 0),
      ownersCount: agg.ownersCount,
      captainsCount: agg.captainsCount,
      ownershipPct,
      captaincyPct,
      effectiveOwnershipPct,
      userStatus,
    });
  }

  rows.sort(
    (a, b) =>
      b.effectiveOwnershipPct - a.effectiveOwnershipPct ||
      b.ownershipPct - a.ownershipPct ||
      b.captaincyPct - a.captaincyPct ||
      a.web_name.localeCompare(b.web_name)
  );

  return rows;
}

export function filterLeagueEoRows(
  rows: LeagueEoPlayerRow[],
  filter: LeagueEoFilter,
  myOwnedIds: Set<number>
): LeagueEoPlayerRow[] {
  if (filter === 'threats') {
    return rows.filter((r) => !myOwnedIds.has(r.id));
  }
  if (filter === 'differentials') {
    return rows.filter(
      (r) => myOwnedIds.has(r.id) && r.effectiveOwnershipPct < 25
    );
  }
  return rows;
}


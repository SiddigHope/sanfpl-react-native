export interface EventStatusEntry {
  bonus_added: boolean;
  date: string;
  event: number;
  points?: string;
}

export interface EventStatusResponse {
  status?: EventStatusEntry[];
  leagues?: string;
}

export interface LiveMatchdayElement {
  id: number;
  officialPoints: number;
  provisionalBonus: number;
  liveTotalPoints: number;
  bps: number;
  officialBonus: number;
  minutes: number;
}

export type AutoSubStatus = 'subbed_in' | 'subbed_out' | null;

export interface EffectiveLivePick {
  element: number;
  position: number;
  rawMultiplier: number;
  effectiveMultiplier: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  officialPlayerPoints: number;
  provisionalBonus: number;
  livePlayerPoints: number;
  effectivePoints: number;
  minutes: number;
  autoSubStatus: AutoSubStatus;
  isBenchedEffective: boolean;
}

export interface SimulatedLiveSquadResult {
  effectivePicks: EffectiveLivePick[];
  liveRawPoints: number;
  liveNetPoints: number;
  officialRawPoints: number;
  totalProvisionalBonus: number;
  autoSubCount: number;
  hitCost: number;
  activeChip: string | null;
}

export type MatchdayStatusKind =
  | 'final'
  | 'bonus_confirmed'
  | 'live_provisional'
  | 'upcoming';

export interface MatchdayStatusSummary {
  kind: MatchdayStatusKind;
  hasProvisionalBonus: boolean;
  totalProvisionalBonusPlayers: number;
}

export interface DreamTeamPitchData {
  goalkeepers: any[];
  defenders: any[];
  midfielders: any[];
  forwards: any[];
  totalPoints: number;
  formation: string;
  topPlayer: {
    id: number;
    web_name: string;
    team_short_name: string;
    points: number;
  } | null;
}

/**
 * Assigns FPL 3 / 2 / 1 provisional bonus points from BPS scores in a single fixture,
 * strictly respecting official FPL tie rules (3,3,1 | 3,2,2 | 3,2,1,1 | 3,3,3).
 */
export function assignFixtureProvisionalBonus(
  entries: { id: number; bps: number }[]
): Map<number, number> {
  const result = new Map<number, number>();
  const valid = (entries || [])
    .filter((e) => Number(e.bps) > 0)
    .sort((a, b) => b.bps - a.bps);

  if (valid.length === 0) return result;

  // Group into descending BPS tie tiers
  const tiers: { bps: number; ids: number[] }[] = [];
  for (const item of valid) {
    const last = tiers[tiers.length - 1];
    if (last && last.bps === item.bps) {
      last.ids.push(item.id);
    } else {
      tiers.push({ bps: item.bps, ids: [item.id] });
    }
  }

  const tier1 = tiers[0];
  const tier2 = tiers[1];
  const tier3 = tiers[2];

  if (tier1) {
    for (const id of tier1.ids) {
      result.set(id, 3);
    }
  }

  if (!tier1 || tier1.ids.length >= 3) {
    return result;
  }

  if (tier1.ids.length === 2) {
    if (tier2) {
      for (const id of tier2.ids) {
        result.set(id, 1);
      }
    }
    return result;
  }

  // tier1.ids.length === 1
  if (tier2) {
    for (const id of tier2.ids) {
      result.set(id, 2);
    }
    if (tier2.ids.length === 1 && tier3) {
      for (const id of tier3.ids) {
        result.set(id, 1);
      }
    }
  }

  return result;
}

function extractFixtureDate(kickoffTime: string | undefined | null): string | null {
  if (!kickoffTime || typeof kickoffTime !== 'string') return null;
  const idx = kickoffTime.indexOf('T');
  return idx > 0 ? kickoffTime.slice(0, idx) : kickoffTime.slice(0, 10);
}

function isFixtureBonusConfirmed(
  fixture: any,
  participantBonusSum: number,
  eventStatus?: EventStatusResponse | null,
  gw?: number
): boolean {
  if (participantBonusSum > 0) return true;

  const statuses = Array.isArray(eventStatus?.status) ? eventStatus!.status! : [];
  if (statuses.length === 0) return false;

  const relevantStatuses =
    typeof gw === 'number'
      ? statuses.filter((s) => Number(s.event) === Number(gw))
      : statuses;

  if (relevantStatuses.length === 0) return false;

  const kickoffDate = extractFixtureDate(fixture?.kickoff_time);
  if (kickoffDate) {
    const matched = relevantStatuses.find((s) => s.date === kickoffDate);
    if (matched) return Boolean(matched.bonus_added);
  }

  return relevantStatuses.every((s) => Boolean(s.bonus_added));
}

function getExplainStatsForFixture(
  liveElement: any,
  fixtureId: number
): { found: boolean; bps: number; bonus: number } {
  const explain = Array.isArray(liveElement?.explain) ? liveElement.explain : [];
  const entry = explain.find((ex: any) => Number(ex?.fixture) === fixtureId);
  if (!entry) return { found: false, bps: 0, bonus: 0 };

  const statsArr = Array.isArray(entry.stats) ? entry.stats : [];
  let bps = 0;
  let bonus = 0;
  for (const st of statsArr) {
    if (st?.identifier === 'bps') bps = Number(st?.value ?? 0);
    if (st?.identifier === 'bonus') bonus = Number(st?.value ?? 0);
  }
  return { found: true, bps, bonus };
}

/**
 * Indexes `/event/{gw}/live/` elements and adds provisional 3/2/1 bonus from BPS
 * for started fixtures whose official bonus has not yet been confirmed.
 */
export function buildLiveMatchdayMap(
  liveData: any,
  gwFixtures: any[] = [],
  playersById?: Map<number, any>,
  eventStatus?: EventStatusResponse | null,
  gw?: number
): Map<number, LiveMatchdayElement> {
  const map = new Map<number, LiveMatchdayElement>();
  const elements = Array.isArray(liveData?.elements) ? liveData.elements : [];

  const rawElementById = new Map<number, any>();
  for (const el of elements) {
    const id = Number(el?.id);
    if (!Number.isFinite(id)) continue;
    rawElementById.set(id, el);
    const officialPoints = Number(el?.stats?.total_points ?? 0);
    map.set(id, {
      id,
      officialPoints,
      provisionalBonus: 0,
      liveTotalPoints: officialPoints,
      bps: Number(el?.stats?.bps ?? 0),
      officialBonus: Number(el?.stats?.bonus ?? 0),
      minutes: Number(el?.stats?.minutes ?? 0),
    });
  }

  const safeFixtures = Array.isArray(gwFixtures) ? gwFixtures : [];
  for (const fixture of safeFixtures) {
    if (!fixture?.started) continue;
    const fixtureId = Number(fixture?.id);

    const participants: { id: number; bps: number; bonus: number }[] = [];

    // 1. Prefer explain[] per-fixture matching (handles DGWs cleanly)
    if (Number.isFinite(fixtureId)) {
      for (const [id, rawEl] of rawElementById.entries()) {
        const exp = getExplainStatsForFixture(rawEl, fixtureId);
        if (exp.found) {
          participants.push({ id, bps: exp.bps, bonus: exp.bonus });
        }
      }
    }

    // 2. Fallback to team matching if explain[] wasn't provided
    if (participants.length === 0 && playersById && playersById.size > 0) {
      const homeId = Number(fixture.team_h);
      const awayId = Number(fixture.team_a);
      for (const [id, metric] of map.entries()) {
        const p = playersById.get(id);
        const teamId = Number(p?.team);
        if (teamId === homeId || teamId === awayId) {
          participants.push({
            id,
            bps: metric.bps,
            bonus: metric.officialBonus,
          });
        }
      }
    }

    if (participants.length === 0) continue;

    const participantBonusSum = participants.reduce(
      (sum, p) => sum + Number(p.bonus || 0),
      0
    );

    if (isFixtureBonusConfirmed(fixture, participantBonusSum, eventStatus, gw)) {
      continue;
    }

    const awarded = assignFixtureProvisionalBonus(
      participants.map((p) => ({ id: p.id, bps: p.bps }))
    );

    for (const [playerId, bonusPts] of awarded.entries()) {
      const existing = map.get(playerId);
      if (!existing || bonusPts <= 0) continue;
      existing.provisionalBonus += bonusPts;
      existing.liveTotalPoints = existing.officialPoints + existing.provisionalBonus;
    }
  }

  return map;
}

export function resolveMatchdayStatus(
  event: any,
  eventStatus: EventStatusResponse | null | undefined,
  gwFixtures: any[],
  liveMatchdayMap: Map<number, LiveMatchdayElement>
): MatchdayStatusSummary {
  let totalProvisionalBonusPlayers = 0;
  for (const entry of liveMatchdayMap.values()) {
    if (entry.provisionalBonus > 0) totalProvisionalBonusPlayers += 1;
  }

  const startedFixtures = (gwFixtures || []).filter((f) => Boolean(f?.started));

  if (event?.data_checked === true) {
    return {
      kind: 'final',
      hasProvisionalBonus: false,
      totalProvisionalBonusPlayers: 0,
    };
  }

  if (totalProvisionalBonusPlayers > 0) {
    return {
      kind: 'live_provisional',
      hasProvisionalBonus: true,
      totalProvisionalBonusPlayers,
    };
  }

  if (startedFixtures.length === 0 && !event?.finished) {
    return {
      kind: 'upcoming',
      hasProvisionalBonus: false,
      totalProvisionalBonusPlayers: 0,
    };
  }

  const gwNum = Number(event?.id);
  const statuses = Array.isArray(eventStatus?.status)
    ? eventStatus!.status!.filter((s) => !gwNum || Number(s.event) === gwNum)
    : [];

  const anyStartedWithoutBonus = startedFixtures.some(
    (f) => !isFixtureBonusConfirmed(f, 0, eventStatus, gwNum)
  );

  if (anyStartedWithoutBonus && !event?.finished) {
    return {
      kind: 'live_provisional',
      hasProvisionalBonus: true,
      totalProvisionalBonusPlayers,
    };
  }

  if (
    statuses.length > 0 &&
    statuses.every((s) => Boolean(s.bonus_added))
  ) {
    return {
      kind: 'bonus_confirmed',
      hasProvisionalBonus: false,
      totalProvisionalBonusPlayers: 0,
    };
  }

  if (event?.finished === true) {
    return {
      kind: 'final',
      hasProvisionalBonus: false,
      totalProvisionalBonusPlayers: 0,
    };
  }

  return {
    kind: 'bonus_confirmed',
    hasProvisionalBonus: false,
    totalProvisionalBonusPlayers: 0,
  };
}

export function areAllTeamFixturesFinished(
  teamId: number,
  gwFixtures: any[]
): boolean {
  const teamFixtures = (gwFixtures || []).filter(
    (f) => Number(f?.team_h) === teamId || Number(f?.team_a) === teamId
  );
  if (teamFixtures.length === 0) return true; // BGW counts as done
  return teamFixtures.every((f) => Boolean(f?.finished));
}

function getTeamMinutesFinished(
  playerId: number,
  playersById: Map<number, any>,
  gwFixtures: any[]
): boolean {
  const teamId = Number(playersById.get(playerId)?.team);
  if (!Number.isFinite(teamId)) return true;
  return areAllTeamFixturesFinished(teamId, gwFixtures);
}

/**
 * Simulates FPL auto-subs & Captain->VC handover for live/unfinalized Gameweeks,
 * strictly enforcing FPL formation rules (>= 3 DEF, >= 2 MID, >= 1 FWD, 1 GK)
 * and skipping auto-subs on Bench Boost or when FPL `automatic_subs` are already finalized.
 */
export function simulateAutoSubs(params: {
  picksData: any;
  playersById: Map<number, any>;
  gwFixtures: any[];
  liveMatchdayMap: Map<number, LiveMatchdayElement>;
}): SimulatedLiveSquadResult {
  const { picksData, playersById, gwFixtures, liveMatchdayMap } = params;
  const rawPicks: any[] = Array.isArray(picksData?.picks) ? picksData.picks : [];
  const activeChip: string | null = picksData?.active_chip ?? null;
  const hitCost = Math.max(
    0,
    Number(picksData?.entry_history?.event_transfers_cost ?? 0)
  );
  const isBenchBoost = activeChip === 'bboost';

  const getMetric = (elId: number): LiveMatchdayElement => {
    const live = liveMatchdayMap.get(elId);
    if (live) return live;
    const raw = playersById.get(elId);
    const pts = Number(raw?.event_points ?? 0);
    return {
      id: elId,
      officialPoints: pts,
      provisionalBonus: 0,
      liveTotalPoints: pts,
      bps: 0,
      officialBonus: 0,
      minutes: 0,
    };
  };

  const working: EffectiveLivePick[] = [...rawPicks]
    .sort((a, b) => Number(a?.position ?? 0) - Number(b?.position ?? 0))
    .map((pick) => {
      const elId = Number(pick?.element);
      const metric = getMetric(elId);
      const rawMult = Number(pick?.multiplier ?? 0);
      const effectiveMult = isBenchBoost
        ? rawMult > 0
          ? rawMult
          : 1
        : rawMult;

      return {
        element: elId,
        position: Number(pick?.position ?? 0),
        rawMultiplier: rawMult,
        effectiveMultiplier: effectiveMult,
        isCaptain: Boolean(pick?.is_captain),
        isViceCaptain: Boolean(pick?.is_vice_captain),
        officialPlayerPoints: metric.officialPoints,
        provisionalBonus: metric.provisionalBonus,
        livePlayerPoints: metric.liveTotalPoints,
        effectivePoints: metric.liveTotalPoints * effectiveMult,
        minutes: metric.minutes,
        autoSubStatus: null,
        isBenchedEffective: effectiveMult === 0,
      };
    });

  // Case 1: Official FPL automatic_subs already processed (FPL API already adjusted `multiplier`)
  const officialAutoSubs: any[] = Array.isArray(picksData?.automatic_subs)
    ? picksData.automatic_subs
    : [];

  if (isBenchBoost || officialAutoSubs.length > 0) {
    const subbedInIds = new Set(
      officialAutoSubs.map((s) => Number(s?.element_in)).filter(Number.isFinite)
    );
    const subbedOutIds = new Set(
      officialAutoSubs.map((s) => Number(s?.element_out)).filter(Number.isFinite)
    );

    for (const item of working) {
      if (subbedInIds.has(item.element)) {
        item.autoSubStatus = 'subbed_in';
        item.isBenchedEffective = false;
      } else if (subbedOutIds.has(item.element)) {
        item.autoSubStatus = 'subbed_out';
        item.isBenchedEffective = true;
      }
    }

    return finalizeSimulationResult(working, hitCost, activeChip);
  }

  // Case 2: Captain -> Vice-Captain handover if Captain played 0 mins in finished fixture(s)
  const capIdx = working.findIndex((p) => p.isCaptain);
  const vcIdx = working.findIndex((p) => p.isViceCaptain);
  if (capIdx >= 0 && vcIdx >= 0) {
    const cap = working[capIdx];
    const vc = working[vcIdx];
    const capDone = getTeamMinutesFinished(cap.element, playersById, gwFixtures);
    if (cap.minutes === 0 && capDone && vc.minutes > 0 && vc.effectiveMultiplier > 0) {
      const capBonusMult = Math.max(2, cap.effectiveMultiplier || 2);
      cap.effectiveMultiplier = 1;
      vc.effectiveMultiplier = capBonusMult;
    }
  }

  // Track starting XI counts by element_type using currently active (non-subbed-out) starters
  const starters = working.filter((p) => p.position <= 11);
  const bench = working.filter((p) => p.position >= 12);

  const posCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const s of starters) {
    const pos = Number(playersById.get(s.element)?.element_type ?? 3);
    posCounts[pos] = (posCounts[pos] ?? 0) + 1;
  }

  // GK auto-sub: Starter GK (position <= 11, pos === 1) vs Bench GK (pos === 1, position >= 12)
  const startGk = starters.find(
    (s) => Number(playersById.get(s.element)?.element_type) === 1
  );
  const benchGk = bench.find(
    (b) => Number(playersById.get(b.element)?.element_type) === 1
  );

  if (
    startGk &&
    benchGk &&
    startGk.minutes === 0 &&
    getTeamMinutesFinished(startGk.element, playersById, gwFixtures) &&
    benchGk.minutes > 0
  ) {
    startGk.autoSubStatus = 'subbed_out';
    startGk.effectiveMultiplier = 0;
    startGk.isBenchedEffective = true;

    benchGk.autoSubStatus = 'subbed_in';
    benchGk.effectiveMultiplier = 1;
    benchGk.isBenchedEffective = false;
  }

  // Outfield auto-subs: iterate absent outfield starters in slot order,
  // matching first available outfield bench player in bench order (1 -> 2 -> 3).
  const outfieldBench = bench.filter(
    (b) => Number(playersById.get(b.element)?.element_type) !== 1
  );
  const usedBenchIds = new Set<number>();

  for (const starter of starters) {
    const starterPos = Number(playersById.get(starter.element)?.element_type ?? 3);
    if (starterPos === 1) continue;
    if (starter.minutes > 0) continue;
    if (!getTeamMinutesFinished(starter.element, playersById, gwFixtures)) {
      continue;
    }

    for (const candidate of outfieldBench) {
      if (usedBenchIds.has(candidate.element)) continue;

      const candPos = Number(
        playersById.get(candidate.element)?.element_type ?? 3
      );
      const candDone = getTeamMinutesFinished(
        candidate.element,
        playersById,
        gwFixtures
      );
      const canEnter = candidate.minutes > 0 || !candDone;
      if (!canEnter) continue;

      // Check resulting formation constraints if we replace starterPos with candPos
      const nextDef =
        posCounts[2] - (starterPos === 2 ? 1 : 0) + (candPos === 2 ? 1 : 0);
      const nextMid =
        posCounts[3] - (starterPos === 3 ? 1 : 0) + (candPos === 3 ? 1 : 0);
      const nextFwd =
        posCounts[4] - (starterPos === 4 ? 1 : 0) + (candPos === 4 ? 1 : 0);

      if (
        nextDef < 3 ||
        nextDef > 5 ||
        nextMid < 2 ||
        nextMid > 5 ||
        nextFwd < 1 ||
        nextFwd > 3
      ) {
        continue;
      }

      // Apply auto-sub
      posCounts[2] = nextDef;
      posCounts[3] = nextMid;
      posCounts[4] = nextFwd;
      usedBenchIds.add(candidate.element);

      starter.autoSubStatus = 'subbed_out';
      starter.effectiveMultiplier = 0;
      starter.isBenchedEffective = true;

      candidate.autoSubStatus = 'subbed_in';
      candidate.effectiveMultiplier = 1;
      candidate.isBenchedEffective = false;
      break;
    }
  }

  return finalizeSimulationResult(working, hitCost, activeChip);
}

function finalizeSimulationResult(
  working: EffectiveLivePick[],
  hitCost: number,
  activeChip: string | null
): SimulatedLiveSquadResult {
  let liveRawPoints = 0;
  let officialRawPoints = 0;
  let totalProvisionalBonus = 0;
  let autoSubCount = 0;

  for (const item of working) {
    item.effectivePoints = item.livePlayerPoints * item.effectiveMultiplier;
    liveRawPoints += item.effectivePoints;

    const officialMult =
      activeChip === 'bboost'
        ? item.rawMultiplier > 0
          ? item.rawMultiplier
          : 1
        : item.rawMultiplier;
    officialRawPoints += item.officialPlayerPoints * officialMult;

    if (item.effectiveMultiplier > 0 && item.provisionalBonus > 0) {
      totalProvisionalBonus += item.provisionalBonus * item.effectiveMultiplier;
    }
    if (item.autoSubStatus === 'subbed_in') {
      autoSubCount += 1;
    }
  }

  return {
    effectivePicks: working,
    liveRawPoints,
    liveNetPoints: liveRawPoints - hitCost,
    officialRawPoints,
    totalProvisionalBonus,
    autoSubCount,
    hitCost,
    activeChip,
  };
}

/**
 * Formats `/dream-team/{gw}/` API response into pitch rows for TeamPitch.
 */
export function buildDreamTeamPitchData(
  dreamTeamResponse: any,
  playersById: Map<number, any>,
  teamsById: Map<number, any>
): DreamTeamPitchData | null {
  const teamArr = Array.isArray(dreamTeamResponse?.team)
    ? dreamTeamResponse.team
    : [];
  if (teamArr.length === 0) return null;

  const goalkeepers: any[] = [];
  const defenders: any[] = [];
  const midfielders: any[] = [];
  const forwards: any[] = [];

  let totalPoints = 0;
  const topId = Number(dreamTeamResponse?.top_player?.id);

  for (const slot of teamArr) {
    const id = Number(slot?.element);
    const pts = Number(slot?.points ?? 0);
    totalPoints += pts;

    const raw = playersById.get(id);
    if (!raw) continue;
    const club = teamsById.get(Number(raw.team));
    const elType = Number(raw.element_type ?? 3);

    const cardPlayer = {
      ...raw,
      team_short_name: club?.short_name ?? '',
      position: ['GK', 'DEF', 'MID', 'FWD'][elType - 1] ?? 'MID',
      event_points: pts,
      is_captain: Number.isFinite(topId) && id === topId,
      is_vice_captain: false,
    };

    if (elType === 1) goalkeepers.push(cardPlayer);
    else if (elType === 2) defenders.push(cardPlayer);
    else if (elType === 3) midfielders.push(cardPlayer);
    else if (elType === 4) forwards.push(cardPlayer);
  }

  const topRaw = Number.isFinite(topId) ? playersById.get(topId) : undefined;
  const topClub = topRaw ? teamsById.get(Number(topRaw.team)) : undefined;

  return {
    goalkeepers,
    defenders,
    midfielders,
    forwards,
    totalPoints,
    formation: `${defenders.length}-${midfielders.length}-${forwards.length}`,
    topPlayer: topRaw
      ? {
          id: topRaw.id,
          web_name: String(topRaw.web_name ?? ''),
          team_short_name: String(topClub?.short_name ?? ''),
          points: Number(dreamTeamResponse?.top_player?.points ?? 0),
        }
      : null,
  };
}

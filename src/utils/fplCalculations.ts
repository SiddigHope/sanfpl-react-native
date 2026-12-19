import { useMemo } from 'react';
import {
  buildXPContext,
  calculateCaptaincyScore,
  calculateMultiHorizonXP,
  calculatePlayerXP,
  type FixtureXPBreakdown,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
  type XPContext,
} from './xpEngine';

export interface EnrichedPlayer {
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  element_type: number;
  position: string;
  now_cost: number;
  form: string;
  total_points: number;
  minutes: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  goals_conceded: number;
  own_goals: number;
  penalties_saved: number;
  penalties_missed: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  bonus: number;
  bps: number;
  influence: string;
  creativity: string;
  threat: string;
  ict_index: string;
  chance_of_playing_next_round: number | null;
  chance_of_playing_this_round: number | null;
  fixture_difficulty: number;
  predicted_points: number;
  captain_score: number;
  p_play?: number;
  p_60?: number;
  expected_minutes?: number;
  xg_per_90?: number;
  xa_per_90?: number;
  xgi_per_90?: number;
  xp_5gw?: number;
  is_dgw?: boolean;
  is_bgw?: boolean;
  xp_breakdown?: FixtureXPBreakdown[];
  is_captain?: boolean;
  is_vice_captain?: boolean;
  [key: string]: any;
}

const VALID_FORMATIONS = [
  '3-4-3',
  '3-5-2',
  '4-3-3',
  '4-4-2',
  '4-5-1',
  '5-3-2',
  '5-4-1',
] as const;

export const calculateFixtureDifficulty = (
  fixtures: any[],
  teamId: number,
  gameweek: number
): number => {
  const gwFixtures = (fixtures || []).filter(
    (f) => (f.team_h === teamId || f.team_a === teamId) && f.event === gameweek
  );

  if (gwFixtures.length === 0) return 3;

  const total = gwFixtures.reduce((sum: number, f: any) => {
    const diff =
      teamId === f.team_h ? f.team_h_difficulty : f.team_a_difficulty;
    return sum + (diff ?? 3);
  }, 0);

  return Math.round((total / gwFixtures.length) * 10) / 10;
};

export const calculatePredictedPoints = (
  player: any,
  fixtureDifficulty: number
): number => {
  const safePlayer: FPLPlayerRaw = {
    id: player?.id ?? 0,
    web_name: player?.web_name ?? '',
    team: player?.team ?? 1,
    element_type: player?.element_type ?? 3,
    now_cost: player?.now_cost ?? 50,
    ...player,
  };
  const syntheticContext = buildXPContext(
    [
      { id: safePlayer.team, short_name: player?.team_short_name ?? 'TEA' },
      { id: -1, short_name: 'OPP' },
    ],
    [
      {
        event: 1,
        team_h: safePlayer.team,
        team_a: -1,
        team_h_difficulty: fixtureDifficulty || 3,
        team_a_difficulty: 3,
      },
    ],
    1
  );
  const result = calculatePlayerXP(safePlayer, 1, syntheticContext);
  return Math.round(result.xp * 10) / 10;
};

export const calculateCaptainScore = (
  player: any,
  predictedPoints: number
): number => {
  const p60 =
    typeof player?.p_60 === 'number'
      ? player.p_60
      : ((player?.chance_of_playing_next_round ?? 100) / 100) * 0.9;

  return calculateCaptaincyScore({
    playerId: player?.id ?? 0,
    gameweek: 1,
    xp: predictedPoints,
    isBlank: false,
    isDouble: false,
    fixtureCount: 1,
    effectiveDifficulty: player?.fixture_difficulty ?? 3,
    pPlay: player?.p_play ?? 0.9,
    p60,
    expectedMinutes: player?.expected_minutes ?? 80,
    xGPer90: player?.xg_per_90 ?? 0,
    xAPer90: player?.xa_per_90 ?? 0,
    xGIPer90: player?.xgi_per_90 ?? 0,
    breakdown: [],
  });
};

export const enrichPlayer = (
  player: any,
  teams: any[],
  fixtures: any[],
  gameweek: number,
  contextOverride?: XPContext
): EnrichedPlayer => {
  const context =
    contextOverride ??
    buildXPContext(
      teams as FPLTeamRaw[],
      fixtures as FPLFixtureRaw[],
      gameweek
    );
  const team = context.teamsById.get(player.team);
  const xpResult = calculatePlayerXP(player as FPLPlayerRaw, gameweek, context);
  const multiXP = calculateMultiHorizonXP(
    player as FPLPlayerRaw,
    gameweek,
    context,
    5
  );
  const predictedPoints = Math.round(xpResult.xp * 10) / 10;
  const captainScore = calculateCaptaincyScore(xpResult);

  return {
    ...player,
    team_short_name: team?.short_name || '',
    position: ['GK', 'DEF', 'MID', 'FWD'][player.element_type - 1] || 'MID',
    fixture_difficulty: xpResult.effectiveDifficulty || 3,
    predicted_points: predictedPoints,
    captain_score: captainScore,
    p_play: xpResult.pPlay,
    p_60: xpResult.p60,
    expected_minutes: xpResult.expectedMinutes,
    xg_per_90: xpResult.xGPer90,
    xa_per_90: xpResult.xAPer90,
    xgi_per_90: xpResult.xGIPer90,
    xp_5gw: multiXP.totalWeightedXP,
    is_dgw: xpResult.isDouble,
    is_bgw: xpResult.isBlank,
    xp_breakdown: xpResult.breakdown,
  };
};

export const useEnrichedPlayers = (
  players: any[],
  teams: any[],
  fixtures: any[],
  gameweek: number
) => {
  return useMemo(() => {
    if (!players?.length) return [];
    const context = buildXPContext(
      (teams || []) as FPLTeamRaw[],
      (fixtures || []) as FPLFixtureRaw[],
      gameweek
    );
    return players.map((player) =>
      enrichPlayer(player, teams, fixtures, gameweek, context)
    );
  }, [players, teams, fixtures, gameweek]);
};

function isUnavailablePlayer(player: any): boolean {
  const status = String(player?.status || 'a').toLowerCase();
  return status === 'i' || status === 's' || status === 'u';
}

function compareByAvailabilityThenXP(a: EnrichedPlayer, b: EnrichedPlayer): number {
  const unavailDiff = Number(isUnavailablePlayer(a)) - Number(isUnavailablePlayer(b));
  if (unavailDiff !== 0) return unavailDiff;

  const xpDiff = (b.predicted_points ?? 0) - (a.predicted_points ?? 0);
  if (Math.abs(xpDiff) > 0.001) return xpDiff;

  return (b.p_60 ?? 0.9) - (a.p_60 ?? 0.9);
}

function buildLineupForFormation(
  gks: EnrichedPlayer[],
  defs: EnrichedPlayer[],
  mids: EnrichedPlayer[],
  fwds: EnrichedPlayer[],
  formation: string
) {
  const [numDef, numMid, numFwd] = formation.split('-').map(Number);

  if (
    gks.length < 1 ||
    defs.length < numDef ||
    mids.length < numMid ||
    fwds.length < numFwd
  ) {
    return null;
  }

  const starting = [
    gks[0],
    ...defs.slice(0, numDef),
    ...mids.slice(0, numMid),
    ...fwds.slice(0, numFwd),
  ];

  // Bench slot 1 is strictly the backup GK; slots 2-4 strictly highest xP to lowest xP
  const outfieldBench = [
    ...defs.slice(numDef),
    ...mids.slice(numMid),
    ...fwds.slice(numFwd),
  ].sort((a, b) => {
    const xpDiff = (b.predicted_points ?? 0) - (a.predicted_points ?? 0);
    if (Math.abs(xpDiff) > 0.001) return xpDiff;
    return Number(isUnavailablePlayer(a)) - Number(isUnavailablePlayer(b));
  });

  const bench = [...(gks[1] ? [gks[1]] : []), ...outfieldBench];

  const totalXP = starting.reduce(
    (sum, p) => sum + (p?.predicted_points ?? 0),
    0
  );
  const unavailableCount = starting.reduce(
    (sum, p) => sum + (isUnavailablePlayer(p) ? 1 : 0),
    0
  );

  return { starting, bench, totalXP, unavailableCount, formation };
}

export const optimizeTeam = (
  players: EnrichedPlayer[],
  formation?: string
): {
  starting: EnrichedPlayer[];
  bench: EnrichedPlayer[];
  captain: EnrichedPlayer;
  viceCaptain: EnrichedPlayer;
  formation: string;
  totalStartingXP: number;
} => {
  const validPlayers = (players || []).filter(Boolean);

  const gks = validPlayers
    .filter((p) => p.position === 'GK')
    .sort(compareByAvailabilityThenXP);
  const defs = validPlayers
    .filter((p) => p.position === 'DEF')
    .sort(compareByAvailabilityThenXP);
  const mids = validPlayers
    .filter((p) => p.position === 'MID')
    .sort(compareByAvailabilityThenXP);
  const fwds = validPlayers
    .filter((p) => p.position === 'FWD')
    .sort(compareByAvailabilityThenXP);

  let bestLineup: {
    starting: EnrichedPlayer[];
    bench: EnrichedPlayer[];
    totalXP: number;
    unavailableCount: number;
    formation: string;
  } | null = null;

  const candidateFormations = formation ? [formation] : [...VALID_FORMATIONS];

  for (const fmt of candidateFormations) {
    const candidate = buildLineupForFormation(gks, defs, mids, fwds, fmt);
    if (!candidate) continue;

    if (
      !bestLineup ||
      candidate.unavailableCount < bestLineup.unavailableCount ||
      (candidate.unavailableCount === bestLineup.unavailableCount &&
        candidate.totalXP > bestLineup.totalXP)
    ) {
      bestLineup = candidate;
    }
  }

  if (!bestLineup) {
    const sorted = [...validPlayers].sort(compareByAvailabilityThenXP);
    bestLineup = {
      starting: sorted.slice(0, 11),
      bench: sorted.slice(11),
      totalXP: sorted
        .slice(0, 11)
        .reduce((sum, p) => sum + (p?.predicted_points ?? 0), 0),
      unavailableCount: 0,
      formation: '4-4-2',
    };
  }

  // Captain: highest-xP nailed starter (p_60 >= 0.70), falling back to highest xP starter overall.
  const healthyStarters = bestLineup.starting.filter((p) => !isUnavailablePlayer(p));
  const captainPool =
    healthyStarters.length > 0 ? healthyStarters : bestLineup.starting;
  const nailedStarters = captainPool.filter((p) => (p.p_60 ?? 0.9) >= 0.7);
  const effectiveCaptainPool =
    nailedStarters.length > 0 ? nailedStarters : captainPool;

  const sortCaptainCandidates = (a: EnrichedPlayer, b: EnrichedPlayer) => {
    const xpDiff = (b.predicted_points ?? 0) - (a.predicted_points ?? 0);
    if (Math.abs(xpDiff) > 0.05) return xpDiff;
    return (b.captain_score ?? 0) - (a.captain_score ?? 0);
  };

  const captainCandidate = [...effectiveCaptainPool].sort(sortCaptainCandidates)[0];
  const captainId = captainCandidate?.id;

  const remainingForVice = captainPool.filter((p) => p.id !== captainId);
  const vicePool =
    remainingForVice.length > 0
      ? remainingForVice
      : bestLineup.starting.filter((p) => p.id !== captainId);

  const viceCandidate = [...vicePool].sort((a, b) => {
    const xpDiff = (b.predicted_points ?? 0) - (a.predicted_points ?? 0);
    if (Math.abs(xpDiff) > 0.05) return xpDiff;
    const nailedDiff =
      Number((b.p_60 ?? 0.9) >= 0.7) - Number((a.p_60 ?? 0.9) >= 0.7);
    if (nailedDiff !== 0) return nailedDiff;
    return (b.captain_score ?? 0) - (a.captain_score ?? 0);
  })[0];
  const viceCaptainId = viceCandidate?.id;

  const starting = bestLineup.starting.map((p) => ({
    ...p,
    is_captain: p.id === captainId,
    is_vice_captain: p.id === viceCaptainId,
  }));

  const bench = bestLineup.bench.map((p) => ({
    ...p,
    is_captain: false,
    is_vice_captain: false,
  }));

  const captain = starting.find((p) => p.id === captainId) ?? starting[0];
  const viceCaptain =
    starting.find((p) => p.id === viceCaptainId) ?? starting[1] ?? captain;

  return {
    starting,
    bench,
    captain,
    viceCaptain,
    formation: bestLineup.formation,
    totalStartingXP: Math.round(bestLineup.totalXP * 10) / 10,
  };
};

export const calculateTeamRating = (players: EnrichedPlayer[]): number => {
  const validPlayers = (players || []).filter(Boolean);
  if (!validPlayers.length) return 0;

  const totalPredictedPoints = validPlayers.reduce(
    (sum, player) => sum + (player.predicted_points || 0),
    0
  );
  const captain =
    validPlayers.find((p) => p.is_captain) ??
    [...validPlayers].sort(
      (a, b) => (b.captain_score || 0) - (a.captain_score || 0)
    )[0];
  const totalWithCaptain = totalPredictedPoints + (captain?.predicted_points || 0);

  const eliteBenchmark = 65;
  return Math.min(100, Math.max(0, Math.round((totalWithCaptain / eliteBenchmark) * 100)));
};

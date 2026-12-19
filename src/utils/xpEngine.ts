export interface FPLPlayerRaw {
  id: number;
  web_name: string;
  team: number;
  element_type: number;
  now_cost: number;
  status?: string;
  chance_of_playing_next_round?: number | null;
  chance_of_playing_this_round?: number | null;
  minutes?: number;
  form?: string | number;
  total_points?: number;
  points_per_game?: string | number;
  goals_scored?: number;
  assists?: number;
  clean_sheets?: number;
  goals_conceded?: number;
  saves?: number;
  saves_per_90?: number | null;
  bonus?: number;
  bps?: number;
  influence?: string | number;
  creativity?: string | number;
  threat?: string | number;
  ict_index?: string | number;
  expected_goals?: string | number;
  expected_goals_per_90?: number | null;
  expected_assists?: string | number;
  expected_assists_per_90?: number | null;
  expected_goal_involvements?: string | number;
  expected_goal_involvements_per_90?: number | null;
  expected_goals_conceded?: string | number;
  expected_goals_conceded_per_90?: number | null;
  penalties_order?: number | null;
  corners_and_indirect_freekicks_order?: number | null;
  direct_freekicks_order?: number | null;
  defensive_contribution?: number;
  defensive_contribution_per_90?: number | null;
  starts?: number;
  selected_by_percent?: string | number;
  ep_next?: string | number | null;
  [key: string]: any;
}

export interface FPLTeamRaw {
  id: number;
  name?: string;
  short_name: string;
  strength?: number;
  strength_overall_home?: number;
  strength_overall_away?: number;
  strength_attack_home?: number;
  strength_attack_away?: number;
  strength_defence_home?: number;
  strength_defence_away?: number;
  [key: string]: any;
}

export interface FPLFixtureRaw {
  id?: number;
  event: number | null;
  team_h: number;
  team_a: number;
  team_h_difficulty?: number;
  team_a_difficulty?: number;
  finished?: boolean;
  started?: boolean;
  [key: string]: any;
}

export interface ElementSummaryHistoryEntry {
  round?: number;
  minutes: number;
  total_points?: number;
  expected_goals?: string | number;
  expected_assists?: string | number;
  expected_goals_conceded?: string | number;
  saves?: number;
  bonus?: number;
}

export interface PlayerSummaryCache {
  history?: ElementSummaryHistoryEntry[];
}

export interface LeagueAverageStrength {
  attackHome: number;
  attackAway: number;
  defenceHome: number;
  defenceAway: number;
}

export interface XPContext {
  currentGameweek: number;
  teamsById: Map<number, FPLTeamRaw>;
  fixturesByTeamAndGw: Map<string, FPLFixtureRaw[]>;
  teamCompletedGamesMap: Record<number, number>;
  leagueAvgStrength: LeagueAverageStrength;
  playerSummaries?: Record<number, PlayerSummaryCache>;
}

export interface MinutesModelResult {
  availabilityProb: number;
  pPlay: number;
  p60: number;
  expectedMinutes: number;
}

export interface MatchupMultiplierResult {
  attackMultiplier: number;
  defenceMultiplier: number;
}

export interface FixtureXPBreakdown {
  fixtureId?: number;
  opponentId: number;
  opponentShortName: string;
  isHome: boolean;
  difficulty: number;
  attackMultiplier: number;
  defenceMultiplier: number;
  expectedGC: number;
  pCS: number;
  appearanceXP: number;
  attackingXP: number;
  setPieceXP: number;
  cleanSheetXP: number;
  goalsConcededPenalty: number;
  savesXP: number;
  defconXP?: number;
  bonusXP: number;
  totalXP: number;
}

export interface PlayerXPResult {
  playerId: number;
  gameweek: number;
  xp: number;
  isBlank: boolean;
  isDouble: boolean;
  fixtureCount: number;
  effectiveDifficulty: number;
  pPlay: number;
  p60: number;
  expectedMinutes: number;
  xGPer90: number;
  xAPer90: number;
  xGIPer90: number;
  breakdown: FixtureXPBreakdown[];
}

export interface MultiHorizonXPResult {
  playerId: number;
  startGameweek: number;
  horizon: number;
  totalWeightedXP: number;
  totalRawXP: number;
  perGameweek: PlayerXPResult[];
  dgwGameweeks: number[];
  bgwGameweeks: number[];
  hasDGW: boolean;
  hasBGW: boolean;
}

export const HORIZON_DECAY = [1.0, 0.95, 0.9, 0.85, 0.8] as const;

export const GOAL_POINTS: Record<number, number> = {
  1: 10,
  2: 6,
  3: 5,
  4: 4,
};

export const ASSIST_POINTS = 3;

export const CLEAN_SHEET_POINTS: Record<number, number> = {
  1: 4,
  2: 4,
  3: 1,
  4: 0,
};

export const POSITION_PRIORS: Record<
  number,
  { xG: number; xA: number; formBase: number }
> = {
  1: { xG: 0.0, xA: 0.01, formBase: 3.2 },
  2: { xG: 0.06, xA: 0.08, formBase: 3.4 },
  3: { xG: 0.22, xA: 0.18, formBase: 4.0 },
  4: { xG: 0.4, xA: 0.12, formBase: 4.2 },
};

export const SHRINKAGE_MINUTES = 270;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseNum(value: unknown, fallback = 0): number {
  const parsed = parseOptionalNumber(value);
  return parsed === null ? fallback : parsed;
}

function averagePositive(values: (number | undefined)[], fallback: number): number {
  const valid = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
  );
  if (!valid.length) return fallback;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

export function buildXPContext(
  teams: FPLTeamRaw[],
  fixtures: FPLFixtureRaw[],
  currentGameweek: number,
  playerSummaries?: Record<number, PlayerSummaryCache>
): XPContext {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeFixtures = Array.isArray(fixtures) ? fixtures : [];
  const teamsById = new Map<number, FPLTeamRaw>();
  safeTeams.forEach((team) => {
    teamsById.set(team.id, team);
  });

  const fixturesByTeamAndGw = new Map<string, FPLFixtureRaw[]>();
  const finishedCounts: Record<number, number> = {};

  safeFixtures.forEach((fixture) => {
    if (fixture.event !== null && fixture.event !== undefined) {
      const homeKey = `${fixture.team_h}:${fixture.event}`;
      const awayKey = `${fixture.team_a}:${fixture.event}`;

      const homeList = fixturesByTeamAndGw.get(homeKey);
      if (homeList) homeList.push(fixture);
      else fixturesByTeamAndGw.set(homeKey, [fixture]);

      const awayList = fixturesByTeamAndGw.get(awayKey);
      if (awayList) awayList.push(fixture);
      else fixturesByTeamAndGw.set(awayKey, [fixture]);
    }

    if (fixture.finished) {
      finishedCounts[fixture.team_h] = (finishedCounts[fixture.team_h] || 0) + 1;
      finishedCounts[fixture.team_a] = (finishedCounts[fixture.team_a] || 0) + 1;
    }
  });

  const fallbackCompletedGames = Math.max(1, currentGameweek - 1);
  const teamCompletedGamesMap: Record<number, number> = {};
  safeTeams.forEach((team) => {
    const count = finishedCounts[team.id] ?? 0;
    teamCompletedGamesMap[team.id] = count > 0 ? count : fallbackCompletedGames;
  });

  const leagueAvgStrength: LeagueAverageStrength = {
    attackHome: averagePositive(
      safeTeams.map((t) => t.strength_attack_home),
      1150
    ),
    attackAway: averagePositive(
      safeTeams.map((t) => t.strength_attack_away),
      1150
    ),
    defenceHome: averagePositive(
      safeTeams.map((t) => t.strength_defence_home),
      1150
    ),
    defenceAway: averagePositive(
      safeTeams.map((t) => t.strength_defence_away),
      1150
    ),
  };

  return {
    currentGameweek: Math.max(1, currentGameweek || 1),
    teamsById,
    fixturesByTeamAndGw,
    teamCompletedGamesMap,
    leagueAvgStrength,
    playerSummaries,
  };
}

export function calculateMinutesModel(
  player: FPLPlayerRaw,
  targetGw: number,
  context: XPContext
): MinutesModelResult {
  const status = String(player.status || 'a').toLowerCase();
  const gwDelta = targetGw - context.currentGameweek;
  const rawChance =
    player.chance_of_playing_next_round !== undefined
      ? player.chance_of_playing_next_round
      : player.chance_of_playing_this_round;

  let availabilityProb = 1;
  if (status !== 'a' && status !== 'd') {
    if (gwDelta <= 0) {
      availabilityProb = 0;
    } else if (status === 'u' || status === 'n') {
      availabilityProb = 0;
    } else {
      availabilityProb =
        rawChance !== null && rawChance !== undefined
          ? clamp(rawChance / 100, 0, 1)
          : 0;
    }
  } else {
    const chance =
      rawChance !== null && rawChance !== undefined
        ? rawChance
        : status === 'a'
          ? 100
          : 50;
    availabilityProb = clamp(chance / 100, 0, 1);

    if (gwDelta >= 1 && status === 'd' && availabilityProb >= 0.5) {
      availabilityProb = Math.min(0.95, availabilityProb + gwDelta * 0.08);
    }
  }

  if (availabilityProb === 0) {
    return {
      availabilityProb: 0,
      pPlay: 0,
      p60: 0,
      expectedMinutes: 0,
    };
  }

  const summaryHistory = context.playerSummaries?.[player.id]?.history;
  let basePlay: number;
  let base60: number;
  let avgMins: number;

  if (summaryHistory && summaryHistory.length > 0) {
    const recent = [...summaryHistory]
      .sort((a, b) => (b.round ?? 0) - (a.round ?? 0))
      .slice(0, 5);
    const n = recent.length;
    const played = recent.filter((m) => (m.minutes || 0) > 0).length;
    const over60 = recent.filter((m) => (m.minutes || 0) >= 60).length;
    const totalRecentMins = recent.reduce((sum, m) => sum + (m.minutes || 0), 0);

    basePlay = clamp(played / n, 0, 0.98);
    base60 = clamp(over60 / n, 0, 0.95);
    avgMins = clamp(totalRecentMins / n, 0, 90);
  } else {
    const seasonMinutes = Math.max(0, parseNum(player.minutes, 0));
    const teamGames = Math.max(
      1,
      context.teamCompletedGamesMap[player.team] ?? Math.max(1, context.currentGameweek - 1)
    );
    const avgMinsPerGame = clamp(seasonMinutes / teamGames, 0, 90);

    if (seasonMinutes <= 0) {
      basePlay = 0.05;
      base60 = 0.02;
      avgMins = 5;
    } else {
      const starts = Math.max(0, parseNum(player.starts, 0));
      const formVal = parseNum(player.form, 0);
      // Newly transferred starters shouldn't be crushed by pre-arrival team games
      const recentStartAvg =
        starts > 0 && starts < teamGames && seasonMinutes / starts >= 70 && formVal >= 3.5
          ? clamp(seasonMinutes / starts, 0, 90)
          : avgMinsPerGame;
      const effectiveAvgMins = Math.max(avgMinsPerGame, recentStartAvg * 0.85);

      if (effectiveAvgMins >= 82) {
        basePlay = 0.96;
        base60 = 0.92;
        avgMins = effectiveAvgMins;
      } else {
        const minsRatio = clamp(effectiveAvgMins / 85, 0, 1);
        basePlay = clamp(0.22 + 0.74 * Math.pow(minsRatio, 0.55), 0.15, 0.96);
        base60 = clamp(Math.pow(minsRatio, 0.92) * 0.92, 0.04, 0.92);
        avgMins = effectiveAvgMins;
      }
    }
  }

  const pPlay = clamp(availabilityProb * basePlay, 0, 1);
  const p60 = clamp(Math.min(pPlay, availabilityProb * base60), 0, 1);
  const expectedMinutes = clamp(availabilityProb * avgMins, 0, 90);

  return {
    availabilityProb: round2(availabilityProb),
    pPlay: round2(pPlay),
    p60: round2(p60),
    expectedMinutes: round2(expectedMinutes),
  };
}

export function calculateMatchupMultipliers(
  team: FPLTeamRaw | undefined,
  opponent: FPLTeamRaw | undefined,
  isHome: boolean,
  leagueAvg: LeagueAverageStrength
): MatchupMultiplierResult {
  const teamAtk =
    (isHome ? team?.strength_attack_home : team?.strength_attack_away) ||
    (isHome ? leagueAvg.attackHome : leagueAvg.attackAway);
  const oppDef =
    (isHome ? opponent?.strength_defence_away : opponent?.strength_defence_home) ||
    (isHome ? leagueAvg.defenceAway : leagueAvg.defenceHome);

  const avgAtk = isHome ? leagueAvg.attackHome : leagueAvg.attackAway;
  const avgDef = isHome ? leagueAvg.defenceAway : leagueAvg.defenceHome;
  const venueBoost = isHome ? 1.03 : 0.97;

  const attackMultiplier = clamp(
    (teamAtk / avgAtk) * (avgDef / oppDef) * venueBoost,
    0.7,
    1.45
  );

  const teamDef =
    (isHome ? team?.strength_defence_home : team?.strength_defence_away) ||
    (isHome ? leagueAvg.defenceHome : leagueAvg.defenceAway);
  const oppAtk =
    (isHome ? opponent?.strength_attack_away : opponent?.strength_attack_home) ||
    (isHome ? leagueAvg.attackAway : leagueAvg.attackHome);

  const avgTeamDef = isHome ? leagueAvg.defenceHome : leagueAvg.defenceAway;
  const avgOppAtk = isHome ? leagueAvg.attackAway : leagueAvg.attackHome;
  const venueDefFactor = isHome ? 0.95 : 1.05;

  const defenceMultiplier = clamp(
    (oppAtk / avgOppAtk) * (avgTeamDef / teamDef) * venueDefFactor,
    0.65,
    1.55
  );

  return {
    attackMultiplier: round2(attackMultiplier),
    defenceMultiplier: round2(defenceMultiplier),
  };
}

function resolveRawPer90Attacking(player: FPLPlayerRaw, minutes: number) {
  const pos = player.element_type;
  const prior = POSITION_PRIORS[pos] ?? POSITION_PRIORS[3];

  const directXG90 = parseOptionalNumber(player.expected_goals_per_90);
  const totalXG = parseOptionalNumber(player.expected_goals);
  const threat = parseOptionalNumber(player.threat);

  let rawXG90 = prior.xG;
  if (minutes > 0) {
    if (directXG90 !== null) {
      rawXG90 = Math.max(0, directXG90);
    } else if (totalXG !== null) {
      rawXG90 = Math.max(0, (totalXG / minutes) * 90);
    } else if (threat !== null) {
      rawXG90 = Math.max(0, ((threat / 200) / minutes) * 90);
    }
  }

  const directXA90 = parseOptionalNumber(player.expected_assists_per_90);
  const totalXA = parseOptionalNumber(player.expected_assists);
  const creativity = parseOptionalNumber(player.creativity);

  let rawXA90 = prior.xA;
  if (minutes > 0) {
    if (directXA90 !== null) {
      rawXA90 = Math.max(0, directXA90);
    } else if (totalXA !== null) {
      rawXA90 = Math.max(0, (totalXA / minutes) * 90);
    } else if (creativity !== null) {
      rawXA90 = Math.max(0, ((creativity / 200) / minutes) * 90);
    }
  }

  const weight = minutes > 0 ? minutes / (minutes + SHRINKAGE_MINUTES) : 0;
  const shrunkXG90 = weight * rawXG90 + (1 - weight) * prior.xG;
  const shrunkXA90 = weight * rawXA90 + (1 - weight) * prior.xA;

  const form = parseNum(player.form, prior.formBase);
  const ict = parseNum(player.ict_index, 0);
  const gamesPlayed = Math.max(1, minutes / 90);
  const ictPerGame = minutes > 0 ? ict / gamesPlayed : 0;
  const formDelta = clamp((form - prior.formBase) * 0.025, -0.1, 0.14);
  const ictDelta = clamp((ictPerGame - 5) * 0.008, -0.04, 0.08);
  const rawMomentum = clamp(1 + formDelta + ictDelta, 0.88, 1.18);
  const momentum = 1 + (rawMomentum - 1) * weight;

  const blendedXG90 = shrunkXG90 * momentum;
  const blendedXA90 = shrunkXA90 * momentum;

  return {
    weight,
    xGPer90: round2(blendedXG90),
    xAPer90: round2(blendedXA90),
    xGIPer90: round2(blendedXG90 + blendedXA90),
  };
}

/**
 * Smooth Poisson expectation of the -1pt per 2 goals conceded penalty:
 * E[floor(X/2)] = lambda/2 - (1 - exp(-2*lambda))/4 for X ~ Poisson(lambda), multiplied by -1.
 */
export function expectedGoalsConcededPenalty(lambda: number): number {
  if (!Number.isFinite(lambda) || lambda <= 0) return 0;
  return -(lambda / 2 - (1 - Math.exp(-2 * lambda)) / 4);
}

export function calculatePlayerXP(
  player: FPLPlayerRaw,
  targetGw: number,
  context: XPContext
): PlayerXPResult {
  const pos = GOAL_POINTS[player.element_type] ? player.element_type : 3;
  const minutes = Math.max(0, parseNum(player.minutes, 0));
  const minutesModel = calculateMinutesModel(player, targetGw, context);
  const attacking = resolveRawPer90Attacking(player, minutes);

  const gwFixtures =
    context.fixturesByTeamAndGw.get(`${player.team}:${targetGw}`) ?? [];

  if (gwFixtures.length === 0) {
    return {
      playerId: player.id,
      gameweek: targetGw,
      xp: 0,
      isBlank: true,
      isDouble: false,
      fixtureCount: 0,
      effectiveDifficulty: 0,
      pPlay: minutesModel.pPlay,
      p60: minutesModel.p60,
      expectedMinutes: minutesModel.expectedMinutes,
      xGPer90: attacking.xGPer90,
      xAPer90: attacking.xAPer90,
      xGIPer90: attacking.xGIPer90,
      breakdown: [],
    };
  }

  const team = context.teamsById.get(player.team);
  const rawXGC90 = parseNum(
    player.expected_goals_conceded_per_90,
    minutes > 0 ? (parseNum(player.expected_goals_conceded, 0) / minutes) * 90 : 1.35
  );
  const shrunkXGC90 = attacking.weight * rawXGC90 + (1 - attacking.weight) * 1.35;

  const rawSaves90 = parseNum(
    player.saves_per_90,
    minutes > 0 ? (parseNum(player.saves, 0) / minutes) * 90 : 2.6
  );
  const shrunkSaves90 = attacking.weight * rawSaves90 + (1 - attacking.weight) * 2.6;

  const gamesPlayed = Math.max(1, minutes / 90);
  const bonusPerGame = (parseNum(player.bonus, 0) / gamesPlayed) * attacking.weight;

  // 2025/26 Defensive Contribution (DEFCON): 10+ (DEF) / 12+ (MID) earns +2 pts
  const rawDefcon90 = parseNum(
    player.defensive_contribution_per_90,
    minutes > 0 ? (parseNum(player.defensive_contribution, 0) / minutes) * 90 : 0
  );
  const defconThreshold = pos === 2 ? 10 : pos === 3 ? 12 : 0;
  const shrunkDefcon90 = Math.max(0, rawDefcon90) * attacking.weight;
  const pDefcon =
    defconThreshold > 0 && shrunkDefcon90 > 0
      ? clamp(Math.pow(shrunkDefcon90 / defconThreshold, 2) * 0.45, 0, 0.72)
      : 0;

  const penBonus =
    player.penalties_order === 1 ? 0.55 : player.penalties_order === 2 ? 0.1 : 0;
  const cornerBonus =
    player.corners_and_indirect_freekicks_order === 1 ? 0.15 : 0;
  const dfkBonus = player.direct_freekicks_order === 1 ? 0.15 : 0;
  const rawSetPiece = penBonus + Math.min(0.25, cornerBonus + dfkBonus);

  const breakdown: FixtureXPBreakdown[] = gwFixtures.map((fixture) => {
    const isHome = fixture.team_h === player.team;
    const opponentId = isHome ? fixture.team_a : fixture.team_h;
    const opponent = context.teamsById.get(opponentId);
    const difficulty =
      (isHome ? fixture.team_h_difficulty : fixture.team_a_difficulty) ?? 3;

    const { attackMultiplier, defenceMultiplier } = calculateMatchupMultipliers(
      team,
      opponent,
      isHome,
      context.leagueAvgStrength
    );

    if (minutesModel.pPlay === 0) {
      return {
        fixtureId: fixture.id,
        opponentId,
        opponentShortName: opponent?.short_name ?? '—',
        isHome,
        difficulty,
        attackMultiplier,
        defenceMultiplier,
        expectedGC: 0,
        pCS: 0,
        appearanceXP: 0,
        attackingXP: 0,
        setPieceXP: 0,
        cleanSheetXP: 0,
        goalsConcededPenalty: 0,
        savesXP: 0,
        bonusXP: 0,
        totalXP: 0,
      };
    }

    const appearanceXP = minutesModel.pPlay * 1 + minutesModel.p60 * 1;
    const attackingXP =
      (attacking.xGPer90 * GOAL_POINTS[pos] + attacking.xAPer90 * ASSIST_POINTS) *
      (minutesModel.expectedMinutes / 90) *
      attackMultiplier;
    const setPieceXP = rawSetPiece * minutesModel.pPlay;

    const expectedGC = clamp(shrunkXGC90 * defenceMultiplier, 0.35, 3.4);
    const pCS = Math.exp(-expectedGC);
    const cleanSheetXP = pCS * minutesModel.p60 * CLEAN_SHEET_POINTS[pos];
    const goalsConcededPenalty =
      pos === 1 || pos === 2
        ? expectedGoalsConcededPenalty(expectedGC) * minutesModel.p60
        : 0;
    const savesXP =
      pos === 1
        ? (shrunkSaves90 / 3) * 1.0 * (minutesModel.expectedMinutes / 90)
        : 0;
    const defconXP = pDefcon * 2 * minutesModel.p60;
    const bonusXP = clamp(bonusPerGame, 0, 1.5) * minutesModel.p60;

    const totalXP = Math.max(
      0,
      appearanceXP +
        attackingXP +
        setPieceXP +
        cleanSheetXP +
        goalsConcededPenalty +
        savesXP +
        defconXP +
        bonusXP
    );

    return {
      fixtureId: fixture.id,
      opponentId,
      opponentShortName: opponent?.short_name ?? '—',
      isHome,
      difficulty,
      attackMultiplier,
      defenceMultiplier,
      expectedGC: round2(expectedGC),
      pCS: round2(pCS),
      appearanceXP: round2(appearanceXP),
      attackingXP: round2(attackingXP),
      setPieceXP: round2(setPieceXP),
      cleanSheetXP: round2(cleanSheetXP),
      goalsConcededPenalty: round2(goalsConcededPenalty),
      savesXP: round2(savesXP),
      defconXP: round2(defconXP),
      bonusXP: round2(bonusXP),
      totalXP: round2(totalXP),
    };
  });

  const totalXP = round2(breakdown.reduce((sum, item) => sum + item.totalXP, 0));
  const avgDifficulty =
    breakdown.reduce((sum, item) => sum + item.difficulty, 0) / breakdown.length;

  return {
    playerId: player.id,
    gameweek: targetGw,
    xp: totalXP,
    isBlank: false,
    isDouble: gwFixtures.length > 1,
    fixtureCount: gwFixtures.length,
    effectiveDifficulty: Math.round(avgDifficulty * 10) / 10,
    pPlay: minutesModel.pPlay,
    p60: minutesModel.p60,
    expectedMinutes: minutesModel.expectedMinutes,
    xGPer90: attacking.xGPer90,
    xAPer90: attacking.xAPer90,
    xGIPer90: attacking.xGIPer90,
    breakdown,
  };
}

export function calculateMultiHorizonXP(
  player: FPLPlayerRaw,
  startGw: number,
  context: XPContext,
  horizon = 5,
  decay: readonly number[] = HORIZON_DECAY
): MultiHorizonXPResult {
  const perGameweek: PlayerXPResult[] = [];
  const dgwGameweeks: number[] = [];
  const bgwGameweeks: number[] = [];

  let totalWeightedXP = 0;
  let totalRawXP = 0;

  for (let i = 0; i < horizon; i++) {
    const gw = startGw + i;
    const gwResult = calculatePlayerXP(player, gw, context);
    const weight = decay[i] ?? decay[decay.length - 1] ?? 0.8;

    perGameweek.push(gwResult);
    totalRawXP += gwResult.xp;
    totalWeightedXP += gwResult.xp * weight;

    if (gwResult.isDouble) dgwGameweeks.push(gw);
    if (gwResult.isBlank) bgwGameweeks.push(gw);
  }

  return {
    playerId: player.id,
    startGameweek: startGw,
    horizon,
    totalWeightedXP: round2(totalWeightedXP),
    totalRawXP: round2(totalRawXP),
    perGameweek,
    dgwGameweeks,
    bgwGameweeks,
    hasDGW: dgwGameweeks.length > 0,
    hasBGW: bgwGameweeks.length > 0,
  };
}

export function calculateCaptaincyScore(xpResult: PlayerXPResult): number {
  if (xpResult.xp <= 0) return 0;
  if (xpResult.p60 >= 0.7) return round2(xpResult.xp);
  const reliabilityFactor = 0.8 + 0.2 * (xpResult.p60 / 0.7);
  return round2(xpResult.xp * reliabilityFactor);
}

export interface NextOpponentInfo {
  label: string;
  fdr: number;
  isBlank: boolean;
  isDouble: boolean;
}

export function formatNextOpponent(
  playerTeamId: number,
  targetGw: number,
  context: XPContext
): NextOpponentInfo {
  const gwFixtures =
    context.fixturesByTeamAndGw.get(`${playerTeamId}:${targetGw}`) ?? [];

  if (gwFixtures.length === 0) {
    return {
      label: 'BGW',
      fdr: 0,
      isBlank: true,
      isDouble: false,
    };
  }

  if (gwFixtures.length === 1) {
    const fixture = gwFixtures[0];
    const isHome = fixture.team_h === playerTeamId;
    const oppId = isHome ? fixture.team_a : fixture.team_h;
    const oppShort = context.teamsById.get(oppId)?.short_name ?? '—';
    const fdr =
      (isHome ? fixture.team_h_difficulty : fixture.team_a_difficulty) ?? 3;

    return {
      label: `${oppShort} (${isHome ? 'H' : 'A'})`,
      fdr,
      isBlank: false,
      isDouble: false,
    };
  }

  const oppShorts: string[] = [];
  let totalFdr = 0;

  for (const fixture of gwFixtures) {
    const isHome = fixture.team_h === playerTeamId;
    const oppId = isHome ? fixture.team_a : fixture.team_h;
    const oppShort = context.teamsById.get(oppId)?.short_name ?? '—';
    oppShorts.push(oppShort);
    totalFdr +=
      (isHome ? fixture.team_h_difficulty : fixture.team_a_difficulty) ?? 3;
  }

  return {
    label: oppShorts.slice(0, 2).join(' / '),
    fdr: Math.round(totalFdr / gwFixtures.length),
    isBlank: false,
    isDouble: true,
  };
}

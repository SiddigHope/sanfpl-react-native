import type { FPLFixtureRaw, FPLPlayerRaw, FPLTeamRaw } from './xpEngine';

export type FdrLevel = 1 | 2 | 3 | 4 | 5;
export type TickerDifficultyMode = 'overall' | 'attack' | 'defence';
export type TickerHorizon = 3 | 6 | 10;

export interface TickerFixtureItem {
  fixtureId?: number;
  opponentId: number;
  opponentShortName: string;
  isHome: boolean;
  overallFdr: FdrLevel;
  attackFdr: FdrLevel;
  defenceFdr: FdrLevel;
  activeFdr: FdrLevel;
}

export interface TickerGwCell {
  event: number;
  fixtures: TickerFixtureItem[];
  isBlank: boolean;
  isDouble: boolean;
  cellDifficulty: number;
}

export interface ClubTickerRow {
  teamId: number;
  teamCode?: number;
  shortName: string;
  name: string;
  cells: TickerGwCell[];
  averageDifficulty: number;
  activeFixtureCount: number;
  dgwCount: number;
  bgwCount: number;
  ownedPlayerCount: number;
}

export interface FixtureTickerMatrix {
  startGw: number;
  gameweeks: number[];
  rows: ClubTickerRow[];
}

export interface SquadPickLike {
  element: number;
}

function clampFdr(value: number | undefined | null): FdrLevel {
  const rounded = Math.round(Number(value ?? 3) || 3);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

export function buildOwnedTeamCounts(
  picks: SquadPickLike[] | null | undefined,
  players: FPLPlayerRaw[] | null | undefined
): Map<number, number> {
  const counts = new Map<number, number>();
  if (!Array.isArray(picks) || !Array.isArray(players)) return counts;

  const teamByPlayerId = new Map<number, number>();
  for (const player of players) {
    teamByPlayerId.set(player.id, player.team);
  }

  for (const pick of picks) {
    const teamId = teamByPlayerId.get(pick.element);
    if (typeof teamId === 'number') {
      counts.set(teamId, (counts.get(teamId) ?? 0) + 1);
    }
  }

  return counts;
}

export function computeStrengthFdr(
  value: number | undefined | null,
  min: number,
  max: number,
  fallbackFdr: number
): FdrLevel {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || max - min < 10) {
    return clampFdr(fallbackFdr);
  }

  const ratio = Math.max(0, Math.min(1, (numericValue - min) / (max - min)));
  if (ratio < 0.16) return 1;
  if (ratio < 0.38) return 2;
  if (ratio < 0.62) return 3;
  if (ratio < 0.84) return 4;
  return 5;
}

interface StrengthRange {
  min: number;
  max: number;
}

function computeStrengthRanges(teams: FPLTeamRaw[]): {
  attackRange: StrengthRange;
  defenceRange: StrengthRange;
} {
  const attackValues: number[] = [];
  const defenceValues: number[] = [];

  for (const team of teams) {
    if (typeof team.strength_attack_home === 'number') {
      attackValues.push(team.strength_attack_home);
    }
    if (typeof team.strength_attack_away === 'number') {
      attackValues.push(team.strength_attack_away);
    }
    if (typeof team.strength_defence_home === 'number') {
      defenceValues.push(team.strength_defence_home);
    }
    if (typeof team.strength_defence_away === 'number') {
      defenceValues.push(team.strength_defence_away);
    }
  }

  const getRange = (values: number[]): StrengthRange => {
    if (values.length === 0) return { min: 0, max: 0 };
    return {
      min: Math.min(...values),
      max: Math.max(...values),
    };
  };

  return {
    attackRange: getRange(attackValues),
    defenceRange: getRange(defenceValues),
  };
}

interface FinishedTeamRates {
  attackByTeam: Map<number, number>;
  defenceByTeam: Map<number, number>;
  attackRange: StrengthRange;
  defenceRange: StrengthRange;
}

function computeFinishedTeamRates(
  teams: FPLTeamRaw[],
  fixtures: FPLFixtureRaw[]
): FinishedTeamRates {
  const stats = new Map<number, { mp: number; gf: number; ga: number }>();
  for (const team of teams) {
    stats.set(team.id, { mp: 0, gf: 0, ga: 0 });
  }

  let finishedCount = 0;
  for (const f of fixtures) {
    if (f.finished !== true) continue;
    const hs = Number((f as any).team_h_score);
    const as = Number((f as any).team_a_score);
    if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;

    finishedCount += 1;
    const h = stats.get(f.team_h);
    const a = stats.get(f.team_a);
    if (h) {
      h.mp += 1;
      h.gf += hs;
      h.ga += as;
    }
    if (a) {
      a.mp += 1;
      a.gf += as;
      a.ga += hs;
    }
  }

  const attackByTeam = new Map<number, number>();
  const defenceByTeam = new Map<number, number>();

  if (finishedCount === 0) {
    return {
      attackByTeam,
      defenceByTeam,
      attackRange: { min: 0, max: 0 },
      defenceRange: { min: 0, max: 0 },
    };
  }

  const atkVals: number[] = [];
  const defVals: number[] = [];

  for (const [teamId, s] of stats.entries()) {
    if (s.mp <= 0) continue;
    const gfPerMatch = s.gf / s.mp;
    const defenceSolidity = -(s.ga / s.mp); // Higher (closer to 0) = tougher defense
    attackByTeam.set(teamId, gfPerMatch);
    defenceByTeam.set(teamId, defenceSolidity);
    atkVals.push(gfPerMatch);
    defVals.push(defenceSolidity);
  }

  return {
    attackByTeam,
    defenceByTeam,
    attackRange:
      atkVals.length > 0
        ? { min: Math.min(...atkVals), max: Math.max(...atkVals) }
        : { min: 0, max: 0 },
    defenceRange:
      defVals.length > 0
        ? { min: Math.min(...defVals), max: Math.max(...defVals) }
        : { min: 0, max: 0 },
  };
}

function computeDerivedFdr(
  value: number | undefined,
  range: StrengthRange,
  isHome: boolean,
  fallbackFdr: FdrLevel
): FdrLevel {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    range.max - range.min < 0.05
  ) {
    return fallbackFdr;
  }
  const ratio = Math.max(0, Math.min(1, (value - range.min) / (range.max - range.min)));
  const venueOffset = isHome ? -0.35 : 0.35;
  const raw = 1 + ratio * 4 + venueOffset;
  return clampFdr(raw);
}

export function buildFixtureTickerMatrix(
  teams: FPLTeamRaw[] | null | undefined,
  fixtures: FPLFixtureRaw[] | null | undefined,
  startGw: number,
  horizon: TickerHorizon,
  mode: TickerDifficultyMode,
  ownedTeamCounts?: Map<number, number>
): FixtureTickerMatrix {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeFixtures = Array.isArray(fixtures) ? fixtures : [];
  const safeStartGw = Math.max(1, Math.min(38, Math.round(startGw || 1)));
  const endGw = Math.min(38, safeStartGw + horizon - 1);

  const gameweeks: number[] = [];
  for (let gw = safeStartGw; gw <= endGw; gw++) {
    gameweeks.push(gw);
  }

  const teamsById = new Map<number, FPLTeamRaw>();
  for (const team of safeTeams) {
    teamsById.set(team.id, team);
  }

  const fixturesByTeamAndGw = new Map<string, FPLFixtureRaw[]>();
  const gwSet = new Set<number>(gameweeks);
  for (const fixture of safeFixtures) {
    if (fixture.event == null || !gwSet.has(fixture.event)) continue;

    const homeKey = `${fixture.team_h}:${fixture.event}`;
    const awayKey = `${fixture.team_a}:${fixture.event}`;

    const homeList = fixturesByTeamAndGw.get(homeKey);
    if (homeList) homeList.push(fixture);
    else fixturesByTeamAndGw.set(homeKey, [fixture]);

    const awayList = fixturesByTeamAndGw.get(awayKey);
    if (awayList) awayList.push(fixture);
    else fixturesByTeamAndGw.set(awayKey, [fixture]);
  }

  const { attackRange, defenceRange } = computeStrengthRanges(safeTeams);
  const useDerivedAttack = attackRange.max - attackRange.min < 10;
  const useDerivedDefence = defenceRange.max - defenceRange.min < 10;
  const derivedRates =
    useDerivedAttack || useDerivedDefence
      ? computeFinishedTeamRates(safeTeams, safeFixtures)
      : null;

  const rows: ClubTickerRow[] = safeTeams.map((team) => {
    let totalDifficulty = 0;
    let activeFixtureCount = 0;
    let dgwCount = 0;
    let bgwCount = 0;

    const cells: TickerGwCell[] = gameweeks.map((gw) => {
      const gwFixtures = fixturesByTeamAndGw.get(`${team.id}:${gw}`) ?? [];
      if (gwFixtures.length === 0) {
        bgwCount += 1;
        totalDifficulty += 5;
        return {
          event: gw,
          fixtures: [],
          isBlank: true,
          isDouble: false,
          cellDifficulty: 5,
        };
      }

      const items: TickerFixtureItem[] = gwFixtures.map((fixture) => {
        const isHome = fixture.team_h === team.id;
        const opponentId = isHome ? fixture.team_a : fixture.team_h;
        const opponent = teamsById.get(opponentId);
        const overallFdr = clampFdr(
          isHome ? fixture.team_h_difficulty : fixture.team_a_difficulty
        );

        // When our team plays Home, opponent plays Away (and vice-versa).
        const oppDefenseStrength = isHome
          ? opponent?.strength_defence_away
          : opponent?.strength_defence_home;
        const oppAttackStrength = isHome
          ? opponent?.strength_attack_away
          : opponent?.strength_attack_home;

        const attackFdr =
          useDerivedDefence && derivedRates
            ? computeDerivedFdr(
                derivedRates.defenceByTeam.get(opponentId),
                derivedRates.defenceRange,
                isHome,
                overallFdr
              )
            : computeStrengthFdr(
                oppDefenseStrength,
                defenceRange.min,
                defenceRange.max,
                overallFdr
              );

        const defenceFdr =
          useDerivedAttack && derivedRates
            ? computeDerivedFdr(
                derivedRates.attackByTeam.get(opponentId),
                derivedRates.attackRange,
                isHome,
                overallFdr
              )
            : computeStrengthFdr(
                oppAttackStrength,
                attackRange.min,
                attackRange.max,
                overallFdr
              );

        const activeFdr =
          mode === 'attack'
            ? attackFdr
            : mode === 'defence'
              ? defenceFdr
              : overallFdr;

        return {
          fixtureId: fixture.id,
          opponentId,
          opponentShortName: opponent?.short_name ?? '—',
          isHome,
          overallFdr,
          attackFdr,
          defenceFdr,
          activeFdr,
        };
      });

      activeFixtureCount += items.length;
      const isDouble = items.length > 1;
      if (isDouble) dgwCount += 1;

      const meanFdr =
        items.reduce((sum, item) => sum + item.activeFdr, 0) / items.length;
      const cellDifficulty = isDouble ? Math.max(1, meanFdr - 0.5) : meanFdr;
      totalDifficulty += cellDifficulty;

      return {
        event: gw,
        fixtures: items,
        isBlank: false,
        isDouble,
        cellDifficulty,
      };
    });

    const divisor = Math.max(1, gameweeks.length);
    const averageDifficulty = Math.round((totalDifficulty / divisor) * 100) / 100;

    return {
      teamId: team.id,
      teamCode: team.code,
      shortName: team.short_name,
      name: team.name ?? team.short_name,
      cells,
      averageDifficulty,
      activeFixtureCount,
      dgwCount,
      bgwCount,
      ownedPlayerCount: ownedTeamCounts?.get(team.id) ?? 0,
    };
  });

  rows.sort((a, b) => {
    if (Math.abs(a.averageDifficulty - b.averageDifficulty) > 0.001) {
      return a.averageDifficulty - b.averageDifficulty;
    }
    if (b.activeFixtureCount !== a.activeFixtureCount) {
      return b.activeFixtureCount - a.activeFixtureCount;
    }
    return a.shortName.localeCompare(b.shortName);
  });

  return {
    startGw: safeStartGw,
    gameweeks,
    rows,
  };
}

import type { TranslationKey } from '../i18n/translations';

export type LeagueZone = 'ucl' | 'uel' | 'relegation' | null;

export interface PremierLeagueTableRow {
  position: number;
  id: number;
  name: string;
  short_name: string;
  code: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  cleanSheets: number;
  xgc: number;
  zone: LeagueZone;
}

export interface PlayerCleanSheetItem {
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  position: 'GK' | 'DEF';
  clean_sheets: number;
  goals_conceded: number;
  minutes: number;
  now_cost: number;
  code: number;
}

export type StatLeaderCategory =
  | 'total_points'
  | 'form'
  | 'goals_scored'
  | 'expected_goals'
  | 'assists'
  | 'expected_assists'
  | 'goal_involvements'
  | 'expected_goal_involvements'
  | 'bonus'
  | 'bps'
  | 'ict_index'
  | 'threat'
  | 'creativity'
  | 'saves'
  | 'selected_by_percent';

export interface StatLeaderItem {
  rank: number;
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  position: 'GK' | 'DEF' | 'MID' | 'FWD';
  now_cost: number;
  code: number;
  metricValue: number;
  primaryDisplay: string;
  secondaryLabel: string;
  secondaryLabelKey: TranslationKey;
  secondaryDisplay: string;
}

export interface SetPieceTakerEntry {
  id: number;
  web_name: string;
  position: 'GK' | 'DEF' | 'MID' | 'FWD';
  order: number;
  now_cost: number;
}

export interface ClubSetPieceGuide {
  teamId: number;
  name: string;
  short_name: string;
  code: number;
  penalties: SetPieceTakerEntry[];
  directFreeKicks: SetPieceTakerEntry[];
  corners: SetPieceTakerEntry[];
  notes: string[];
}

const POSITION_NAMES: ('GK' | 'DEF' | 'MID' | 'FWD')[] = ['GK', 'DEF', 'MID', 'FWD'];

/**
 * Computes the 20-club Premier League table directly from finished fixtures and `teams`.
 */
export function computePremierLeagueTable(
  teams: any[],
  fixtures: any[],
  players: any[] = []
): PremierLeagueTableRow[] {
  if (!Array.isArray(teams) || teams.length === 0) return [];

  const maxXgcByTeam = new Map<number, number>();
  for (const p of Array.isArray(players) ? players : []) {
    const tId = Number(p?.team);
    const xgc = parseFloat(String(p?.expected_goals_conceded ?? '0')) || 0;
    const prev = maxXgcByTeam.get(tId) ?? 0;
    if (xgc > prev) {
      maxXgcByTeam.set(tId, xgc);
    }
  }

  const byId = new Map<number, PremierLeagueTableRow>();
  for (const tm of teams) {
    const id = Number(tm?.id);
    if (!Number.isFinite(id)) continue;
    byId.set(id, {
      position: 0,
      id,
      name: String(tm?.name ?? ''),
      short_name: String(tm?.short_name ?? ''),
      code: Number(tm?.code ?? 0),
      mp: 0,
      w: 0,
      d: 0,
      l: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0,
      cleanSheets: 0,
      xgc: Math.round((maxXgcByTeam.get(id) ?? 0) * 10) / 10,
      zone: null,
    });
  }

  for (const f of Array.isArray(fixtures) ? fixtures : []) {
    if (f?.finished !== true) continue;
    if (f?.team_h_score == null || f?.team_a_score == null) continue;

    const home = byId.get(Number(f.team_h));
    const away = byId.get(Number(f.team_a));
    if (!home || !away) continue;

    const hGoals = Number(f.team_h_score);
    const aGoals = Number(f.team_a_score);

    home.mp += 1;
    away.mp += 1;
    home.gf += hGoals;
    home.ga += aGoals;
    away.gf += aGoals;
    away.ga += hGoals;

    if (aGoals === 0) home.cleanSheets += 1;
    if (hGoals === 0) away.cleanSheets += 1;

    if (hGoals > aGoals) {
      home.w += 1;
      home.pts += 3;
      away.l += 1;
    } else if (aGoals > hGoals) {
      away.w += 1;
      away.pts += 3;
      home.l += 1;
    } else {
      home.d += 1;
      away.d += 1;
      home.pts += 1;
      away.pts += 1;
    }
  }

  const sorted = Array.from(byId.values()).map((row) => ({
    ...row,
    gd: row.gf - row.ga,
  }));

  sorted.sort(
    (a, b) =>
      b.pts - a.pts ||
      b.gd - a.gd ||
      b.gf - a.gf ||
      a.name.localeCompare(b.name)
  );

  return sorted.map((row, idx) => {
    const position = idx + 1;
    const zone: LeagueZone =
      position <= 4
        ? 'ucl'
        : position === 5
          ? 'uel'
          : position >= 18
            ? 'relegation'
            : null;
    return {
      ...row,
      position,
      zone,
    };
  });
}

/**
 * Sorts Premier League clubs by clean sheets kept, fewest goals conceded, and lowest xGC.
 */
export function getClubCleanSheetsLeaderboard(
  tableRows: PremierLeagueTableRow[]
): PremierLeagueTableRow[] {
  return [...tableRows].sort(
    (a, b) =>
      b.cleanSheets - a.cleanSheets ||
      a.ga - b.ga ||
      a.xgc - b.xgc ||
      a.name.localeCompare(b.name)
  );
}

/**
 * Returns top Goalkeepers and Defenders ranked by `clean_sheets`.
 */
export function getPlayerCleanSheetsLeaderboard(
  players: any[],
  teams: any[],
  limit = 20
): PlayerCleanSheetItem[] {
  if (!Array.isArray(players) || players.length === 0) return [];
  const teamsById = new Map<number, any>();
  for (const tm of teams || []) teamsById.set(Number(tm.id), tm);

  return players
    .filter((p) => p?.element_type === 1 || p?.element_type === 2)
    .map((p) => ({
      id: Number(p.id),
      web_name: String(p.web_name ?? ''),
      team: Number(p.team),
      team_short_name: String(teamsById.get(Number(p.team))?.short_name ?? ''),
      position: (p.element_type === 1 ? 'GK' : 'DEF') as 'GK' | 'DEF',
      clean_sheets: Number(p.clean_sheets ?? 0),
      goals_conceded: Number(p.goals_conceded ?? 0),
      minutes: Number(p.minutes ?? 0),
      now_cost: Number(p.now_cost ?? 0),
      code: Number(p.code ?? 0),
    }))
    .sort(
      (a, b) =>
        b.clean_sheets - a.clean_sheets ||
        b.minutes - a.minutes ||
        a.goals_conceded - b.goals_conceded
    )
    .slice(0, limit);
}

/**
 * Returns top `limit` Premier League players for the given FPL stat category.
 */
export function getStatLeaders(
  players: any[],
  teams: any[],
  category: StatLeaderCategory,
  limit = 20
): StatLeaderItem[] {
  if (!Array.isArray(players) || players.length === 0) return [];
  const teamsById = new Map<number, any>();
  for (const tm of teams || []) teamsById.set(Number(tm.id), tm);

  const pool =
    category === 'saves'
      ? players.filter((p) => p?.element_type === 1)
      : players;

  const extract = (
    p: any
  ): {
    val: number;
    primaryDisplay: string;
    secondaryLabel: string;
    secondaryLabelKey: TranslationKey;
    secondaryDisplay: string;
  } => {
    const goals = Number(p?.goals_scored ?? 0);
    const assists = Number(p?.assists ?? 0);
    const xg = parseFloat(String(p?.expected_goals ?? '0')) || 0;
    const xa = parseFloat(String(p?.expected_assists ?? '0')) || 0;
    const xgi = parseFloat(String(p?.expected_goal_involvements ?? xg + xa)) || 0;

    switch (category) {
      case 'total_points': {
        const val = Number(p?.total_points ?? 0);
        return {
          val,
          primaryDisplay: `${val}`,
          secondaryLabel: 'Form',
          secondaryLabelKey: 'stat_abbr_form',
          secondaryDisplay: `${parseFloat(String(p?.form ?? '0')).toFixed(1)}`,
        };
      }
      case 'form': {
        const val = parseFloat(String(p?.form ?? '0')) || 0;
        return {
          val,
          primaryDisplay: val.toFixed(1),
          secondaryLabel: 'Pts',
          secondaryLabelKey: 'stat_abbr_pts',
          secondaryDisplay: `${Number(p?.total_points ?? 0)}`,
        };
      }
      case 'goals_scored':
        return {
          val: goals,
          primaryDisplay: `${goals}`,
          secondaryLabel: 'xG',
          secondaryLabelKey: 'xg_label',
          secondaryDisplay: xg.toFixed(2),
        };
      case 'expected_goals':
        return {
          val: xg,
          primaryDisplay: xg.toFixed(2),
          secondaryLabel: 'G',
          secondaryLabelKey: 'stat_abbr_g',
          secondaryDisplay: `${goals}`,
        };
      case 'assists':
        return {
          val: assists,
          primaryDisplay: `${assists}`,
          secondaryLabel: 'xA',
          secondaryLabelKey: 'xa_label',
          secondaryDisplay: xa.toFixed(2),
        };
      case 'expected_assists':
        return {
          val: xa,
          primaryDisplay: xa.toFixed(2),
          secondaryLabel: 'A',
          secondaryLabelKey: 'stat_abbr_a',
          secondaryDisplay: `${assists}`,
        };
      case 'goal_involvements': {
        const gi = goals + assists;
        return {
          val: gi,
          primaryDisplay: `${gi}`,
          secondaryLabel: 'xGI',
          secondaryLabelKey: 'xgi_label',
          secondaryDisplay: xgi.toFixed(2),
        };
      }
      case 'expected_goal_involvements':
        return {
          val: xgi,
          primaryDisplay: xgi.toFixed(2),
          secondaryLabel: 'G+A',
          secondaryLabelKey: 'cat_gi',
          secondaryDisplay: `${goals + assists}`,
        };
      case 'bonus': {
        const bonus = Number(p?.bonus ?? 0);
        return {
          val: bonus,
          primaryDisplay: `${bonus}`,
          secondaryLabel: 'BPS',
          secondaryLabelKey: 'cat_bps',
          secondaryDisplay: `${Number(p?.bps ?? 0)}`,
        };
      }
      case 'bps': {
        const bps = Number(p?.bps ?? 0);
        return {
          val: bps,
          primaryDisplay: `${bps}`,
          secondaryLabel: 'Bon',
          secondaryLabelKey: 'stat_abbr_bon',
          secondaryDisplay: `${Number(p?.bonus ?? 0)}`,
        };
      }
      case 'ict_index': {
        const ict = parseFloat(String(p?.ict_index ?? '0')) || 0;
        return {
          val: ict,
          primaryDisplay: ict.toFixed(1),
          secondaryLabel: 'Pts',
          secondaryLabelKey: 'stat_abbr_pts',
          secondaryDisplay: `${Number(p?.total_points ?? 0)}`,
        };
      }
      case 'threat': {
        const threat = parseFloat(String(p?.threat ?? '0')) || 0;
        return {
          val: threat,
          primaryDisplay: threat.toFixed(0),
          secondaryLabel: 'G',
          secondaryLabelKey: 'stat_abbr_g',
          secondaryDisplay: `${goals}`,
        };
      }
      case 'creativity': {
        const creativity = parseFloat(String(p?.creativity ?? '0')) || 0;
        return {
          val: creativity,
          primaryDisplay: creativity.toFixed(0),
          secondaryLabel: 'A',
          secondaryLabelKey: 'stat_abbr_a',
          secondaryDisplay: `${assists}`,
        };
      }
      case 'saves': {
        const saves = Number(p?.saves ?? 0);
        return {
          val: saves,
          primaryDisplay: `${saves}`,
          secondaryLabel: 'CS',
          secondaryLabelKey: 'stat_abbr_cs',
          secondaryDisplay: `${Number(p?.clean_sheets ?? 0)}`,
        };
      }
      case 'selected_by_percent': {
        const sel = parseFloat(String(p?.selected_by_percent ?? '0')) || 0;
        return {
          val: sel,
          primaryDisplay: `${sel.toFixed(1)}%`,
          secondaryLabel: 'Pts',
          secondaryLabelKey: 'stat_abbr_pts',
          secondaryDisplay: `${Number(p?.total_points ?? 0)}`,
        };
      }
    }
  };

  return pool
    .map((p) => {
      const m = extract(p);
      return {
        rank: 0,
        id: Number(p.id),
        web_name: String(p.web_name ?? ''),
        team: Number(p.team),
        team_short_name: String(teamsById.get(Number(p.team))?.short_name ?? ''),
        position: POSITION_NAMES[Number(p.element_type ?? 3) - 1] ?? 'MID',
        now_cost: Number(p.now_cost ?? 0),
        code: Number(p.code ?? 0),
        metricValue: m.val,
        primaryDisplay: m.primaryDisplay,
        secondaryLabel: m.secondaryLabel,
        secondaryLabelKey: m.secondaryLabelKey,
        secondaryDisplay: m.secondaryDisplay,
        totalPointsTie: Number(p.total_points ?? 0),
      };
    })
    .sort(
      (a, b) =>
        b.metricValue - a.metricValue || b.totalPointsTie - a.totalPointsTie
    )
    .slice(0, limit)
    .map(({ totalPointsTie: _tie, ...item }, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}

/**
 * Combines `/team/set-piece-notes/` with `bootstrap-static` taker orders across all 20 clubs.
 */
export function buildClubSetPieceGuide(
  teams: any[],
  players: any[],
  setPieceNotesResponse?: any
): ClubSetPieceGuide[] {
  if (!Array.isArray(teams) || teams.length === 0) return [];

  const notesByTeam = new Map<number, string[]>();
  const rawTeamsNotes = Array.isArray(setPieceNotesResponse?.teams)
    ? setPieceNotesResponse.teams
    : [];

  for (const entry of rawTeamsNotes) {
    const teamId = Number(entry?.id);
    if (!Number.isFinite(teamId)) continue;
    const msgs = Array.isArray(entry?.notes)
      ? entry.notes
          .map((n: any) => String(n?.info_message ?? '').trim())
          .filter(Boolean)
      : [];
    notesByTeam.set(teamId, msgs);
  }

  const playersByTeam = new Map<number, any[]>();
  for (const p of Array.isArray(players) ? players : []) {
    const tId = Number(p?.team);
    const list = playersByTeam.get(tId) ?? [];
    list.push(p);
    playersByTeam.set(tId, list);
  }

  const mapTakers = (
    clubPlayers: any[],
    field:
      | 'penalties_order'
      | 'direct_freekicks_order'
      | 'corners_and_indirect_freekicks_order'
  ): SetPieceTakerEntry[] =>
    clubPlayers
      .filter((p) => Number(p?.[field] ?? 0) > 0)
      .map((p) => ({
        id: Number(p.id),
        web_name: String(p.web_name ?? ''),
        position: POSITION_NAMES[Number(p.element_type ?? 3) - 1] ?? 'MID',
        order: Number(p[field]),
        now_cost: Number(p.now_cost ?? 0),
      }))
      .sort((a, b) => a.order - b.order);

  return [...teams]
    .sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? '')))
    .map((tm) => {
      const teamId = Number(tm.id);
      const clubPlayers = playersByTeam.get(teamId) ?? [];
      return {
        teamId,
        name: String(tm.name ?? ''),
        short_name: String(tm.short_name ?? ''),
        code: Number(tm.code ?? 0),
        penalties: mapTakers(clubPlayers, 'penalties_order'),
        directFreeKicks: mapTakers(clubPlayers, 'direct_freekicks_order'),
        corners: mapTakers(clubPlayers, 'corners_and_indirect_freekicks_order'),
        notes: notesByTeam.get(teamId) ?? [],
      };
    });
}

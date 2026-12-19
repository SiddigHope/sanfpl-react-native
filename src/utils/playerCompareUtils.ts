import type { TranslationKey } from '../i18n/translations';
import {
  calculateMultiHorizonXP,
  calculatePlayerXP,
  type FPLPlayerRaw,
  type PlayerSummaryCache,
  type XPContext,
} from './xpEngine';

export type CompareMetricGroup =
  | 'price_ownership'
  | 'projections'
  | 'attack_creativity'
  | 'reliability_defense';

export interface CompareMetricRow {
  key: string;
  labelKey: TranslationKey;
  group: CompareMetricGroup;
  direction: 'higher' | 'lower';
  values: number[];
  formattedValues: string[];
  winnerIndices: number[];
}

export interface CompareSetPieceRow {
  key: 'penalties' | 'direct_fk' | 'corners';
  labelKey: TranslationKey;
  orders: (number | null)[];
  formattedValues: string[];
  winnerIndices: number[];
}

export interface CompareFixtureSlotItem {
  opponentShortName: string;
  isHome: boolean;
  difficulty: number;
}

export interface CompareFixtureSlot {
  event: number;
  isBlank: boolean;
  isDouble: boolean;
  items: CompareFixtureSlotItem[];
}

export interface RecentGwPoint {
  round: number;
  totalPoints: number;
  minutes: number;
  opponentTeam?: number;
  wasHome?: boolean;
}

const EPSILON = 1e-6;

export function resolveWinnerIndices(
  values: number[],
  direction: 'higher' | 'lower'
): number[] {
  if (values.length < 2) return [];

  const min = Math.min(...values);
  const max = Math.max(...values);
  if (Math.abs(max - min) <= EPSILON) return [];

  const target = direction === 'higher' ? max : min;
  const winners: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (Math.abs(values[i] - target) <= EPSILON) {
      winners.push(i);
    }
  }
  return winners;
}

function toNum(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildRow(
  key: string,
  labelKey: TranslationKey,
  group: CompareMetricGroup,
  direction: 'higher' | 'lower',
  values: number[],
  formatter: (val: number) => string
): CompareMetricRow {
  return {
    key,
    labelKey,
    group,
    direction,
    values,
    formattedValues: values.map(formatter),
    winnerIndices: resolveWinnerIndices(values, direction),
  };
}

export function buildPlayerCompareRows(
  players: FPLPlayerRaw[],
  targetGw: number,
  xpContext: XPContext
): CompareMetricRow[] {
  if (!Array.isArray(players) || players.length === 0) return [];

  const singleXP = players.map((p) => calculatePlayerXP(p, targetGw, xpContext));
  const multiXP = players.map((p) =>
    calculateMultiHorizonXP(p, targetGw, xpContext, 5)
  );

  const xgValues = players.map((p) => toNum(p.expected_goals));
  const xaValues = players.map((p) => toNum(p.expected_assists));
  const xgiValues = players.map((p) =>
    p.expected_goal_involvements != null
      ? toNum(p.expected_goal_involvements)
      : toNum(p.expected_goals) + toNum(p.expected_assists)
  );

  return [
    // Price & Ownership
    buildRow(
      'price',
      'price',
      'price_ownership',
      'lower',
      players.map((p) => toNum(p.now_cost) / 10),
      (v) => `£${v.toFixed(1)}m`
    ),
    buildRow(
      'selected_by_percent',
      'ownership',
      'price_ownership',
      'higher',
      players.map((p) => toNum(p.selected_by_percent)),
      (v) => `${v.toFixed(1)}%`
    ),

    // Projections
    buildRow(
      'next_gw_xp',
      'next_gw_xp_label',
      'projections',
      'higher',
      singleXP.map((res) => res.xp),
      (v) => v.toFixed(1)
    ),
    buildRow(
      'next_5gw_xp',
      'next_5gw_xp_label',
      'projections',
      'higher',
      multiXP.map((res) => res.totalRawXP),
      (v) => v.toFixed(1)
    ),

    // Attack & Creativity
    buildRow(
      'xg',
      'xg_label',
      'attack_creativity',
      'higher',
      xgValues,
      (v) => v.toFixed(2)
    ),
    buildRow(
      'xa',
      'xa_label',
      'attack_creativity',
      'higher',
      xaValues,
      (v) => v.toFixed(2)
    ),
    buildRow(
      'xgi',
      'xgi_label',
      'attack_creativity',
      'higher',
      xgiValues,
      (v) => v.toFixed(2)
    ),
    buildRow(
      'goals',
      'goals',
      'attack_creativity',
      'higher',
      players.map((p) => Math.round(toNum(p.goals_scored))),
      (v) => `${Math.round(v)}`
    ),
    buildRow(
      'assists',
      'assists',
      'attack_creativity',
      'higher',
      players.map((p) => Math.round(toNum(p.assists))),
      (v) => `${Math.round(v)}`
    ),
    buildRow(
      'threat',
      'threat',
      'attack_creativity',
      'higher',
      players.map((p) => toNum(p.threat)),
      (v) => v.toFixed(1)
    ),
    buildRow(
      'creativity',
      'creativity',
      'attack_creativity',
      'higher',
      players.map((p) => toNum(p.creativity)),
      (v) => v.toFixed(1)
    ),

    // Reliability, Bonus & Defense
    buildRow(
      'form',
      'form',
      'reliability_defense',
      'higher',
      players.map((p) => toNum(p.form)),
      (v) => v.toFixed(1)
    ),
    buildRow(
      'minutes',
      'minutes_played',
      'reliability_defense',
      'higher',
      players.map((p) => Math.round(toNum(p.minutes))),
      (v) => `${Math.round(v)}`
    ),
    buildRow(
      'points_per_game',
      'points_per_game_label',
      'reliability_defense',
      'higher',
      players.map((p) => toNum(p.points_per_game)),
      (v) => v.toFixed(1)
    ),
    buildRow(
      'bonus',
      'bonus',
      'reliability_defense',
      'higher',
      players.map((p) => Math.round(toNum(p.bonus))),
      (v) => `${Math.round(v)}`
    ),
    buildRow(
      'bps',
      'bps',
      'reliability_defense',
      'higher',
      players.map((p) => Math.round(toNum(p.bps))),
      (v) => `${Math.round(v)}`
    ),
    buildRow(
      'defensive_contribution',
      'defcon_label',
      'reliability_defense',
      'higher',
      players.map((p) => Math.round(toNum(p.defensive_contribution))),
      (v) => `${Math.round(v)}`
    ),
  ];
}

function normalizeSetPieceOrder(raw: number | null | undefined): number | null {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

function buildSetPieceRow(
  key: 'penalties' | 'direct_fk' | 'corners',
  labelKey: TranslationKey,
  orders: (number | null)[]
): CompareSetPieceRow {
  const formattedValues = orders.map((order) =>
    order !== null ? `#${order}` : '—'
  );

  // Use lower-is-better with a large sentinel (99) for non-takers so #1 beats #2 and '—',
  // while returning [] if everyone is '—' or shares identical priority.
  const sentinelValues = orders.map((order) => order ?? 99);
  const hasAnyTaker = orders.some((order) => order !== null);
  const winnerIndices = hasAnyTaker
    ? resolveWinnerIndices(sentinelValues, 'lower')
    : [];

  return {
    key,
    labelKey,
    orders,
    formattedValues,
    winnerIndices,
  };
}

export function buildSetPieceCompareRows(
  players: FPLPlayerRaw[]
): CompareSetPieceRow[] {
  if (!Array.isArray(players) || players.length === 0) return [];

  return [
    buildSetPieceRow(
      'penalties',
      'penalties_label',
      players.map((p) => normalizeSetPieceOrder(p.penalties_order))
    ),
    buildSetPieceRow(
      'direct_fk',
      'direct_fk_label',
      players.map((p) => normalizeSetPieceOrder(p.direct_freekicks_order))
    ),
    buildSetPieceRow(
      'corners',
      'corners_label',
      players.map((p) =>
        normalizeSetPieceOrder(p.corners_and_indirect_freekicks_order)
      )
    ),
  ];
}

export function buildPlayerNext5Fixtures(
  teamId: number,
  targetGw: number,
  xpContext: XPContext
): CompareFixtureSlot[] {
  const safeStartGw = Math.max(1, Math.min(38, Math.round(targetGw || 1)));
  const endGw = Math.min(38, safeStartGw + 4);
  const slots: CompareFixtureSlot[] = [];

  for (let gw = safeStartGw; gw <= endGw; gw++) {
    const gwFixtures = xpContext.fixturesByTeamAndGw.get(`${teamId}:${gw}`) ?? [];
    if (gwFixtures.length === 0) {
      slots.push({
        event: gw,
        isBlank: true,
        isDouble: false,
        items: [],
      });
      continue;
    }

    const items: CompareFixtureSlotItem[] = gwFixtures.map((fixture) => {
      const isHome = fixture.team_h === teamId;
      const opponentId = isHome ? fixture.team_a : fixture.team_h;
      const opponent = xpContext.teamsById.get(opponentId);
      const difficulty =
        (isHome ? fixture.team_h_difficulty : fixture.team_a_difficulty) ?? 3;
      return {
        opponentShortName: opponent?.short_name ?? '—',
        isHome,
        difficulty,
      };
    });

    slots.push({
      event: gw,
      isBlank: false,
      isDouble: items.length > 1,
      items,
    });
  }

  return slots;
}

export function extractRecentGwPoints(
  summary: PlayerSummaryCache | null | undefined,
  limit = 5
): RecentGwPoint[] {
  const history = summary?.history;
  if (!Array.isArray(history) || history.length === 0) return [];

  const sorted = [...history].sort(
    (a, b) => Number(a.round ?? 0) - Number(b.round ?? 0)
  );
  return sorted.slice(-Math.max(1, limit)).map((entry: any) => ({
    round: Number(entry.round ?? 0),
    totalPoints: Number(entry.total_points ?? 0),
    minutes: Number(entry.minutes ?? 0),
    opponentTeam:
      typeof entry.opponent_team === 'number' ? entry.opponent_team : undefined,
    wasHome:
      typeof entry.was_home === 'boolean' ? entry.was_home : undefined,
  }));
}

export function pickDefaultComparePeer(
  primaryPlayer: FPLPlayerRaw,
  allPlayers: FPLPlayerRaw[]
): FPLPlayerRaw | undefined {
  const candidates = (allPlayers || []).filter((p) => p.id !== primaryPlayer.id);
  if (candidates.length === 0) return undefined;

  const samePos = candidates.filter(
    (p) => p.element_type === primaryPlayer.element_type
  );
  const pool = samePos.length > 0 ? samePos : candidates;

  return [...pool].sort((a, b) => {
    const ptsDiff = toNum(b.total_points) - toNum(a.total_points);
    if (ptsDiff !== 0) return ptsDiff;
    return toNum(b.form) - toNum(a.form);
  })[0];
}

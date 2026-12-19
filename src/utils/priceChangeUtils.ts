export type PriceChangeDirection = 'rise' | 'fall';
export type PriceChangeTab = 'rises' | 'falls';
export type PriceChangeSort = 'target' | 'transfers';
export type PricePositionCode = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface PriceChangeCalculation {
  direction: PriceChangeDirection;
  netTransfers: number;
  transfersIn: number;
  transfersOut: number;
  costChangeEvent: number;
  alreadyChanged: boolean;
  targetPercent: number;
  progressFill: number;
}

export interface PriceChangePlayerItem extends PriceChangeCalculation {
  id: number;
  web_name: string;
  team: number;
  team_short_name: string;
  position: PricePositionCode;
  element_type: number;
  now_cost: number;
  selected_by_percent: string;
  code: number;
  status: string;
  total_points: number;
  form: string;
}

const POSITION_CODES: PricePositionCode[] = ['GK', 'DEF', 'MID', 'FWD'];

/**
 * Estimates nightly price-change threshold progress (0..200%) from ownership-scaled GW net transfers.
 */
export function calculatePriceChangeInfo(player: any): PriceChangeCalculation {
  const transfersIn = Math.max(0, Number(player?.transfers_in_event ?? 0));
  const transfersOut = Math.max(0, Number(player?.transfers_out_event ?? 0));
  const netTransfers = transfersIn - transfersOut;
  const costChangeEvent = Number(player?.cost_change_event ?? 0);
  const alreadyChanged = costChangeEvent !== 0;

  const ownershipPct = Math.max(
    0.1,
    parseFloat(String(player?.selected_by_percent ?? '0')) || 0.1
  );

  const riseThreshold = Math.round(
    Math.max(25000, 35000 + ownershipPct * 6500)
  );
  const dropThreshold = Math.round(
    Math.max(15000, 18000 + ownershipPct * 4200)
  );

  let direction: PriceChangeDirection;
  let targetPercent: number;

  if (costChangeEvent > 0) {
    direction = 'rise';
    targetPercent = Math.max(
      100,
      Math.min(200, Math.round((Math.max(0, netTransfers) / riseThreshold) * 100))
    );
  } else if (costChangeEvent < 0) {
    direction = 'fall';
    targetPercent = Math.max(
      100,
      Math.min(200, Math.round((Math.max(0, -netTransfers) / dropThreshold) * 100))
    );
  } else {
    direction = netTransfers >= 0 ? 'rise' : 'fall';
    const threshold = direction === 'rise' ? riseThreshold : dropThreshold;
    targetPercent = Math.min(
      200,
      Math.round((Math.abs(netTransfers) / threshold) * 100)
    );
  }

  return {
    direction,
    netTransfers,
    transfersIn,
    transfersOut,
    costChangeEvent,
    alreadyChanged,
    targetPercent,
    progressFill: Math.max(0, Math.min(1, targetPercent / 100)),
  };
}

/**
 * Enriches raw FPL players with team codes, position codes, and price-change progress metrics.
 */
export function buildPriceChangeList(
  players: any[],
  teams: any[]
): PriceChangePlayerItem[] {
  if (!Array.isArray(players) || players.length === 0) return [];

  const teamsById = new Map<number, any>();
  for (const team of teams || []) {
    teamsById.set(Number(team.id), team);
  }

  return players.map((player: any) => {
    const team = teamsById.get(Number(player.team));
    const calc = calculatePriceChangeInfo(player);
    const elementType = Number(player.element_type ?? 3);

    return {
      ...calc,
      id: Number(player.id),
      web_name: String(player.web_name || ''),
      team: Number(player.team),
      team_short_name: String(team?.short_name || ''),
      position: POSITION_CODES[elementType - 1] ?? 'MID',
      element_type: elementType,
      now_cost: Number(player.now_cost ?? 0),
      selected_by_percent: String(player.selected_by_percent ?? '0.0'),
      code: Number(player.code ?? 0),
      status: String(player.status ?? 'a'),
      total_points: Number(player.total_points ?? 0),
      form: String(player.form ?? '0.0'),
    };
  });
}

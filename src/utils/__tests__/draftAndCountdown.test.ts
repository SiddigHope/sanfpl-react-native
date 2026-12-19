import assert from 'node:assert/strict';
import test from 'node:test';
import { translations } from '../../i18n/translations';
import { computeDeadlineSnapshot } from '../deadlineUtils';
import {
  analyzeChipsStrategy,
  buildOptimalDraftSquad,
  DRAFT_BUDGET,
  DRAFT_QUOTAS,
  MAX_PER_CLUB,
} from '../draftOptimizer';
import {
  calculateAvailableFreeTransfers,
  formatCompactTransfers,
  resolveDefaultFixturesGameweek,
} from '../fplHelpers';
import {
  buildLivePointsMap,
  buildRivalTransferHistory,
  calculateLiveManagerScore,
  categorizeManagerLeagues,
  computeSquadDifferentials,
  recalculateLiveClassicStandings,
  shouldDefaultToLiveStandings,
} from '../leagueUtils';
import { calculatePriceChangeInfo } from '../priceChangeUtils';
import {
  buildClubSetPieceGuide,
  computePremierLeagueTable,
  getClubCleanSheetsLeaderboard,
  getPlayerCleanSheetsLeaderboard,
  getStatLeaders,
} from '../statsUtils';
import {
  applyTransferToSquad,
  buildInitialManagedSquad,
  canSwapPlayers,
  getEligibleReplacements,
  optimizeManagedSquad,
  setSquadCaptain,
  setSquadFreeTransfers,
  setSquadViceCaptain,
  swapStarterAndBench,
  undoManagedSquad,
} from '../squadManager';
import {
  buildOwnedTeamCounts,
  buildFixtureTickerMatrix,
} from '../fixtureTickerUtils';
import {
  buildPlayerCompareRows,
  buildPlayerNext5Fixtures,
  buildSetPieceCompareRows,
  extractRecentGwPoints,
  pickDefaultComparePeer,
  resolveWinnerIndices,
} from '../playerCompareUtils';
import {
  buildXPContext,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from '../xpEngine';

function makeTeams(): FPLTeamRaw[] {
  return [1, 2, 3, 4, 5, 6].map((id) => ({
    id,
    short_name: ['ARS', 'MCI', 'LIV', 'CHE', 'AVL', 'BOU'][id - 1],
    strength_attack_home: 1050 + id * 45,
    strength_attack_away: 1020 + id * 45,
    strength_defence_home: 1050 + id * 40,
    strength_defence_away: 1020 + id * 40,
  }));
}

function makePoolPlayers(): FPLPlayerRaw[] {
  const players: FPLPlayerRaw[] = [];
  let id = 1;

  // For each of 6 clubs, create 1 GK, 2 DEF, 2 MID, 1 FWD (36 players) + extra cheap/premium depth
  for (let team = 1; team <= 6; team++) {
    const specs: { type: number; cost: number; xG: number; xA: number }[] = [
      { type: 1, cost: 40 + team * 2, xG: 0, xA: 0.01 },
      { type: 1, cost: 50 + team * 2, xG: 0, xA: 0.02 },
      { type: 2, cost: 40 + team * 3, xG: 0.05, xA: 0.08 },
      { type: 2, cost: 50 + team * 3, xG: 0.09, xA: 0.14 },
      { type: 3, cost: 45 + team * 5, xG: 0.18, xA: 0.15 },
      { type: 3, cost: 75 + team * 7, xG: 0.45, xA: 0.35 },
      { type: 4, cost: 50 + team * 4, xG: 0.32, xA: 0.1 },
      { type: 4, cost: 80 + team * 8, xG: 0.65, xA: 0.2 },
    ];

    for (const s of specs) {
      players.push({
        id: id++,
        web_name: `P_${team}_${s.type}_${id}`,
        team,
        element_type: s.type,
        now_cost: s.cost,
        status: 'a',
        chance_of_playing_next_round: null,
        minutes: 850,
        form: (4 + team * 0.5).toFixed(1),
        total_points: 40 + team * 6,
        bonus: 4 + team,
        ict_index: '60.0',
        expected_goals_per_90: s.xG,
        expected_assists_per_90: s.xA,
        expected_goals_conceded_per_90: 1.0,
        saves_per_90: s.type === 1 ? 3.2 : 0,
        penalties_order: s.type >= 3 && s.cost >= 90 ? 1 : null,
      });
    }
  }

  return players;
}

function makeSeasonFixtures(startGw = 15): FPLFixtureRaw[] {
  const fixtures: FPLFixtureRaw[] = [];
  for (let gw = 1; gw < startGw; gw++) {
    fixtures.push(
      { id: gw * 10 + 1, event: gw, team_h: 1, team_a: 2, finished: true },
      { id: gw * 10 + 2, event: gw, team_h: 3, team_a: 4, finished: true },
      { id: gw * 10 + 3, event: gw, team_h: 5, team_a: 6, finished: true }
    );
  }

  for (let gw = startGw; gw <= startGw + 5; gw++) {
    if (gw === startGw + 2) {
      // BGW for teams 5 & 6, and DGW for team 1 & 2
      fixtures.push(
        { id: gw * 100 + 1, event: gw, team_h: 1, team_a: 2, finished: false, team_h_difficulty: 3, team_a_difficulty: 3 },
        { id: gw * 100 + 2, event: gw, team_h: 1, team_a: 4, finished: false, team_h_difficulty: 2, team_a_difficulty: 4 },
        { id: gw * 100 + 3, event: gw, team_h: 3, team_a: 2, finished: false, team_h_difficulty: 3, team_a_difficulty: 3 }
      );
    } else {
      fixtures.push(
        { id: gw * 100 + 1, event: gw, team_h: 1, team_a: 6, finished: false, team_h_difficulty: 2, team_a_difficulty: 4 },
        { id: gw * 100 + 2, event: gw, team_h: 2, team_a: 5, finished: false, team_h_difficulty: 2, team_a_difficulty: 4 },
        { id: gw * 100 + 3, event: gw, team_h: 3, team_a: 4, finished: false, team_h_difficulty: 3, team_a_difficulty: 3 }
      );
    }
  }

  return fixtures;
}

test('Next GW, Wildcard, and Free Hit drafts obey £100.0m budget, 2/5/5/3 quotas, and max-3-per-club', () => {
  const teams = makeTeams();
  const players = makePoolPlayers();
  const fixtures = makeSeasonFixtures(15);

  for (const mode of ['next_gw', 'wildcard', 'free_hit'] as const) {
    const draft = buildOptimalDraftSquad({
      players,
      teams,
      fixtures,
      targetGameweek: 15,
      mode,
      currentGameweek: 14,
    });

    assert.equal(draft.isValid, true, `Draft mode ${mode} must be valid`);
    assert.equal(draft.squad.length, 15);
    assert.equal(draft.starting.length, 11);
    assert.equal(draft.bench.length, 4);
    assert.ok(
      draft.totalCost <= DRAFT_BUDGET,
      `${mode} totalCost (${draft.totalCost}) exceeded ${DRAFT_BUDGET}`
    );

    const posCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const clubCounts: Record<number, number> = {};
    for (const p of draft.squad) {
      posCounts[p.element_type] = (posCounts[p.element_type] || 0) + 1;
      clubCounts[p.team] = (clubCounts[p.team] || 0) + 1;
    }

    for (const pos of [1, 2, 3, 4]) {
      assert.equal(posCounts[pos], DRAFT_QUOTAS[pos], `${mode} pos ${pos} quota mismatch`);
    }
    for (const count of Object.values(clubCounts)) {
      assert.ok(count <= MAX_PER_CLUB, `${mode} violated max-3-per-club`);
    }
    assert.ok(draft.captain !== null);
    assert.ok(draft.viceCaptain !== null);
    assert.notEqual(draft.captain?.id, draft.viceCaptain?.id);
  }
});

test('Chips strategy detects DGWs, BGWs, used chips, and bench boost xP', () => {
  const teams = makeTeams();
  const players = makePoolPlayers();
  const fixtures = makeSeasonFixtures(15);

  const strategy = analyzeChipsStrategy({
    players,
    teams,
    fixtures,
    currentGameweek: 14,
    nextGameweek: 15,
    managerHistory: {
      chips: [{ name: 'wildcard', event: 8 }],
    },
    userTeamPicks: players.slice(0, 15).map((p, idx) => ({
      element: p.id,
      position: idx + 1,
      multiplier: idx < 11 ? 1 : 0,
    })),
  });

  assert.equal(strategy.dgwsAndBgws.dgws.length, 1);
  assert.equal(strategy.dgwsAndBgws.dgws[0].event, 17);
  assert.equal(strategy.dgwsAndBgws.bgws.length, 1);
  assert.equal(strategy.dgwsAndBgws.bgws[0].event, 17);
  assert.ok(strategy.userBenchXP !== null && strategy.userBenchXP > 0);

  const wc = strategy.chips.find((c) => c.chip === 'wildcard');
  const tc = strategy.chips.find((c) => c.chip === '3xc');
  const fh = strategy.chips.find((c) => c.chip === 'freehit');

  assert.equal(wc?.status, 'played');
  assert.equal(wc?.playedEvent, 8);
  assert.equal(tc?.status, 'available');
  assert.equal(tc?.recommendedGw, 17);
  assert.equal(fh?.recommendedGw, 17);
});

test('computeDeadlineSnapshot handles normal, warning (<24h), critical (<2h), and live deadline passed states', () => {
  const now = new Date('2026-12-10T12:00:00Z').getTime();

  const normalSnap = computeDeadlineSnapshot(
    [
      { id: 15, is_current: true, finished: true },
      { id: 16, is_next: true, deadline_time: new Date(now + 48 * 3600_000).toISOString() },
    ],
    now
  );
  assert.equal(normalSnap?.urgency, 'normal');
  assert.equal(normalSnap?.days, 2);
  assert.equal(normalSnap?.targetGameweek, 16);

  const warningSnap = computeDeadlineSnapshot(
    [{ id: 16, is_next: true, deadline_time: new Date(now + 10 * 3600_000).toISOString() }],
    now
  );
  assert.equal(warningSnap?.urgency, 'warning');
  assert.equal(warningSnap?.hours, 10);

  const criticalSnap = computeDeadlineSnapshot(
    [{ id: 16, is_next: true, deadline_time: new Date(now + 45 * 60_000).toISOString() }],
    now
  );
  assert.equal(criticalSnap?.urgency, 'critical');
  assert.equal(criticalSnap?.minutes, 45);

  const liveSnap = computeDeadlineSnapshot(
    [
      { id: 16, is_current: true, finished: false, deadline_time: new Date(now - 3600_000).toISOString() },
      { id: 17, is_next: true, deadline_time: new Date(now - 10_000).toISOString() },
    ],
    now
  );
  assert.equal(liveSnap?.urgency, 'live');
  assert.equal(liveSnap?.isDeadlinePassedLive, true);
});

test('English and Arabic translation dictionaries share identical keys and non-empty strings', () => {
  const enKeys = Object.keys(translations.en).sort();
  const arKeys = Object.keys(translations.ar).sort();
  assert.deepEqual(arKeys, enKeys);

  for (const key of enKeys as (keyof typeof translations.en)[]) {
    assert.ok(translations.en[key].trim().length > 0, `Empty EN string for ${key}`);
    assert.ok(translations.ar[key].trim().length > 0, `Empty AR string for ${key}`);
  }
});

test('Next GW, Wildcard, and Free Hit produce distinct squads with Free Hit concentrating budget in Starting XI', () => {
  const teams = makeTeams();
  // Build rich diverse pool:
  // - Team 1 (ARS) has DGW in GW15 (only!), then tough FDR 5 fixtures GW16-22
  // - Team 3 (LIV) has easy FDR 2 fixtures GW16-22 (long-term Wildcard favorites), tough FDR 5 in GW15
  // - Team 6 (BOU) has £4.0-£4.5m playing bench fodder + mid-priced balanced options
  const fixtures: FPLFixtureRaw[] = [];
  for (let gw = 1; gw < 15; gw++) {
    fixtures.push(
      { id: gw * 10 + 1, event: gw, team_h: 1, team_a: 2, finished: true },
      { id: gw * 10 + 2, event: gw, team_h: 3, team_a: 4, finished: true },
      { id: gw * 10 + 3, event: gw, team_h: 5, team_a: 6, finished: true }
    );
  }
  // GW15: Team 1 has DGW (easy home games), Team 3 has hard away game
  fixtures.push(
    { id: 1501, event: 15, team_h: 1, team_a: 6, finished: false, team_h_difficulty: 1, team_a_difficulty: 5 },
    { id: 1502, event: 15, team_h: 1, team_a: 5, finished: false, team_h_difficulty: 2, team_a_difficulty: 5 },
    { id: 1503, event: 15, team_h: 2, team_a: 3, finished: false, team_h_difficulty: 2, team_a_difficulty: 5 },
    { id: 1504, event: 15, team_h: 4, team_a: 6, finished: false, team_h_difficulty: 3, team_a_difficulty: 3 }
  );
  // GW16-22: Team 1 has awful FDR 5 fixtures; Team 3 & Team 4 have easy FDR 1-2 runs
  for (let gw = 16; gw <= 22; gw++) {
    fixtures.push(
      { id: gw * 100 + 1, event: gw, team_h: 2, team_a: 1, finished: false, team_h_difficulty: 2, team_a_difficulty: 5 },
      { id: gw * 100 + 2, event: gw, team_h: 3, team_a: 6, finished: false, team_h_difficulty: 1, team_a_difficulty: 5 },
      { id: gw * 100 + 3, event: gw, team_h: 4, team_a: 5, finished: false, team_h_difficulty: 2, team_a_difficulty: 4 }
    );
  }

  const players: FPLPlayerRaw[] = [];
  let pid = 1;
  for (let team = 1; team <= 6; team++) {
    const isDgwTeam = team === 1;
    const isLongTermTeam = team === 3 || team === 4;
    const specs: { type: number; cost: number; xG: number; xA: number; form: string; mins: number; status?: string; pen?: number }[] = [
      { type: 1, cost: 40, xG: 0, xA: 0.01, form: '2.5', mins: 450 },
      { type: 1, cost: 52, xG: 0, xA: 0.02, form: isLongTermTeam ? '6.2' : '4.5', mins: 900 },
      { type: 2, cost: 40, xG: 0.02, xA: 0.03, form: '2.2', mins: 500 },
      { type: 2, cost: isDgwTeam ? 62 : 54, xG: 0.12, xA: 0.18, form: isLongTermTeam ? '6.8' : '4.8', mins: 900 },
      { type: 2, cost: 48, xG: 0.06, xA: 0.10, form: '5.0', mins: 850 },
      { type: 3, cost: 45, xG: 0.08, xA: 0.08, form: '2.4', mins: 600 },
      { type: 3, cost: isDgwTeam ? 95 : isLongTermTeam ? 85 : 70, xG: isDgwTeam ? 0.65 : 0.50, xA: 0.35, form: isLongTermTeam ? '7.8' : '5.2', mins: 900, pen: 1 },
      { type: 3, cost: 65, xG: 0.30, xA: 0.25, form: isLongTermTeam ? '6.5' : '4.6', mins: 880, status: team === 2 ? 'd' : 'a' },
      { type: 4, cost: 45, xG: 0.12, xA: 0.05, form: '2.0', mins: 450 },
      { type: 4, cost: isDgwTeam ? 125 : isLongTermTeam ? 95 : 78, xG: isDgwTeam ? 0.85 : 0.65, xA: 0.20, form: isLongTermTeam ? '8.0' : '5.5', mins: 900, pen: 1 },
    ];
    for (const s of specs) {
      players.push({
        id: pid++,
        web_name: `T${team}_${s.type}_${pid}`,
        team,
        element_type: s.type,
        now_cost: s.cost,
        status: s.status ?? 'a',
        chance_of_playing_next_round: s.status === 'd' ? 50 : null,
        minutes: s.mins,
        form: s.form,
        total_points: Math.round(parseFloat(s.form) * 12),
        bonus: 8,
        ict_index: String(Math.round(parseFloat(s.form) * 14)),
        threat: String(Math.round(s.xG * 450)),
        expected_goals_per_90: s.xG,
        expected_assists_per_90: s.xA,
        expected_goals_conceded_per_90: team === 1 || team === 3 ? 0.75 : 1.35,
        saves_per_90: s.type === 1 ? 3.3 : 0,
        penalties_order: s.pen ?? null,
      });
    }
  }

  const nextGwDraft = buildOptimalDraftSquad({
    players,
    teams,
    fixtures,
    targetGameweek: 15,
    mode: 'next_gw',
    currentGameweek: 14,
  });
  const wildcardDraft = buildOptimalDraftSquad({
    players,
    teams,
    fixtures,
    targetGameweek: 15,
    mode: 'wildcard',
    currentGameweek: 14,
  });
  const freeHitDraft = buildOptimalDraftSquad({
    players,
    teams,
    fixtures,
    targetGameweek: 15,
    mode: 'free_hit',
    currentGameweek: 14,
  });

  assert.equal(nextGwDraft.isValid, true);
  assert.equal(wildcardDraft.isValid, true);
  assert.equal(freeHitDraft.isValid, true);

  const ids = (d: typeof nextGwDraft) => d.squad.map((p) => p.id).sort((a, b) => a - b).join(',');
  assert.notEqual(ids(wildcardDraft), ids(freeHitDraft), 'Wildcard and Free Hit must select different squads');
  assert.notEqual(ids(nextGwDraft), ids(wildcardDraft), 'Next GW and Wildcard must select different squads');

  // Free Hit must concentrate more budget in Starting XI (cheaper bench than Wildcard)
  assert.ok(
    freeHitDraft.benchCost <= wildcardDraft.benchCost,
    `Expected Free Hit benchCost (${freeHitDraft.benchCost}) <= Wildcard benchCost (${wildcardDraft.benchCost})`
  );
  // Every draft player carries a formatted next_opponent_label
  assert.ok(freeHitDraft.starting.every((p) => typeof p.next_opponent_label === 'string' && p.next_opponent_label.length > 0));
});

test('squadManager enforces valid FPL formations, bench GK pinning, Captain/VC, budget, club limit, and undo', () => {
  const teams = makeTeams();
  const players = makePoolPlayers();
  const fixtures = makeSeasonFixtures(15);

  // Pick 15 valid players strictly respecting max 3 per club (2 GK, 5 DEF, 5 MID, 3 FWD)
  const gks = players.filter((p) => p.element_type === 1);
  const defs = players.filter((p) => p.element_type === 2);
  const mids = players.filter((p) => p.element_type === 3);
  const fwds = players.filter((p) => p.element_type === 4);

  // Team 1 (GK0, DEF0, MID0=3), Team 2 (GK2, DEF2, MID2=3), Team 3 (DEF4, DEF5, MID4=3), Team 4 (DEF6, MID6, FWD6=3), Team 5 (DEF8, FWD8=2), Team 6 (FWD10=1)
  const selectedGks = [gks[0], gks[2]]; // team 1, team 2
  const selectedDefs = [defs[0], defs[2], defs[4], defs[5], defs[6]]; // t1, t2, t3, t3, t4
  const selectedMids = [mids[0], mids[2], mids[4], mids[6], mids[8]]; // t1, t2, t3, t4, t5
  const selectedFwds = [fwds[6], fwds[8], fwds[10]]; // t4, t5, t6

  // Build 3-4-3 starting XI (1 GK, 3 DEF, 4 MID, 3 FWD) + 4 bench (1 GK, 2 DEF, 1 MID)
  const startingRaw = [selectedGks[0], ...selectedDefs.slice(0, 3), ...selectedMids.slice(0, 4), ...selectedFwds];
  const benchRaw = [selectedGks[1], ...selectedDefs.slice(3, 5), selectedMids[4]];

  const picks = [
    ...startingRaw.map((p, i) => ({
      element: p.id,
      position: i + 1,
      multiplier: i === 6 ? 2 : 1,
      is_captain: i === 6,
      is_vice_captain: i === 8,
      selling_price: p.now_cost,
    })),
    ...benchRaw.map((p, i) => ({
      element: p.id,
      position: 12 + i,
      multiplier: 0,
      selling_price: p.now_cost,
    })),
  ];

  const initialState = buildInitialManagedSquad({
    picks,
    players,
    teams,
    fixtures,
    targetGw: 15,
    bank: 25,
    freeTransfers: 1,
  });

  // Invalid swap: trying to sub off one of 3 DEFs for a MID -> leaves 2 DEFs!
  const invalidSwap = canSwapPlayers(
    initialState.starting,
    initialState.bench,
    selectedDefs[0].id,
    selectedMids[4].id
  );
  assert.equal(invalidSwap.valid, false);
  assert.equal(invalidSwap.reason, 'invalid_formation');

  // Invalid swap: outfielder for bench GK
  const gkSwap = canSwapPlayers(
    initialState.starting,
    initialState.bench,
    selectedDefs[0].id,
    selectedGks[1].id
  );
  assert.equal(gkSwap.valid, false);
  assert.equal(gkSwap.reason, 'gk_only_gk');

  // Valid swap: DEF starter for DEF bench
  const validSwap = canSwapPlayers(
    initialState.starting,
    initialState.bench,
    selectedDefs[0].id,
    selectedDefs[3].id
  );
  assert.equal(validSwap.valid, true);
  const swapped = swapStarterAndBench(
    initialState.starting,
    initialState.bench,
    selectedDefs[0].id,
    selectedDefs[3].id
  );
  assert.equal(swapped.bench[0].element_type, 1, 'Bench GK stays in slot 0');

  // Captain / VC switching keeps C !== VC
  const capUpdated = setSquadCaptain(swapped.starting, selectedMids[0].id);
  const viceUpdated = setSquadViceCaptain(capUpdated, selectedMids[0].id);
  assert.equal(viceUpdated.find((p) => p.is_captain)?.id !== selectedMids[0].id, true);
  assert.equal(viceUpdated.find((p) => p.is_vice_captain)?.id, selectedMids[0].id);

  // Eligible replacements obey position, budget, and club limit
  const outPlayer = initialState.starting[4]; // MID
  const replacements = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: [...initialState.starting, ...initialState.bench],
    outPlayer,
    bank: initialState.bank,
    teams,
    fixtures,
    targetGw: 15,
  });
  assert.ok(replacements.length > 0);
  assert.ok(
    replacements.every(
      (r) =>
        r.element_type === outPlayer.element_type &&
        r.now_cost <= initialState.bank + outPlayer.selling_price
    )
  );

  // Apply 2 transfers with 1 FT -> 2nd transfer triggers -4 hit cost; undo restores state
  const afterT1 = applyTransferToSquad(initialState, outPlayer.id, replacements[0]);
  assert.equal(afterT1.transfersMade, 1);
  assert.equal(afterT1.extraTransferCost, 0);

  const secondOut = afterT1.starting[5];
  const secondReps = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: [...afterT1.starting, ...afterT1.bench],
    outPlayer: secondOut,
    bank: afterT1.bank,
    teams,
    fixtures,
    targetGw: 15,
  });
  if (secondReps.length > 0) {
    const afterT2 = applyTransferToSquad(afterT1, secondOut.id, secondReps[0]);
    assert.equal(afterT2.transfersMade, 2);
    assert.equal(afterT2.extraTransferCost, 4);

    const undone = undoManagedSquad(afterT2);
    assert.equal(undone.transfersMade, 1);
    assert.equal(undone.extraTransferCost, 0);
  }
});

test('resolveDefaultFixturesGameweek advances finished GW unless final GW 38', () => {
  const gw14Live = [
    { id: 14, is_current: true, finished: false },
    { id: 15, is_next: true, finished: false },
    { id: 38, is_current: false, finished: false },
  ];
  assert.equal(resolveDefaultFixturesGameweek(gw14Live, 1), 14);

  const gw14Finished = [
    { id: 14, is_current: true, finished: true },
    { id: 15, is_next: true, finished: false },
    { id: 38, is_current: false, finished: false },
  ];
  assert.equal(resolveDefaultFixturesGameweek(gw14Finished, 1), 15);

  const gw38Finished = [
    { id: 37, is_current: false, finished: true },
    { id: 38, is_current: true, finished: true },
  ];
  assert.equal(resolveDefaultFixturesGameweek(gw38Finished, 38), 38);
});

test('calculateAvailableFreeTransfers reconstructs banking, 5-FT cap, WC/FH preservation, and -4 hits', () => {
  assert.equal(calculateAvailableFreeTransfers(null), 1);
  assert.equal(calculateAvailableFreeTransfers({ current: [] }), 1);

  // 3 GWs (GW1..GW3) with 0 transfers -> 1 (entering GW2), +1 = 2 (GW3), +1 = 3 (entering GW4)
  assert.equal(
    calculateAvailableFreeTransfers({
      current: [
        { event: 1, event_transfers: 0, event_transfers_cost: 0 },
        { event: 2, event_transfers: 0, event_transfers_cost: 0 },
        { event: 3, event_transfers: 0, event_transfers_cost: 0 },
      ],
      chips: [],
    }),
    3
  );

  // Banking caps at 5 FTs even after 7 consecutive 0-transfer weeks
  assert.equal(
    calculateAvailableFreeTransfers({
      current: [1, 2, 3, 4, 5, 6, 7].map((gw) => ({
        event: gw,
        event_transfers: 0,
        event_transfers_cost: 0,
      })),
      chips: [],
    }),
    5
  );

  // Wildcard/Free Hit in GW4 preserves existing 3 FTs without consuming or adding +1
  assert.equal(
    calculateAvailableFreeTransfers({
      current: [
        { event: 1, event_transfers: 0, event_transfers_cost: 0 },
        { event: 2, event_transfers: 0, event_transfers_cost: 0 },
        { event: 3, event_transfers: 0, event_transfers_cost: 0 },
        { event: 4, event_transfers: 8, event_transfers_cost: 0 },
      ],
      chips: [{ name: 'wildcard', event: 4 }],
    }),
    3
  );

  assert.equal(
    calculateAvailableFreeTransfers({
      current: [
        { event: 1, event_transfers: 0, event_transfers_cost: 0 },
        { event: 2, event_transfers: 0, event_transfers_cost: 0 },
        { event: 3, event_transfers: 0, event_transfers_cost: 0 },
        { event: 4, event_transfers: 6, event_transfers_cost: 0 },
      ],
      chips: [{ name: 'freehit', event: 4 }],
    }),
    3
  );

  // Taking a -4 hit resets banked FTs to 1 FT next GW
  assert.equal(
    calculateAvailableFreeTransfers({
      current: [
        { event: 1, event_transfers: 0, event_transfers_cost: 0 },
        { event: 2, event_transfers: 0, event_transfers_cost: 0 },
        { event: 3, event_transfers: 3, event_transfers_cost: 4 },
      ],
      chips: [],
    }),
    1
  );

  // Spending 1 of 3 banked FTs leaves 2 + 1 = 3 FTs
  assert.equal(
    calculateAvailableFreeTransfers({
      current: [
        { event: 1, event_transfers: 0, event_transfers_cost: 0 },
        { event: 2, event_transfers: 0, event_transfers_cost: 0 },
        { event: 3, event_transfers: 0, event_transfers_cost: 0 },
        { event: 4, event_transfers: 1, event_transfers_cost: 0 },
      ],
      chips: [],
    }),
    3
  );
});

test('calculatePriceChangeInfo and formatCompactTransfers compute direction, percentages, and changed states', () => {
  const risingPlayer = calculatePriceChangeInfo({
    transfers_in_event: 120000,
    transfers_out_event: 10000,
    selected_by_percent: '10.0',
    cost_change_event: 0,
  });
  assert.equal(risingPlayer.direction, 'rise');
  assert.equal(risingPlayer.alreadyChanged, false);
  assert.ok(risingPlayer.targetPercent >= 80);

  const fallingPlayer = calculatePriceChangeInfo({
    transfers_in_event: 5000,
    transfers_out_event: 95000,
    selected_by_percent: '10.0',
    cost_change_event: 0,
  });
  assert.equal(fallingPlayer.direction, 'fall');
  assert.equal(fallingPlayer.alreadyChanged, false);
  assert.ok(fallingPlayer.targetPercent >= 80);

  const risenAlready = calculatePriceChangeInfo({
    transfers_in_event: 150000,
    transfers_out_event: 5000,
    selected_by_percent: '15.0',
    cost_change_event: 1,
  });
  assert.equal(risenAlready.direction, 'rise');
  assert.equal(risenAlready.alreadyChanged, true);
  assert.ok(risenAlready.targetPercent >= 100);

  const fallenAlready = calculatePriceChangeInfo({
    transfers_in_event: 5000,
    transfers_out_event: 150000,
    selected_by_percent: '15.0',
    cost_change_event: -1,
  });
  assert.equal(fallenAlready.direction, 'fall');
  assert.equal(fallenAlready.alreadyChanged, true);
  assert.ok(fallenAlready.targetPercent >= 100);

  assert.equal(formatCompactTransfers(124500, true), '+124.5k');
  assert.equal(formatCompactTransfers(-89200, true), '-89.2k');
  assert.equal(formatCompactTransfers(1250000), '1.25M');
});

test('optimizeManagedSquad evaluates current 15 players including staged transfers and supports undo', () => {
  const teams = makeTeams();
  const players = makePoolPlayers();
  const fixtures = makeSeasonFixtures(15);

  const gks = players.filter((p) => p.element_type === 1);
  const defs = players.filter((p) => p.element_type === 2);
  const mids = players.filter((p) => p.element_type === 3);
  const fwds = players.filter((p) => p.element_type === 4);

  // Put suboptimal starters (low xG cheap bench players starting, injured captain, strong healthy stars on bench)
  const weakStarting = [
    gks[2], // team 2 cheaper GK
    defs[0],
    defs[2],
    defs[4],
    mids[0],
    mids[2],
    mids[4],
    mids[6],
    fwds[0], // cheap FWD
    fwds[2], // cheap FWD
    fwds[4], // cheap FWD
  ];
  const strongBench = [
    gks[1], // team 1 higher GK
    defs[5],
    mids[7], // expensive high-xG MID
    fwds[7], // expensive high-xG FWD (penalties)
  ];

  const picks = [
    ...weakStarting.map((p, i) => ({
      element: p.id,
      position: i + 1,
      multiplier: i === 4 ? 2 : 1,
      is_captain: i === 4,
      is_vice_captain: i === 5,
      selling_price: p.now_cost,
    })),
    ...strongBench.map((p, i) => ({
      element: p.id,
      position: 12 + i,
      multiplier: 0,
      selling_price: p.now_cost,
    })),
  ];

  const initialState = buildInitialManagedSquad({
    picks,
    players,
    teams,
    fixtures,
    targetGw: 15,
    bank: 0,
    freeTransfers: 1,
  });

  const result = optimizeManagedSquad({
    state: initialState,
    teams,
    fixtures,
    targetGw: 15,
  });

  assert.equal(result.nextState.starting.length, 11);
  assert.equal(result.nextState.bench.length, 4);
  assert.equal(result.nextState.bench[0].element_type, 1, 'Bench slot 1 is GK');
  assert.ok(result.xpGain > 0, `Expected positive xP gain, got ${result.xpGain}`);
  assert.ok(result.nextState.starting.some((p) => p.id === fwds[7].id), 'High-xG bench FWD promoted');
  assert.ok(result.nextState.starting.some((p) => p.id === mids[7].id), 'High-xG bench MID promoted');
  assert.ok(result.captainName.length > 0 && result.viceCaptainName.length > 0);
  assert.notEqual(result.captainName, result.viceCaptainName);

  const reverted = undoManagedSquad(result.nextState);
  assert.deepEqual(
    reverted.starting.map((p) => p.id),
    initialState.starting.map((p) => p.id)
  );
});

test('leagueUtils categorizes leagues, computes live standings (BB/TC/hits), differentials, and transfer history', () => {
  // 1. categorizeManagerLeagues
  const grouped = categorizeManagerLeagues({
    leagues: {
      classic: [
        { id: 10, name: 'Work Mini League', league_type: 'x', entry_rank: 2, entry_last_rank: 5 },
        { id: 314, name: 'Overall', league_type: 's', entry_rank: 500000, entry_last_rank: 450000 },
      ],
      h2h: [
        { id: 20, name: 'Friends H2H', league_type: 'x', entry_rank: 3, entry_last_rank: 3 },
      ],
    },
  });
  assert.equal(grouped.privateClassic.length, 1);
  assert.equal(grouped.privateClassic[0].rankDelta, 3);
  assert.equal(grouped.globalClassic.length, 1);
  assert.equal(grouped.globalClassic[0].rankDelta, -50000);
  assert.equal(grouped.h2h.length, 1);
  assert.equal(grouped.h2h[0].rankDelta, 0);

  // 2. shouldDefaultToLiveStandings
  assert.equal(shouldDefaultToLiveStandings([{ id: 15, is_current: true, data_checked: false }], 15), true);
  assert.equal(shouldDefaultToLiveStandings([{ id: 15, is_current: true, data_checked: true }], 15), false);

  // 3. calculateLiveManagerScore (Triple Captain + Bench Boost + Hits)
  const liveMap = buildLivePointsMap({
    elements: [
      { id: 1, stats: { total_points: 10, bps: 30, minutes: 90 } },
      { id: 2, stats: { total_points: 5, bps: 20, minutes: 90 } },
      { id: 3, stats: { total_points: 8, bps: 25, minutes: 90 } },
    ],
  });

  const tcScore = calculateLiveManagerScore(
    {
      active_chip: '3xc',
      entry_history: { event_transfers_cost: 4 },
      picks: [
        { element: 1, multiplier: 3, is_captain: true },
        { element: 2, multiplier: 1 },
        { element: 3, multiplier: 0 }, // bench ignored when not bboost
      ],
    },
    liveMap
  );
  assert.equal(tcScore.rawPoints, 35); // 10*3 + 5*1 + 8*0
  assert.equal(tcScore.liveGwPoints, 31); // 35 - 4 hit

  const bbScore = calculateLiveManagerScore(
    {
      active_chip: 'bboost',
      entry_history: { event_transfers_cost: 0 },
      picks: [
        { element: 1, multiplier: 2, is_captain: true },
        { element: 2, multiplier: 1 },
        { element: 3, multiplier: 0 }, // bench counts with bboost!
      ],
    },
    liveMap
  );
  assert.equal(bbScore.liveGwPoints, 33); // 10*2 + 5*1 + 8*1

  // 4. recalculateLiveClassicStandings
  const liveScoresMap = new Map([
    [101, { liveGwPoints: 70, rawPoints: 70, hitCost: 0, activeChip: null }],
    [102, { liveGwPoints: 40, rawPoints: 44, hitCost: 4, activeChip: null }],
  ]);
  const recalculated = recalculateLiveClassicStandings(
    [
      { entry: 102, entry_name: 'Leader Old', player_name: 'Alice', rank: 1, last_rank: 1, event_total: 40, total: 900 },
      { entry: 101, entry_name: 'Climber', player_name: 'Bob', rank: 2, last_rank: 3, event_total: 45, total: 890 },
    ],
    liveScoresMap,
    'live'
  );
  assert.equal(recalculated[0].entry, 101); // (890 - 45) + 70 = 915 > 900
  assert.equal(recalculated[0].displayTotal, 915);
  assert.equal(recalculated[0].displayRank, 1);
  assert.equal(recalculated[0].rankDelta, 1); // climbed from 2 to 1
  assert.equal(recalculated[1].gapToLeader, 15);

  // 5. computeSquadDifferentials & buildRivalTransferHistory
  const playersById = new Map<number, any>([
    [1, { id: 1, web_name: 'Haaland', team: 1, element_type: 4, now_cost: 150, code: 1 }],
    [2, { id: 2, web_name: 'Salah', team: 2, element_type: 3, now_cost: 130, code: 2 }],
    [3, { id: 3, web_name: 'Palmer', team: 3, element_type: 3, now_cost: 110, code: 3 }],
  ]);
  const teamsById = new Map<number, any>([
    [1, { id: 1, short_name: 'MCI' }],
    [2, { id: 2, short_name: 'LIV' }],
    [3, { id: 3, short_name: 'CHE' }],
  ]);

  const diffs = computeSquadDifferentials({
    myPicks: [{ element: 1, multiplier: 2, is_captain: true }, { element: 2, multiplier: 1 }],
    rivalPicks: [{ element: 1, multiplier: 1 }, { element: 3, multiplier: 2, is_captain: true }],
    playersById,
    teamsById,
    livePointsMap: liveMap,
  });
  assert.equal(diffs.sharedCount, 1);
  assert.deepEqual(diffs.myDifferentials.map((d) => d.web_name), ['Salah']);
  assert.deepEqual(diffs.rivalDifferentials.map((d) => d.web_name), ['Palmer']);

  const trSummary = buildRivalTransferHistory({
    currentGw: 15,
    history: {
      current: [
        { event: 14, event_transfers: 1, event_transfers_cost: 0 },
        { event: 15, event_transfers: 2, event_transfers_cost: 4 },
      ],
      chips: [{ event: 10, name: 'wildcard' }],
    },
    transfers: [
      { event: 15, element_out: 2, element_out_cost: 130, element_in: 3, element_in_cost: 110 },
      { event: 14, element_out: 3, element_out_cost: 110, element_in: 1, element_in_cost: 150 },
    ],
    playersById,
    teamsById,
  });
  assert.equal(trSummary.seasonTotalTransfers, 3);
  assert.equal(trSummary.seasonTotalHitCost, 4);
  assert.equal(trSummary.currentGwSummary.hitCost, 4);
  assert.equal(trSummary.currentGwSummary.costStatus, 'hit');
  assert.equal(trSummary.currentGwSummary.swaps[0].outName, 'Salah');
  assert.equal(trSummary.currentGwSummary.swaps[0].inName, 'Palmer');
  assert.equal(trSummary.previousGwLogs[0].event, 14);
});

test('statsUtils computes PL table, clean sheets, stat leaders, and club set-piece guide accurately', () => {
  const teams = [
    { id: 1, name: 'Arsenal', short_name: 'ARS', code: 3 },
    { id: 2, name: 'Chelsea', short_name: 'CHE', code: 8 },
    { id: 3, name: 'Liverpool', short_name: 'LIV', code: 14 },
  ];
  const fixtures = [
    { event: 1, finished: true, team_h: 1, team_a: 2, team_h_score: 2, team_a_score: 0 }, // ARS +3 pts, +2 GD, 1 CS
    { event: 2, finished: true, team_h: 2, team_a: 3, team_h_score: 1, team_a_score: 1 }, // draw
    { event: 3, finished: false, team_h: 3, team_a: 1, team_h_score: null, team_a_score: null }, // unfinished ignored
  ];
  const players = [
    {
      id: 10,
      web_name: 'Raya',
      team: 1,
      element_type: 1,
      now_cost: 55,
      code: 10,
      total_points: 70,
      form: '6.2',
      goals_scored: 0,
      assists: 0,
      clean_sheets: 8,
      goals_conceded: 10,
      expected_goals_conceded: '9.4',
      saves: 42,
      minutes: 1260,
      bonus: 6,
      bps: 280,
      ict_index: '32.0',
      threat: '0',
      creativity: '5',
      selected_by_percent: '31.4',
    },
    {
      id: 11,
      web_name: 'Saka',
      team: 1,
      element_type: 3,
      now_cost: 102,
      code: 11,
      total_points: 98,
      form: '8.4',
      goals_scored: 7,
      assists: 9,
      expected_goals: '5.80',
      expected_assists: '6.10',
      expected_goal_involvements: '11.90',
      clean_sheets: 6,
      goals_conceded: 10,
      minutes: 1200,
      bonus: 15,
      bps: 420,
      ict_index: '140.5',
      threat: '510',
      creativity: '620',
      selected_by_percent: '44.5',
      penalties_order: 1,
      corners_and_indirect_freekicks_order: 1,
      direct_freekicks_order: 2,
    },
    {
      id: 12,
      web_name: 'Salah',
      team: 3,
      element_type: 3,
      now_cost: 132,
      code: 12,
      total_points: 120,
      form: '9.5',
      goals_scored: 11,
      assists: 8,
      expected_goals: '9.40',
      expected_assists: '4.20',
      expected_goal_involvements: '13.60',
      clean_sheets: 5,
      goals_conceded: 11,
      minutes: 1260,
      bonus: 22,
      bps: 510,
      ict_index: '175.0',
      threat: '720',
      creativity: '540',
      selected_by_percent: '60.1',
      penalties_order: 1,
      direct_freekicks_order: 1,
    },
  ];

  const table = computePremierLeagueTable(teams, fixtures, players);
  assert.equal(table.length, 3);
  assert.equal(table[0].short_name, 'ARS');
  assert.equal(table[0].pts, 3);
  assert.equal(table[0].gd, 2);
  assert.equal(table[0].cleanSheets, 1);
  assert.equal(table[0].xgc, 9.4);
  assert.equal(table[0].zone, 'ucl');

  const clubCs = getClubCleanSheetsLeaderboard(table);
  assert.equal(clubCs[0].short_name, 'ARS');

  const playerCs = getPlayerCleanSheetsLeaderboard(players, teams, 10);
  assert.equal(playerCs.length, 1); // Only GK & DEF included
  assert.equal(playerCs[0].web_name, 'Raya');

  const xgLeaders = getStatLeaders(players, teams, 'expected_goals', 10);
  assert.equal(xgLeaders[0].web_name, 'Salah');
  assert.equal(xgLeaders[0].primaryDisplay, '9.40');

  const giLeaders = getStatLeaders(players, teams, 'goal_involvements', 10);
  assert.equal(giLeaders[0].web_name, 'Salah');
  assert.equal(giLeaders[0].primaryDisplay, '19');

  const saveLeaders = getStatLeaders(players, teams, 'saves', 10);
  assert.equal(saveLeaders.length, 1);
  assert.equal(saveLeaders[0].web_name, 'Raya');

  const setPieces = buildClubSetPieceGuide(teams, players, {
    teams: [{ id: 1, notes: [{ info_message: 'Saka takes pens and right corners.' }] }],
  });
  const arsGuide = setPieces.find((c) => c.teamId === 1)!;
  assert.equal(arsGuide.penalties[0].web_name, 'Saka');
  assert.equal(arsGuide.corners[0].web_name, 'Saka');
  assert.equal(arsGuide.notes[0], 'Saka takes pens and right corners.');
});

test('setSquadFreeTransfers clamps 1..5 and recalculates extra hit cost cleanly', () => {
  const teams = makeTeams();
  const players = makePoolPlayers();
  const fixtures = makeSeasonFixtures(15);

  const gks = players.filter((p) => p.element_type === 1);
  const defs = players.filter((p) => p.element_type === 2);
  const mids = players.filter((p) => p.element_type === 3);
  const fwds = players.filter((p) => p.element_type === 4);

  const selected = [gks[0], defs[0], defs[2], defs[4], mids[0], mids[2], mids[4], mids[6], fwds[6], fwds[8], fwds[10]];
  const bench = [gks[2], defs[5], defs[6], mids[8]];
  const picks = [
    ...selected.map((p, i) => ({ element: p.id, position: i + 1, multiplier: i === 4 ? 2 : 1, selling_price: p.now_cost })),
    ...bench.map((p, i) => ({ element: p.id, position: 12 + i, multiplier: 0, selling_price: p.now_cost })),
  ];

  const base = buildInitialManagedSquad({
    picks,
    players,
    teams,
    fixtures,
    targetGw: 15,
    bank: 20,
    freeTransfers: 1,
  });
  const simulated = { ...base, transfersMade: 3, extraTransferCost: 8 };
  const rolledTo3 = setSquadFreeTransfers(simulated, 3);
  assert.equal(rolledTo3.freeTransfers, 3);
  assert.equal(rolledTo3.extraTransferCost, 0);

  const clampedMax = setSquadFreeTransfers(simulated, 9);
  assert.equal(clampedMax.freeTransfers, 5);
  const clampedMin = setSquadFreeTransfers(simulated, 0);
  assert.equal(clampedMin.freeTransfers, 1);
  assert.equal(clampedMin.extraTransferCost, 8);
});

test('buildFixtureTickerMatrix sorts clubs across modes/horizons and handles DGW/BGW & squad filter', () => {
  const teams = makeTeams();
  // Create custom fixtures where team 1 (ARS) has DGW in GW15 (easy opponents),
  // team 6 (BOU) has BGW in GW15, and attack vs defence strength splits diverge.
  const fixtures: FPLFixtureRaw[] = [
    // GW15: ARS (1) has DGW home vs BOU (6) & AVL (5); MCI (2) away vs CHE (4); LIV (3) home vs AVL (5); BOU (6) BGW
    { id: 1, event: 15, team_h: 1, team_a: 6, team_h_difficulty: 2, team_a_difficulty: 5 },
    { id: 2, event: 15, team_h: 1, team_a: 5, team_h_difficulty: 2, team_a_difficulty: 4 },
    { id: 3, event: 15, team_h: 4, team_a: 2, team_h_difficulty: 4, team_a_difficulty: 4 },
    { id: 4, event: 15, team_h: 3, team_a: 5, team_h_difficulty: 2, team_a_difficulty: 4 },
    // GW16
    { id: 5, event: 16, team_h: 2, team_a: 1, team_h_difficulty: 4, team_a_difficulty: 4 },
    { id: 6, event: 16, team_h: 5, team_a: 6, team_h_difficulty: 2, team_a_difficulty: 3 },
    { id: 7, event: 16, team_h: 4, team_a: 3, team_h_difficulty: 4, team_a_difficulty: 3 },
    // GW17
    { id: 8, event: 17, team_h: 1, team_a: 4, team_h_difficulty: 3, team_a_difficulty: 4 },
    { id: 9, event: 17, team_h: 6, team_a: 2, team_h_difficulty: 5, team_a_difficulty: 1 },
    { id: 10, event: 17, team_h: 3, team_a: 5, team_h_difficulty: 2, team_a_difficulty: 4 },
  ];

  // Fix team 6 to genuinely BGW in GW15 by removing BOU from fixture 1 and replacing with CHE(4)
  fixtures[0] = { id: 1, event: 15, team_h: 1, team_a: 4, team_h_difficulty: 2, team_a_difficulty: 4 };

  const players = makePoolPlayers();
  const ownedCounts = buildOwnedTeamCounts(
    [{ element: players.find((p) => p.team === 1)!.id }, { element: players.find((p) => p.team === 3)!.id }],
    players
  );
  assert.equal(ownedCounts.get(1), 1);
  assert.equal(ownedCounts.get(3), 1);

  const overall3 = buildFixtureTickerMatrix(teams, fixtures, 15, 3, 'overall', ownedCounts);
  assert.deepEqual(overall3.gameweeks, [15, 16, 17]);
  assert.equal(overall3.rows.length, teams.length);
  // Rows must be sorted ascending by averageDifficulty
  for (let i = 1; i < overall3.rows.length; i++) {
    assert.ok(overall3.rows[i - 1].averageDifficulty <= overall3.rows[i].averageDifficulty + 1e-6);
  }

  const arsRow = overall3.rows.find((r) => r.teamId === 1)!;
  assert.equal(arsRow.ownedPlayerCount, 1);
  assert.equal(arsRow.dgwCount, 1);
  assert.equal(arsRow.cells[0].isDouble, true);
  assert.equal(arsRow.cells[0].fixtures.length, 2);

  const bouRow = overall3.rows.find((r) => r.teamId === 6)!;
  assert.equal(bouRow.bgwCount, 1);
  assert.equal(bouRow.cells[0].isBlank, true);
  assert.equal(bouRow.cells[0].cellDifficulty, 5);

  const attack6 = buildFixtureTickerMatrix(teams, fixtures, 15, 6, 'attack');
  assert.deepEqual(attack6.gameweeks, [15, 16, 17, 18, 19, 20]);
  const defence10 = buildFixtureTickerMatrix(teams, fixtures, 15, 10, 'defence');
  assert.equal(defence10.gameweeks.length, 10);

  // When live bootstrap-static zeros out strength_attack_* / strength_defence_*, derive attack & defence FDR from finished fixtures
  const zeroStrengthTeams = teams.map((t) => ({
    ...t,
    strength_attack_home: 0,
    strength_attack_away: 0,
    strength_defence_home: 0,
    strength_defence_away: 0,
  }));
  const mixedFixtures: any[] = [
    // ARS (1) keeps clean sheets & scores low (1-0, 0-0); BOU (6) scores 3 & concedes 4 (high scoring, leaky)
    { id: 101, event: 13, finished: true, team_h: 1, team_a: 5, team_h_score: 1, team_a_score: 0 },
    { id: 102, event: 13, finished: true, team_h: 6, team_a: 4, team_h_score: 3, team_a_score: 4 },
    // Upcoming GW15: AVL (5) hosts ARS (1) & BOU (6)
    { id: 103, event: 15, finished: false, team_h: 5, team_a: 1, team_h_difficulty: 4, team_a_difficulty: 2 },
    { id: 104, event: 15, finished: false, team_h: 4, team_a: 6, team_h_difficulty: 2, team_a_difficulty: 4 },
  ];
  const atkZero = buildFixtureTickerMatrix(zeroStrengthTeams, mixedFixtures, 15, 3, 'attack');
  const defZero = buildFixtureTickerMatrix(zeroStrengthTeams, mixedFixtures, 15, 3, 'defence');
  const avlVsArsAtk = atkZero.rows.find((r) => r.teamId === 5)!.cells[0].fixtures[0].activeFdr;
  const avlVsArsDef = defZero.rows.find((r) => r.teamId === 5)!.cells[0].fixtures[0].activeFdr;
  assert.ok(avlVsArsAtk >= 4); // ARS conceded 0 -> hard to score against in Attack mode
  assert.ok(avlVsArsDef <= 2); // ARS scored little -> easier in Defense mode compared to BOU (3 GF)
});

test('playerCompareUtils resolves winners, set pieces, fixtures & recent 5-GW points accurately', () => {
  assert.deepEqual(resolveWinnerIndices([5, 5, 5], 'higher'), []);
  assert.deepEqual(resolveWinnerIndices([6.5, 8.0], 'lower'), [0]);
  assert.deepEqual(resolveWinnerIndices([4.2, 7.1, 7.1], 'higher'), [1, 2]);

  const teams = makeTeams();
  const fixtures: FPLFixtureRaw[] = [
    { id: 1, event: 15, team_h: 1, team_a: 6, team_h_difficulty: 2, team_a_difficulty: 5 },
    { id: 2, event: 16, team_h: 2, team_a: 1, team_h_difficulty: 4, team_a_difficulty: 4 },
    { id: 3, event: 17, team_h: 1, team_a: 5, team_h_difficulty: 2, team_a_difficulty: 4 },
  ];
  const ctx = buildXPContext(teams, fixtures, 15);

  const p1: FPLPlayerRaw = {
    id: 101,
    web_name: 'Saka',
    team: 1,
    element_type: 3,
    now_cost: 105,
    selected_by_percent: '42.3',
    expected_goals: '7.50',
    expected_assists: '5.10',
    expected_goal_involvements: '12.60',
    goals_scored: 8,
    assists: 7,
    threat: '480.5',
    creativity: '590.2',
    form: '7.4',
    minutes: 1200,
    points_per_game: '7.1',
    bonus: 14,
    bps: 310,
    defensive_contribution: 95,
    expected_goals_per_90: 0.55,
    expected_assists_per_90: 0.38,
    penalties_order: 1,
    direct_freekicks_order: 2,
    corners_and_indirect_freekicks_order: 1,
    total_points: 108,
  };
  const p2: FPLPlayerRaw = {
    id: 102,
    web_name: 'Palmer',
    team: 4,
    element_type: 3,
    now_cost: 110,
    selected_by_percent: '51.0',
    expected_goals: '9.10',
    expected_assists: '3.00',
    expected_goal_involvements: '12.10',
    goals_scored: 10,
    assists: 4,
    threat: '520.0',
    creativity: '410.0',
    form: '6.8',
    minutes: 1180,
    points_per_game: '6.9',
    bonus: 16,
    bps: 340,
    defensive_contribution: 72,
    expected_goals_per_90: 0.68,
    expected_assists_per_90: 0.25,
    penalties_order: 1,
    direct_freekicks_order: 1,
    corners_and_indirect_freekicks_order: null,
    total_points: 112,
  };

  const rows = buildPlayerCompareRows([p1, p2], 15, ctx);
  const priceRow = rows.find((r) => r.key === 'price')!;
  assert.deepEqual(priceRow.winnerIndices, [0]); // £10.5m < £11.0m
  const xgRow = rows.find((r) => r.key === 'xg')!;
  assert.deepEqual(xgRow.winnerIndices, [1]);
  const defconRow = rows.find((r) => r.key === 'defensive_contribution')!;
  assert.deepEqual(defconRow.winnerIndices, [0]);

  const setPieces = buildSetPieceCompareRows([p1, p2]);
  assert.deepEqual(setPieces[0].formattedValues, ['#1', '#1']);
  assert.deepEqual(setPieces[0].winnerIndices, []); // Tie on #1 pens
  assert.deepEqual(setPieces[1].winnerIndices, [1]); // Palmer #1 direct FK vs #2
  assert.deepEqual(setPieces[2].winnerIndices, [0]); // Saka #1 corners vs '—'

  const next5 = buildPlayerNext5Fixtures(1, 15, ctx);
  assert.equal(next5.length, 5);
  assert.equal(next5[0].items[0].opponentShortName, 'BOU');
  assert.equal(next5[0].items[0].isHome, true);
  assert.equal(next5[3].isBlank, true);

  const recent = extractRecentGwPoints({
    history: [
      { round: 14, total_points: 8, minutes: 90 },
      { round: 10, total_points: 2, minutes: 90 },
      { round: 12, total_points: 11, minutes: 90 },
      { round: 13, total_points: 5, minutes: 84 },
      { round: 11, total_points: 1, minutes: 60 },
      { round: 9, total_points: 15, minutes: 90 },
    ],
  });
  assert.deepEqual(
    recent.map((r) => r.round),
    [10, 11, 12, 13, 14]
  );

  const peer = pickDefaultComparePeer(p1, [p1, p2]);
  assert.equal(peer?.id, 102);
});

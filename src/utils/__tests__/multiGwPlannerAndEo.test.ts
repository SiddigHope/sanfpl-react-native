import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLeagueEffectiveOwnership,
  filterLeagueEoRows,
} from '../leagueUtils';
import {
  computeMultiGwPlan,
  createInitialMultiGwPlan,
  getChipAvailability,
  planCaptainInGw,
  planTransferInGw,
  resetFullPlan,
  resetGwPlan,
  setPlanBaseFreeTransfers,
  toggleChipInGw,
  undoMultiGwPlan,
} from '../multiGwPlanner';
import { buildInitialManagedSquad, getEligibleReplacements } from '../squadManager';
import type { FPLFixtureRaw, FPLPlayerRaw, FPLTeamRaw } from '../xpEngine';

function makeTeams(): FPLTeamRaw[] {
  return [1, 2, 3, 4, 5, 6].map((id) => ({
    id,
    short_name: ['ARS', 'MCI', 'LIV', 'CHE', 'AVL', 'BOU'][id - 1],
    strength_attack_home: 1120 + id * 30,
    strength_attack_away: 1090 + id * 30,
    strength_defence_home: 1110 + id * 25,
    strength_defence_away: 1080 + id * 25,
  }));
}

function makePlayers(): FPLPlayerRaw[] {
  const list: FPLPlayerRaw[] = [];
  let id = 1;
  for (let team = 1; team <= 6; team++) {
    const specs = [
      { type: 1, cost: 45, xG: 0, xA: 0.01 },
      { type: 1, cost: 40, xG: 0, xA: 0.01 },
      { type: 2, cost: 50, xG: 0.08, xA: 0.12 },
      { type: 2, cost: 45, xG: 0.05, xA: 0.08 },
      { type: 3, cost: 80, xG: 0.45, xA: 0.35 },
      { type: 3, cost: 55, xG: 0.22, xA: 0.18 },
      { type: 4, cost: 85, xG: 0.65, xA: 0.18 },
      { type: 4, cost: 60, xG: 0.35, xA: 0.12 },
    ];
    for (const s of specs) {
      list.push({
        id: id++,
        web_name: `P${team}_${id}`,
        team,
        element_type: s.type,
        now_cost: s.cost,
        status: 'a',
        chance_of_playing_next_round: null,
        minutes: 900,
        form: '6.0',
        total_points: 60 + team * 3,
        bonus: 6,
        ict_index: '70.0',
        expected_goals_per_90: s.xG,
        expected_assists_per_90: s.xA,
        expected_goals_conceded_per_90: 0.9,
        saves_per_90: s.type === 1 ? 3.2 : 0,
      });
    }
  }
  return list;
}

function makeFixtures(startGw: number, count: number): FPLFixtureRaw[] {
  const fixtures: FPLFixtureRaw[] = [];
  let fid = 1;
  for (let g = 0; g < count; g++) {
    const gw = startGw + g;
    fixtures.push(
      { id: fid++, event: gw, team_h: 1, team_a: 6, team_h_difficulty: 2, team_a_difficulty: 5 },
      { id: fid++, event: gw, team_h: 2, team_a: 5, team_h_difficulty: 2, team_a_difficulty: 4 },
      { id: fid++, event: gw, team_h: 3, team_a: 4, team_h_difficulty: 3, team_a_difficulty: 4 }
    );
  }
  return fixtures;
}

function makeBaseSquad(players: FPLPlayerRaw[], teams: FPLTeamRaw[], fixtures: FPLFixtureRaw[], startGw: number) {
  const gks = players.filter((p) => p.element_type === 1);
  const defs = players.filter((p) => p.element_type === 2);
  const mids = players.filter((p) => p.element_type === 3);
  const fwds = players.filter((p) => p.element_type === 4);

  // Pick 11 starters + 4 bench obeying max-3-per-club cleanly
  const starters = [
    gks[0],
    defs[2], defs[4], defs[6], defs[8],
    mids[1], mids[3], mids[5], mids[7],
    fwds[10], fwds[11],
  ];
  const bench = [gks[4], defs[10], mids[9], fwds[9]];
  const picks = [
    ...starters.map((p, idx) => ({
      element: p.id,
      position: idx + 1,
      multiplier: idx === 9 ? 2 : 1,
      is_captain: idx === 9,
      is_vice_captain: idx === 5,
      selling_price: p.now_cost,
    })),
    ...bench.map((p, idx) => ({
      element: p.id,
      position: 12 + idx,
      multiplier: 0,
      is_captain: false,
      is_vice_captain: false,
      selling_price: p.now_cost,
    })),
  ];

  return buildInitialManagedSquad({
    picks,
    players,
    teams,
    fixtures,
    targetGw: startGw,
    bank: 50,
    freeTransfers: 1,
  });
}

test('multiGwPlanner handles FT 1..5 rollover, -4 hits, BB/TC xP, Wildcard preservation, and Free Hit reversion', () => {
  const teams = makeTeams();
  const players = makePlayers();
  const fixtures = makeFixtures(15, 6);
  const baseSquad = makeBaseSquad(players, teams, fixtures, 15);

  let plan = createInitialMultiGwPlan({
    startGw: 15,
    horizon: 6,
    baseSquad,
    usedChipsHistory: [{ name: 'bboost', event: 5 }], // Used BB in first half (GW 1-19)
  });

  // Rollover check with no transfers: FT rolls 1 -> 2 -> 3 -> 4 -> 5 -> 5
  const rolloverComputed = computeMultiGwPlan(plan, teams, fixtures);
  assert.deepEqual(rolloverComputed.gameweeks, [15, 16, 17, 18, 19, 20]);
  assert.deepEqual(
    rolloverComputed.weeks.map((w) => w.freeTransfersAvailable),
    [1, 2, 3, 4, 5, 5]
  );

  // Chip availability respects GW 1-19 vs GW 20-38 season halves
  assert.equal(getChipAvailability('bboost', 16, plan).available, false); // Used in GW5 (half 1)
  assert.equal(getChipAvailability('bboost', 20, plan).available, true); // Fresh in half 2 (GW20)

  // Make 2 transfers in GW15 (only 1 FT -> -4 hit, resets next GW FT to 1)
  const w15 = rolloverComputed.weeks[0];
  const allSquad15 = [...w15.starting, ...w15.bench];
  const outPlayer1 = w15.starting[1]; // DEF
  const elig1 = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: allSquad15,
    outPlayer: outPlayer1,
    bank: w15.bank,
    teams,
    fixtures,
    targetGw: 15,
  });
  assert.ok(elig1.length >= 1);
  plan = planTransferInGw(plan, 15, outPlayer1.id, elig1[0]);

  const midComputed1 = computeMultiGwPlan(plan, teams, fixtures);
  const outPlayer2 = midComputed1.weeks[0].starting[5]; // MID
  const elig2 = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: [...midComputed1.weeks[0].starting, ...midComputed1.weeks[0].bench],
    outPlayer: outPlayer2,
    bank: midComputed1.weeks[0].bank,
    teams,
    fixtures,
    targetGw: 15,
  });
  assert.ok(elig2.length >= 1);
  plan = planTransferInGw(plan, 15, outPlayer2.id, elig2[0]);

  const hitComputed = computeMultiGwPlan(plan, teams, fixtures);
  assert.equal(hitComputed.weeks[0].transfersMade, 2);
  assert.equal(hitComputed.weeks[0].hitCost, 4);
  assert.equal(hitComputed.weeks[1].freeTransfersAvailable, 1); // 1 - 2 -> 0 + 1 = 1
  // Propagation check: GW16 includes incoming player elig1[0]
  assert.ok(
    hitComputed.weeks[1].starting.some((p) => p.id === elig1[0].id) ||
      hitComputed.weeks[1].bench.some((p) => p.id === elig1[0].id)
  );

  // Free Hit in GW16: zero hit even with transfer, FTs preserved in GW17, squad reverts to post-GW15 lineup!
  plan = toggleChipInGw(plan, 16, 'freehit');
  const outFh = hitComputed.weeks[1].starting[2];
  const eligFh = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: [...hitComputed.weeks[1].starting, ...hitComputed.weeks[1].bench],
    outPlayer: outFh,
    bank: hitComputed.weeks[1].bank,
    teams,
    fixtures,
    targetGw: 16,
  }).find((c) => c.id !== outFh.id);
  if (eligFh) {
    plan = planTransferInGw(plan, 16, outFh.id, eligFh);
  }
  const fhComputed = computeMultiGwPlan(plan, teams, fixtures);
  assert.equal(fhComputed.weeks[1].hitCost, 0);
  assert.equal(fhComputed.weeks[2].freeTransfersAvailable, 1); // Preserved from GW16
  if (eligFh) {
    // FH transfer appears in GW16, NOT in GW17!
    assert.ok(
      fhComputed.weeks[1].starting.some((p) => p.id === eligFh.id) ||
        fhComputed.weeks[1].bench.some((p) => p.id === eligFh.id)
    );
    assert.ok(
      !fhComputed.weeks[2].starting.some((p) => p.id === eligFh.id) &&
        !fhComputed.weeks[2].bench.some((p) => p.id === eligFh.id)
    );
  }

  // Triple Captain in GW17 boosts projected xP over baseline GW17
  const beforeTcXP = fhComputed.weeks[2].projectedXP;
  plan = toggleChipInGw(plan, 17, '3xc');
  const tcComputed = computeMultiGwPlan(plan, teams, fixtures);
  assert.ok(tcComputed.weeks[2].projectedXP > beforeTcXP);

  // Bench Boost in GW20 (2nd half!) boosts projected xP over baseline GW20
  const beforeBbXP = tcComputed.weeks[5].projectedXP;
  plan = toggleChipInGw(plan, 20, 'bboost');
  const bbComputed = computeMultiGwPlan(plan, teams, fixtures);
  assert.ok(bbComputed.weeks[5].projectedXP > beforeBbXP);

  // Wildcard in GW18: preserves FTs from GW18 -> GW19 and incurs 0 hit even with extra transfers
  let wcPlan = toggleChipInGw(plan, 18, 'wildcard');
  const w18State = bbComputed.weeks[3];
  const eligWc1 = getEligibleReplacements({
    allPlayers: players,
    squadPlayers: [...w18State.starting, ...w18State.bench],
    outPlayer: w18State.starting[1],
    bank: w18State.bank,
    teams,
    fixtures,
    targetGw: 18,
  })[0];
  wcPlan = planTransferInGw(wcPlan, 18, w18State.starting[1].id, eligWc1);
  const wcComputed = computeMultiGwPlan(wcPlan, teams, fixtures);
  assert.equal(wcComputed.weeks[3].hitCost, 0);
  assert.equal(
    wcComputed.weeks[4].freeTransfersAvailable,
    wcComputed.weeks[3].freeTransfersAvailable
  ); // Preserved on Wildcard!

  // Set base FTs = 2 removes the -4 hit in GW15
  plan = setPlanBaseFreeTransfers(plan, 2);
  const ft2Computed = computeMultiGwPlan(plan, teams, fixtures);
  assert.equal(ft2Computed.weeks[0].hitCost, 0);

  // Reset GW16 restores GW16 overrides while keeping GW15; Undo & Reset Full work cleanly
  const afterReset16 = resetGwPlan(plan, 16);
  assert.equal(afterReset16.overridesByGw[16], undefined);
  assert.ok(afterReset16.overridesByGw[15]);

  const afterUndo = undoMultiGwPlan(afterReset16);
  assert.ok(afterUndo.overridesByGw[16]);

  const afterCaptain = planCaptainInGw(plan, 15, hitComputed.weeks[0].starting[5].id);
  const capComputed = computeMultiGwPlan(afterCaptain, teams, fixtures);
  assert.equal(
    capComputed.weeks[0].starting.find((p) => p.is_captain)?.id,
    hitComputed.weeks[0].starting[5].id
  );

  const cleared = resetFullPlan(plan);
  assert.deepEqual(cleared.overridesByGw, {});
});

test('computeLeagueEffectiveOwnership & filterLeagueEoRows calculate EO > 100%, Threat, Own (C), and Differentials', () => {
  const playersById = new Map<number, any>([
    [1, { id: 1, web_name: 'Haaland', team: 2, element_type: 4, now_cost: 150, code: 101 }],
    [2, { id: 2, web_name: 'Salah', team: 3, element_type: 3, now_cost: 130, code: 102 }],
    [3, { id: 3, web_name: 'Watkins', team: 5, element_type: 4, now_cost: 90, code: 103 }],
    [4, { id: 4, web_name: 'Rogers', team: 5, element_type: 3, now_cost: 55, code: 104 }],
  ]);
  const teamsById = new Map<number, any>([
    [2, { id: 2, short_name: 'MCI' }],
    [3, { id: 3, short_name: 'LIV' }],
    [5, { id: 5, short_name: 'AVL' }],
  ]);

  // 4 managers sampled:
  // Haaland: owned by all 4 (2 captains w/ 2x, 1 TC w/ 3x, 1 normal 1x) -> sumMult = 2+2+3+1 = 8 -> 200% EO, 100% Own, 75% Capt!
  // Salah: owned by 2 (1 starter 1x, 1 benched BB 1x) -> sumMult = 2 -> 50% EO, 50% Own, 0% Capt!
  // Watkins: owned by 1 (1x) -> 25% EO -> User owns as (C)
  // Rogers: owned by 1 (0x benched, no BB) -> 0% EO -> User differential (<25%)!
  const managerPicksList = [
    {
      active_chip: '3xc',
      picks: [
        { element: 1, multiplier: 3, is_captain: true },
        { element: 2, multiplier: 1, is_captain: false },
      ],
    },
    {
      active_chip: null,
      picks: [
        { element: 1, multiplier: 2, is_captain: true },
        { element: 3, multiplier: 1, is_captain: false },
      ],
    },
    {
      active_chip: 'bboost',
      picks: [
        { element: 1, multiplier: 2, is_captain: true },
        { element: 2, multiplier: 0, is_captain: false }, // BB counts benched pick as 1x!
      ],
    },
    {
      active_chip: null,
      picks: [
        { element: 1, multiplier: 1, is_captain: false },
        { element: 4, multiplier: 0, is_captain: false },
      ],
    },
  ];

  // User owns Haaland (not C), Watkins (C), Rogers; does NOT own Salah (75% EO -> Threat!)
  const myPicks = [
    { element: 1, multiplier: 1, is_captain: false },
    { element: 3, multiplier: 2, is_captain: true },
    { element: 4, multiplier: 1, is_captain: false },
  ];

  const rows = computeLeagueEffectiveOwnership({
    managerPicksList,
    myPicks,
    playersById,
    teamsById,
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  assert.equal(byId.get(1)?.ownershipPct, 100);
  assert.equal(byId.get(1)?.captaincyPct, 75);
  assert.equal(byId.get(1)?.effectiveOwnershipPct, 200);
  assert.equal(byId.get(1)?.userStatus, 'owned');

  assert.equal(byId.get(2)?.effectiveOwnershipPct, 50);
  assert.equal(byId.get(2)?.userStatus, 'threat'); // Not owned & >= 50% EO

  assert.equal(byId.get(3)?.userStatus, 'owned_captain');
  assert.equal(byId.get(4)?.effectiveOwnershipPct, 0);

  const myOwnedIds = new Set(myPicks.map((p) => p.element));
  const threats = filterLeagueEoRows(rows, 'threats', myOwnedIds);
  assert.deepEqual(threats.map((r) => r.id), [2]);

  const diffs = filterLeagueEoRows(rows, 'differentials', myOwnedIds);
  assert.deepEqual(diffs.map((r) => r.id), [4]); // Watkins has 25% EO (not < 25%), Rogers has 0%
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignFixtureProvisionalBonus,
  buildDreamTeamPitchData,
  buildLiveMatchdayMap,
  resolveMatchdayStatus,
  simulateAutoSubs,
} from '../liveMatchdayEngine';

test('assignFixtureProvisionalBonus handles normal order and all official BPS tie rules', () => {
  // Normal 3, 2, 1
  const normal = assignFixtureProvisionalBonus([
    { id: 1, bps: 45 },
    { id: 2, bps: 38 },
    { id: 3, bps: 32 },
    { id: 4, bps: 29 },
  ]);
  assert.equal(normal.get(1), 3);
  assert.equal(normal.get(2), 2);
  assert.equal(normal.get(3), 1);
  assert.equal(normal.get(4), undefined);

  // Tie for 1st: 3, 3, 1 (no 2 awarded)
  const tieFirst = assignFixtureProvisionalBonus([
    { id: 10, bps: 42 },
    { id: 11, bps: 42 },
    { id: 12, bps: 31 },
    { id: 13, bps: 20 },
  ]);
  assert.equal(tieFirst.get(10), 3);
  assert.equal(tieFirst.get(11), 3);
  assert.equal(tieFirst.get(12), 1);
  assert.equal(tieFirst.get(13), undefined);

  // Tie for 2nd: 3, 2, 2 (no 1 awarded)
  const tieSecond = assignFixtureProvisionalBonus([
    { id: 20, bps: 50 },
    { id: 21, bps: 35 },
    { id: 22, bps: 35 },
    { id: 23, bps: 30 },
  ]);
  assert.equal(tieSecond.get(20), 3);
  assert.equal(tieSecond.get(21), 2);
  assert.equal(tieSecond.get(22), 2);
  assert.equal(tieSecond.get(23), undefined);

  // Tie for 3rd: 3, 2, 1, 1
  const tieThird = assignFixtureProvisionalBonus([
    { id: 30, bps: 48 },
    { id: 31, bps: 39 },
    { id: 32, bps: 28 },
    { id: 33, bps: 28 },
    { id: 34, bps: 20 },
  ]);
  assert.equal(tieThird.get(30), 3);
  assert.equal(tieThird.get(31), 2);
  assert.equal(tieThird.get(32), 1);
  assert.equal(tieThird.get(33), 1);
  assert.equal(tieThird.get(34), undefined);
});

test('buildLiveMatchdayMap adds provisional bonus only when official bonus is unconfirmed', () => {
  const playersById = new Map<number, any>([
    [1, { id: 1, team: 1, element_type: 3 }],
    [2, { id: 2, team: 1, element_type: 4 }],
    [3, { id: 3, team: 2, element_type: 2 }],
  ]);

  const gwFixtures = [
    {
      id: 500,
      event: 15,
      team_h: 1,
      team_a: 2,
      started: true,
      finished: true,
      kickoff_time: '2026-12-12T15:00:00Z',
    },
  ];

  const liveDataUnconfirmed = {
    elements: [
      {
        id: 1,
        stats: { total_points: 8, bps: 44, bonus: 0, minutes: 90 },
        explain: [{ fixture: 500, stats: [{ identifier: 'bps', value: 44 }] }],
      },
      {
        id: 2,
        stats: { total_points: 6, bps: 36, bonus: 0, minutes: 90 },
        explain: [{ fixture: 500, stats: [{ identifier: 'bps', value: 36 }] }],
      },
      {
        id: 3,
        stats: { total_points: 6, bps: 31, bonus: 0, minutes: 90 },
        explain: [{ fixture: 500, stats: [{ identifier: 'bps', value: 31 }] }],
      },
    ],
  };

  const pendingMap = buildLiveMatchdayMap(
    liveDataUnconfirmed,
    gwFixtures,
    playersById,
    { status: [{ event: 15, date: '2026-12-12', bonus_added: false }] },
    15
  );
  assert.equal(pendingMap.get(1)?.provisionalBonus, 3);
  assert.equal(pendingMap.get(1)?.liveTotalPoints, 11);
  assert.equal(pendingMap.get(2)?.provisionalBonus, 2);
  assert.equal(pendingMap.get(3)?.provisionalBonus, 1);

  const statusPending = resolveMatchdayStatus(
    { id: 15, is_current: true, data_checked: false, finished: false },
    { status: [{ event: 15, date: '2026-12-12', bonus_added: false }] },
    gwFixtures,
    pendingMap
  );
  assert.equal(statusPending.kind, 'live_provisional');

  // Once official bonus_added === true, do NOT double-add provisional bonus
  const confirmedMap = buildLiveMatchdayMap(
    liveDataUnconfirmed,
    gwFixtures,
    playersById,
    { status: [{ event: 15, date: '2026-12-12', bonus_added: true }] },
    15
  );
  assert.equal(confirmedMap.get(1)?.provisionalBonus, 0);
  assert.equal(confirmedMap.get(1)?.liveTotalPoints, 8);
});

test('simulateAutoSubs enforces valid FPL formations, GK swaps, C->VC handover, and skips Bench Boost', () => {
  // Squad arranged in 3-4-3 (minimum 3 DEF).
  // Starting GK (101) = 0 mins (finished) -> swaps with Bench GK (112, 90 mins).
  // Starting DEF (102) = 0 mins (finished) -> must skip Bench FWD (113, 90 mins) to keep 3 DEF, and sub Bench DEF (114, 90 mins)!
  // Captain MID (105) = 0 mins (finished) -> hands armband (2x) to VC FWD (109).
  const playersById = new Map<number, any>([
    [101, { id: 101, team: 1, element_type: 1 }],
    [102, { id: 102, team: 1, element_type: 2 }],
    [103, { id: 103, team: 2, element_type: 2 }],
    [104, { id: 104, team: 2, element_type: 2 }],
    [105, { id: 105, team: 1, element_type: 3 }],
    [106, { id: 106, team: 2, element_type: 3 }],
    [107, { id: 107, team: 2, element_type: 3 }],
    [108, { id: 108, team: 2, element_type: 3 }],
    [109, { id: 109, team: 2, element_type: 4 }],
    [110, { id: 110, team: 2, element_type: 4 }],
    [111, { id: 111, team: 2, element_type: 4 }],
    [112, { id: 112, team: 2, element_type: 1 }], // Bench GK
    [113, { id: 113, team: 2, element_type: 4 }], // Bench Slot 1 (FWD) - illegal to replace DEF in 3-4-3
    [114, { id: 114, team: 2, element_type: 2 }], // Bench Slot 2 (DEF) - legal!
    [115, { id: 115, team: 2, element_type: 3 }], // Bench Slot 3 (MID)
  ]);

  const gwFixtures = [
    { id: 1, event: 15, team_h: 1, team_a: 2, started: true, finished: true },
  ];

  const liveMatchdayMap = new Map<number, any>([
    [101, { id: 101, officialPoints: 0, provisionalBonus: 0, liveTotalPoints: 0, bps: 0, officialBonus: 0, minutes: 0 }],
    [102, { id: 102, officialPoints: 0, provisionalBonus: 0, liveTotalPoints: 0, bps: 0, officialBonus: 0, minutes: 0 }],
    [103, { id: 103, officialPoints: 6, provisionalBonus: 0, liveTotalPoints: 6, bps: 22, officialBonus: 0, minutes: 90 }],
    [104, { id: 104, officialPoints: 6, provisionalBonus: 0, liveTotalPoints: 6, bps: 21, officialBonus: 0, minutes: 90 }],
    [105, { id: 105, officialPoints: 0, provisionalBonus: 0, liveTotalPoints: 0, bps: 0, officialBonus: 0, minutes: 0 }],
    [106, { id: 106, officialPoints: 5, provisionalBonus: 0, liveTotalPoints: 5, bps: 20, officialBonus: 0, minutes: 90 }],
    [107, { id: 107, officialPoints: 3, provisionalBonus: 0, liveTotalPoints: 3, bps: 15, officialBonus: 0, minutes: 90 }],
    [108, { id: 108, officialPoints: 2, provisionalBonus: 0, liveTotalPoints: 2, bps: 12, officialBonus: 0, minutes: 90 }],
    [109, { id: 109, officialPoints: 9, provisionalBonus: 3, liveTotalPoints: 12, bps: 45, officialBonus: 0, minutes: 90 }],
    [110, { id: 110, officialPoints: 2, provisionalBonus: 0, liveTotalPoints: 2, bps: 10, officialBonus: 0, minutes: 90 }],
    [111, { id: 111, officialPoints: 2, provisionalBonus: 0, liveTotalPoints: 2, bps: 10, officialBonus: 0, minutes: 90 }],
    [112, { id: 112, officialPoints: 7, provisionalBonus: 0, liveTotalPoints: 7, bps: 26, officialBonus: 0, minutes: 90 }],
    [113, { id: 113, officialPoints: 11, provisionalBonus: 0, liveTotalPoints: 11, bps: 30, officialBonus: 0, minutes: 90 }],
    [114, { id: 114, officialPoints: 6, provisionalBonus: 0, liveTotalPoints: 6, bps: 24, officialBonus: 0, minutes: 90 }],
    [115, { id: 115, officialPoints: 8, provisionalBonus: 0, liveTotalPoints: 8, bps: 25, officialBonus: 0, minutes: 90 }],
  ]);

  const basePicks = [
    ...Array.from({ length: 11 }, (_, idx) => ({
      element: 101 + idx,
      position: idx + 1,
      multiplier: 101 + idx === 105 ? 2 : 1,
      is_captain: 101 + idx === 105,
      is_vice_captain: 101 + idx === 109,
    })),
    { element: 112, position: 12, multiplier: 0, is_captain: false, is_vice_captain: false },
    { element: 113, position: 13, multiplier: 0, is_captain: false, is_vice_captain: false },
    { element: 114, position: 14, multiplier: 0, is_captain: false, is_vice_captain: false },
    { element: 115, position: 15, multiplier: 0, is_captain: false, is_vice_captain: false },
  ];

  const sim = simulateAutoSubs({
    picksData: {
      active_chip: null,
      automatic_subs: [],
      entry_history: { event_transfers_cost: 4 },
      picks: basePicks,
    },
    playersById,
    gwFixtures,
    liveMatchdayMap,
  });

  const byEl = new Map(sim.effectivePicks.map((p) => [p.element, p]));
  // GK subbed
  assert.equal(byEl.get(101)?.autoSubStatus, 'subbed_out');
  assert.equal(byEl.get(112)?.autoSubStatus, 'subbed_in');
  // Bench FWD (113) skipped; Bench DEF (114) subbed in for Starter DEF (102)
  assert.equal(byEl.get(102)?.autoSubStatus, 'subbed_out');
  assert.equal(byEl.get(113)?.autoSubStatus, null);
  assert.equal(byEl.get(114)?.autoSubStatus, 'subbed_in');
  // Starter MID (105) replaced by Bench MID (115) & C handed to VC (109 -> 2x)
  assert.equal(byEl.get(105)?.autoSubStatus, 'subbed_out');
  assert.equal(byEl.get(115)?.autoSubStatus, 'subbed_in');
  assert.equal(byEl.get(109)?.effectiveMultiplier, 2);
  assert.equal(byEl.get(109)?.effectivePoints, 24); // (9 + 3 BPS) * 2
  assert.equal(sim.autoSubCount, 3);
  assert.equal(sim.hitCost, 4);

  // Bench Boost skips auto-subs and counts all 15 players
  const bbSim = simulateAutoSubs({
    picksData: {
      active_chip: 'bboost',
      automatic_subs: [],
      entry_history: { event_transfers_cost: 0 },
      picks: basePicks,
    },
    playersById,
    gwFixtures,
    liveMatchdayMap,
  });
  assert.equal(bbSim.autoSubCount, 0);
  assert.ok(bbSim.effectivePicks.every((p) => p.autoSubStatus === null));
  assert.ok(bbSim.effectivePicks.every((p) => p.effectiveMultiplier >= 1));
});

test('buildDreamTeamPitchData formats Dream Team into pitch rows and total points', () => {
  const playersById = new Map<number, any>(
    [
      { id: 1, web_name: 'Raya', team: 1, element_type: 1, code: 10 },
      { id: 2, web_name: 'Gabriel', team: 1, element_type: 2, code: 11 },
      { id: 3, web_name: 'Saliba', team: 1, element_type: 2, code: 12 },
      { id: 4, web_name: 'Gvardiol', team: 2, element_type: 2, code: 13 },
      { id: 5, web_name: 'Salah', team: 3, element_type: 3, code: 14 },
      { id: 6, web_name: 'Palmer', team: 4, element_type: 3, code: 15 },
      { id: 7, web_name: 'Saka', team: 1, element_type: 3, code: 16 },
      { id: 8, web_name: 'Mbeumo', team: 5, element_type: 3, code: 17 },
      { id: 9, web_name: 'Haaland', team: 2, element_type: 4, code: 18 },
      { id: 10, web_name: 'Isak', team: 6, element_type: 4, code: 19 },
      { id: 11, web_name: 'Watkins', team: 7, element_type: 4, code: 20 },
    ].map((p) => [p.id, p])
  );
  const teamsById = new Map<number, any>([
    [1, { id: 1, short_name: 'ARS' }],
    [2, { id: 2, short_name: 'MCI' }],
    [3, { id: 3, short_name: 'LIV' }],
    [4, { id: 4, short_name: 'CHE' }],
    [5, { id: 5, short_name: 'BRE' }],
    [6, { id: 6, short_name: 'NEW' }],
    [7, { id: 7, short_name: 'AVL' }],
  ]);

  const dt = buildDreamTeamPitchData(
    {
      top_player: { id: 5, points: 18 },
      team: [
        { element: 1, points: 9, position: 1 },
        { element: 2, points: 12, position: 2 },
        { element: 3, points: 8, position: 3 },
        { element: 4, points: 11, position: 4 },
        { element: 5, points: 18, position: 5 },
        { element: 6, points: 15, position: 6 },
        { element: 7, points: 14, position: 7 },
        { element: 8, points: 10, position: 8 },
        { element: 9, points: 13, position: 9 },
        { element: 10, points: 12, position: 10 },
        { element: 11, points: 11, position: 11 },
      ],
    },
    playersById,
    teamsById
  );

  assert.ok(dt);
  assert.equal(dt!.formation, '3-4-3');
  assert.equal(dt!.totalPoints, 133);
  assert.equal(dt!.topPlayer?.web_name, 'Salah');
  assert.equal(dt!.topPlayer?.points, 18);
  assert.equal(dt!.midfielders.find((m) => m.id === 5)?.is_captain, true);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { optimizeTeam } from '../fplCalculations';
import {
  enrichPicksWithInferredPurchasePrice,
  recommendTransfers,
  resolveSellingPrice,
  type SquadPickRaw,
} from '../transferEngine';
import {
  buildXPContext,
  calculateCaptaincyScore,
  calculateMatchupMultipliers,
  calculateMultiHorizonXP,
  calculateMinutesModel,
  calculatePlayerXP,
  expectedGoalsConcededPenalty,
  formatNextOpponent,
  type FPLFixtureRaw,
  type FPLPlayerRaw,
  type FPLTeamRaw,
} from '../xpEngine';

function createTeams(): FPLTeamRaw[] {
  return [
    {
      id: 1,
      short_name: 'ARS',
      strength_attack_home: 1320,
      strength_attack_away: 1280,
      strength_defence_home: 1340,
      strength_defence_away: 1290,
    },
    {
      id: 2,
      short_name: 'SHU',
      strength_attack_home: 980,
      strength_attack_away: 940,
      strength_defence_home: 960,
      strength_defence_away: 930,
    },
    {
      id: 3,
      short_name: 'MCI',
      strength_attack_home: 1350,
      strength_attack_away: 1320,
      strength_defence_home: 1310,
      strength_defence_away: 1270,
    },
    {
      id: 4,
      short_name: 'BOU',
      strength_attack_home: 1100,
      strength_attack_away: 1080,
      strength_defence_home: 1090,
      strength_defence_away: 1060,
    },
    {
      id: 5,
      short_name: 'EVE',
      strength_attack_home: 1060,
      strength_attack_away: 1030,
      strength_defence_home: 1120,
      strength_defence_away: 1090,
    },
    {
      id: 6,
      short_name: 'BHA',
      strength_attack_home: 1160,
      strength_attack_away: 1140,
      strength_defence_home: 1130,
      strength_defence_away: 1100,
    },
  ];
}

function makePlayer(overrides: Partial<FPLPlayerRaw> = {}): FPLPlayerRaw {
  return {
    id: 100,
    web_name: 'Starter',
    team: 1,
    element_type: 3,
    now_cost: 80,
    status: 'a',
    chance_of_playing_next_round: null,
    minutes: 900,
    form: '5.5',
    total_points: 60,
    bonus: 8,
    ict_index: '75.0',
    expected_goals_per_90: 0.4,
    expected_assists_per_90: 0.25,
    expected_goals_conceded_per_90: 0.9,
    saves_per_90: 0,
    penalties_order: null,
    corners_and_indirect_freekicks_order: null,
    direct_freekicks_order: null,
    ...overrides,
  };
}

function createStandardFixtures(startGw = 11): FPLFixtureRaw[] {
  const fixtures: FPLFixtureRaw[] = [];
  // Finished fixtures for teamCompletedGamesMap (10 finished games each)
  for (let gw = 1; gw <= 10; gw++) {
    fixtures.push(
      { id: gw * 10 + 1, event: gw, team_h: 1, team_a: 2, finished: true, team_h_difficulty: 2, team_a_difficulty: 5 },
      { id: gw * 10 + 2, event: gw, team_h: 3, team_a: 4, finished: true, team_h_difficulty: 2, team_a_difficulty: 5 },
      { id: gw * 10 + 3, event: gw, team_h: 5, team_a: 6, finished: true, team_h_difficulty: 3, team_a_difficulty: 3 }
    );
  }
  // Upcoming fixtures for GW11..GW15
  for (let offset = 0; offset < 5; offset++) {
    const gw = startGw + offset;
    fixtures.push(
      { id: gw * 100 + 1, event: gw, team_h: 1, team_a: 2, finished: false, team_h_difficulty: 2, team_a_difficulty: 5 },
      { id: gw * 100 + 2, event: gw, team_h: 3, team_a: 4, finished: false, team_h_difficulty: 2, team_a_difficulty: 4 },
      { id: gw * 100 + 3, event: gw, team_h: 5, team_a: 6, finished: false, team_h_difficulty: 3, team_a_difficulty: 3 }
    );
  }
  return fixtures;
}

test('DGW sums xP across both fixtures and BGW returns 0 xP', () => {
  const teams = createTeams();
  const baseFixtures = createStandardFixtures(11);
  // Add a second fixture for Team 1 in GW11 (DGW), and remove Team 5's fixture in GW11 (BGW)
  const dgwBgwFixtures = baseFixtures
    .filter((f) => !(f.event === 11 && (f.team_h === 5 || f.team_a === 5)))
    .concat({
      id: 9999,
      event: 11,
      team_h: 1,
      team_a: 4,
      finished: false,
      team_h_difficulty: 2,
      team_a_difficulty: 4,
    });

  const sgwCtx = buildXPContext(teams, baseFixtures, 11);
  const dgwCtx = buildXPContext(teams, dgwBgwFixtures, 11);

  const playerTeam1 = makePlayer({ id: 1, team: 1 });
  const playerTeam5 = makePlayer({ id: 2, team: 5 });

  const sgwXP = calculatePlayerXP(playerTeam1, 11, sgwCtx);
  const dgwXP = calculatePlayerXP(playerTeam1, 11, dgwCtx);
  const bgwXP = calculatePlayerXP(playerTeam5, 11, dgwCtx);
  const multiTeam1 = calculateMultiHorizonXP(playerTeam1, 11, dgwCtx, 5);
  const multiTeam5 = calculateMultiHorizonXP(playerTeam5, 11, dgwCtx, 5);

  assert.equal(sgwXP.fixtureCount, 1);
  assert.equal(sgwXP.isDouble, false);

  assert.equal(dgwXP.fixtureCount, 2);
  assert.equal(dgwXP.isDouble, true);
  assert.ok(dgwXP.xp > sgwXP.xp * 1.5, `Expected DGW xP (${dgwXP.xp}) to sum across both fixtures (> ${sgwXP.xp * 1.5})`);
  assert.deepEqual(multiTeam1.dgwGameweeks, [11]);
  assert.equal(multiTeam1.hasDGW, true);

  assert.equal(bgwXP.fixtureCount, 0);
  assert.equal(bgwXP.isBlank, true);
  assert.equal(bgwXP.xp, 0);
  assert.deepEqual(multiTeam5.bgwGameweeks, [11]);
  assert.equal(multiTeam5.hasBGW, true);
});

test('Availability and minutes model handles injured, suspended, nailed starters, and element-summary cache', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);

  const injured = makePlayer({ id: 10, status: 'i', chance_of_playing_next_round: 0 });
  const suspended = makePlayer({ id: 11, status: 's', chance_of_playing_next_round: 0 });
  const nailed = makePlayer({ id: 12, status: 'a', minutes: 880 });
  const rotation = makePlayer({ id: 13, status: 'a', minutes: 350 });

  const ctxWithSummaries = buildXPContext(teams, fixtures, 11, {
    13: {
      history: [
        { round: 6, minutes: 90 },
        { round: 7, minutes: 85 },
        { round: 8, minutes: 90 },
        { round: 9, minutes: 90 },
        { round: 10, minutes: 88 },
      ],
    },
  });

  const injXP = calculatePlayerXP(injured, 11, ctxWithSummaries);
  const susXP = calculatePlayerXP(suspended, 11, ctxWithSummaries);
  const nailedMins = calculateMinutesModel(nailed, 11, ctxWithSummaries);
  const cachedRecentMins = calculateMinutesModel(rotation, 11, ctxWithSummaries);

  assert.equal(injXP.xp, 0);
  assert.equal(susXP.xp, 0);
  assert.ok(nailedMins.p60 >= 0.9, `Expected nailed p60 >= 0.90, got ${nailedMins.p60}`);
  assert.ok(
    cachedRecentMins.p60 >= 0.95,
    `Expected cached last-5 nailed starter p60 >= 0.95, got ${cachedRecentMins.p60}`
  );

  // Without summary cache, low-minute rotation player scales down proportionally
  const ctxNoCache = buildXPContext(teams, fixtures, 11);
  const uncachedRotationMins = calculateMinutesModel(rotation, 11, ctxNoCache);
  assert.ok(
    uncachedRotationMins.p60 < nailedMins.p60,
    `Expected rotation p60 (${uncachedRotationMins.p60}) < nailed p60 (${nailedMins.p60})`
  );
});

test('Bayesian shrinkage prevents 10-minute cameo outliers from getting inflated xP', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);
  const ctx = buildXPContext(teams, fixtures, 11);

  const cameoOutlier = makePlayer({
    id: 20,
    web_name: 'Cameo',
    minutes: 10,
    expected_goals_per_90: 9.0,
    expected_assists_per_90: 4.5,
    form: '2.0',
    bonus: 0,
  });

  const establishedStarter = makePlayer({
    id: 21,
    web_name: 'Established',
    minutes: 870,
    expected_goals_per_90: 0.55,
    expected_assists_per_90: 0.3,
    form: '6.5',
    bonus: 10,
  });

  const cameoXP = calculatePlayerXP(cameoOutlier, 11, ctx);
  const starterXP = calculatePlayerXP(establishedStarter, 11, ctx);

  assert.ok(
    cameoXP.xp < starterXP.xp,
    `Expected cameo outlier xP (${cameoXP.xp}) < starter xP (${starterXP.xp})`
  );
  assert.ok(cameoXP.xp < 2.0, `Expected 10-min cameo xP < 2.0, got ${cameoXP.xp}`);
});

test('Set-piece bonus, matchup strength multipliers, GK saves, and CS points apply properly', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);
  const ctx = buildXPContext(teams, fixtures, 11);

  const nonTaker = makePlayer({ id: 30, penalties_order: null });
  const penTaker = makePlayer({ id: 31, penalties_order: 1 });

  const nonTakerXP = calculatePlayerXP(nonTaker, 11, ctx);
  const penTakerXP = calculatePlayerXP(penTaker, 11, ctx);
  const expectedDiff = Math.round(0.55 * nonTakerXP.pPlay * 100) / 100;

  assert.ok(
    Math.abs(penTakerXP.xp - nonTakerXP.xp - expectedDiff) <= 0.03,
    `Expected penalty taker diff ~${expectedDiff}, got ${penTakerXP.xp - nonTakerXP.xp}`
  );

  // Matchup multipliers clamped smoothly in [0.70, 1.45]
  const strongTeam = teams[0]; // ARS
  const weakOpp = teams[1]; // SHU
  const easyMatchup = calculateMatchupMultipliers(strongTeam, weakOpp, true, ctx.leagueAvgStrength);
  const hardMatchup = calculateMatchupMultipliers(weakOpp, strongTeam, false, ctx.leagueAvgStrength);

  assert.ok(easyMatchup.attackMultiplier >= 1.0 && easyMatchup.attackMultiplier <= 1.45);
  assert.ok(hardMatchup.attackMultiplier >= 0.7 && hardMatchup.attackMultiplier < easyMatchup.attackMultiplier);

  // GK saves & DEF clean sheet points
  const gk = makePlayer({
    id: 32,
    element_type: 1,
    saves_per_90: 3.6,
    expected_goals_per_90: 0,
    expected_assists_per_90: 0,
    expected_goals_conceded_per_90: 0.7,
  });
  const gkXP = calculatePlayerXP(gk, 11, ctx);
  assert.ok(gkXP.breakdown[0].savesXP > 0.8, `Expected GK savesXP > 0.8, got ${gkXP.breakdown[0].savesXP}`);
  assert.ok(gkXP.breakdown[0].cleanSheetXP > 1.0, `Expected GK cleanSheetXP > 1.0, got ${gkXP.breakdown[0].cleanSheetXP}`);
});

test('Captaincy ranking penalizes rotation risks (p60 < 0.70) against nailed starters', () => {
  const highRiskCaptainScore = calculateCaptaincyScore({
    playerId: 1,
    gameweek: 11,
    xp: 6.8,
    isBlank: false,
    isDouble: false,
    fixtureCount: 1,
    effectiveDifficulty: 2,
    pPlay: 0.85,
    p60: 0.45,
    expectedMinutes: 55,
    xGPer90: 0.6,
    xAPer90: 0.2,
    xGIPer90: 0.8,
    breakdown: [],
  });

  const nailedCaptainScore = calculateCaptaincyScore({
    playerId: 2,
    gameweek: 11,
    xp: 6.7,
    isBlank: false,
    isDouble: false,
    fixtureCount: 1,
    effectiveDifficulty: 2,
    pPlay: 0.96,
    p60: 0.92,
    expectedMinutes: 88,
    xGPer90: 0.55,
    xAPer90: 0.25,
    xGIPer90: 0.8,
    breakdown: [],
  });

  assert.ok(
    nailedCaptainScore > highRiskCaptainScore,
    `Expected nailed score (${nailedCaptainScore}) > rotation risk (${highRiskCaptainScore})`
  );
});

test('optimizeTeam selects highest-xP valid formation and marks captain/vice-captain', () => {
  const squad = [
    { id: 1, web_name: 'GK1', position: 'GK', predicted_points: 4.5, captain_score: 4.5 },
    { id: 2, web_name: 'GK2', position: 'GK', predicted_points: 2.0, captain_score: 2.0 },
    { id: 3, web_name: 'DEF1', position: 'DEF', predicted_points: 5.5, captain_score: 5.5 },
    { id: 4, web_name: 'DEF2', position: 'DEF', predicted_points: 5.2, captain_score: 5.2 },
    { id: 5, web_name: 'DEF3', position: 'DEF', predicted_points: 5.0, captain_score: 5.0 },
    { id: 6, web_name: 'DEF4', position: 'DEF', predicted_points: 4.8, captain_score: 4.8 },
    { id: 7, web_name: 'DEF5', position: 'DEF', predicted_points: 4.6, captain_score: 4.6 },
    { id: 8, web_name: 'MID1', position: 'MID', predicted_points: 7.4, captain_score: 7.4 },
    { id: 9, web_name: 'MID2', position: 'MID', predicted_points: 6.8, captain_score: 6.8 },
    { id: 10, web_name: 'MID3', position: 'MID', predicted_points: 6.2, captain_score: 6.2 },
    { id: 11, web_name: 'MID4', position: 'MID', predicted_points: 5.8, captain_score: 5.8 },
    { id: 12, web_name: 'MID5', position: 'MID', predicted_points: 2.1, captain_score: 2.1 },
    { id: 13, web_name: 'FWD1', position: 'FWD', predicted_points: 6.9, captain_score: 6.9 },
    { id: 14, web_name: 'FWD2', position: 'FWD', predicted_points: 2.4, captain_score: 2.4 },
    { id: 15, web_name: 'FWD3', position: 'FWD', predicted_points: 1.9, captain_score: 1.9 },
  ] as any[];

  // Best formation here is 4-4-2 or 5-4-1 (5 DEFs + 4 MIDs + 1 FWD = 5-4-1 beats 3-4-3 because DEF4=4.8, DEF5=4.6 > FWD2=2.4, FWD3=1.9)
  const optimized = optimizeTeam(squad);
  const startingDefs = optimized.starting.filter((p) => p.position === 'DEF').length;
  const startingMids = optimized.starting.filter((p) => p.position === 'MID').length;
  const startingFwds = optimized.starting.filter((p) => p.position === 'FWD').length;

  assert.equal(optimized.starting.length, 11);
  assert.equal(optimized.bench.length, 4);
  assert.equal(`${startingDefs}-${startingMids}-${startingFwds}`, '5-4-1');
  assert.equal(optimized.captain.id, 8);
  assert.equal(optimized.viceCaptain.id, 13);
  assert.equal(optimized.captain.is_captain, true);
  assert.equal(optimized.viceCaptain.is_vice_captain, true);
});

test('optimizeTeam excludes injured/suspended starters, pins bench GK in slot 1, sorts outfield bench by xP, and favors nailed captain', () => {
  const squad = [
    { id: 1, web_name: 'GK_Hurt', position: 'GK', status: 'i', predicted_points: 5.5, captain_score: 5.5, p_60: 0.9 },
    { id: 2, web_name: 'GK_Fit', position: 'GK', status: 'a', predicted_points: 4.1, captain_score: 4.1, p_60: 0.95 },
    { id: 3, web_name: 'DEF1', position: 'DEF', status: 'a', predicted_points: 5.1, captain_score: 5.1, p_60: 0.92 },
    { id: 4, web_name: 'DEF2', position: 'DEF', status: 'a', predicted_points: 4.9, captain_score: 4.9, p_60: 0.9 },
    { id: 5, web_name: 'DEF3', position: 'DEF', status: 'a', predicted_points: 4.5, captain_score: 4.5, p_60: 0.9 },
    { id: 6, web_name: 'DEF4', position: 'DEF', status: 'a', predicted_points: 4.2, captain_score: 4.2, p_60: 0.9 },
    { id: 7, web_name: 'DEF_Susp', position: 'DEF', status: 's', predicted_points: 6.2, captain_score: 6.2, p_60: 0.9 },
    { id: 8, web_name: 'MID_RotRisk', position: 'MID', status: 'a', predicted_points: 7.5, captain_score: 6.2, p_60: 0.55 },
    { id: 9, web_name: 'MID_Nailed', position: 'MID', status: 'a', predicted_points: 7.1, captain_score: 7.4, p_60: 0.93 },
    { id: 10, web_name: 'MID3', position: 'MID', status: 'a', predicted_points: 5.4, captain_score: 5.4, p_60: 0.88 },
    { id: 11, web_name: 'MID4', position: 'MID', status: 'a', predicted_points: 3.3, captain_score: 3.3, p_60: 0.8 },
    { id: 12, web_name: 'MID_Unavail', position: 'MID', status: 'u', predicted_points: 6.8, captain_score: 6.8, p_60: 0.9 },
    { id: 13, web_name: 'FWD1', position: 'FWD', status: 'a', predicted_points: 6.5, captain_score: 6.5, p_60: 0.89 },
    { id: 14, web_name: 'FWD2', position: 'FWD', status: 'a', predicted_points: 5.3, captain_score: 5.3, p_60: 0.85 },
    { id: 15, web_name: 'FWD3', position: 'FWD', status: 'a', predicted_points: 3.9, captain_score: 3.9, p_60: 0.82 },
  ] as any[];

  const optimized = optimizeTeam(squad);

  // Healthy GK starts; injured GK sits in Bench Slot 1
  assert.equal(optimized.starting.find((p) => p.position === 'GK')?.id, 2);
  assert.equal(optimized.bench[0].id, 1);

  // Suspended/unavailable high-xP players excluded from XI when healthy replacements exist
  const starterIds = new Set(optimized.starting.map((p) => p.id));
  assert.equal(starterIds.has(7), false);
  assert.equal(starterIds.has(12), false);

  // Outfield bench (slots 2-4 = indices 1..3) strictly sorted descending by predicted_points
  assert.ok(optimized.bench[1].predicted_points >= optimized.bench[2].predicted_points);
  assert.ok(optimized.bench[2].predicted_points >= optimized.bench[3].predicted_points);

  // Captain favors nailed starter (MID_Nailed p60=0.93) over rotation risk (MID_RotRisk p60=0.55)
  assert.equal(optimized.captain.id, 9);
  assert.equal(optimized.viceCaptain.id, 8);
});

test('Transfer engine enforces selling_price + bank, position match, and max-3-per-club', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);

  // Squad already has 3 players from Team 3 (MCI): ids 101, 102, 103
  const squadPlayers: FPLPlayerRaw[] = [
    makePlayer({ id: 101, web_name: 'MCI_GK', team: 3, element_type: 1, now_cost: 55, minutes: 900 }),
    makePlayer({ id: 102, web_name: 'MCI_DEF', team: 3, element_type: 2, now_cost: 60, minutes: 900 }),
    makePlayer({ id: 103, web_name: 'MCI_FWD', team: 3, element_type: 4, now_cost: 140, minutes: 900, expected_goals_per_90: 0.85, penalties_order: 1 }),
    // Outgoing injured MID on Team 5 (worth 70 now_cost, but selling_price = 65 -> with bank 5, budget = 70, NOT 75!)
    makePlayer({ id: 104, web_name: 'OUT_MID', team: 5, element_type: 3, now_cost: 70, status: 'i', chance_of_playing_next_round: 0, minutes: 400 }),
    makePlayer({ id: 105, web_name: 'ARS_MID1', team: 1, element_type: 3, now_cost: 80, minutes: 900 }),
    makePlayer({ id: 106, web_name: 'ARS_MID2', team: 1, element_type: 3, now_cost: 75, minutes: 900 }),
    makePlayer({ id: 107, web_name: 'BOU_MID', team: 4, element_type: 3, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 108, web_name: 'BHA_MID', team: 6, element_type: 3, now_cost: 60, minutes: 900 }),
    makePlayer({ id: 109, web_name: 'ARS_DEF', team: 1, element_type: 2, now_cost: 60, minutes: 900 }),
    makePlayer({ id: 110, web_name: 'BOU_DEF', team: 4, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 111, web_name: 'BHA_DEF', team: 6, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 112, web_name: 'SHU_GK', team: 2, element_type: 1, now_cost: 40, minutes: 900 }),
    makePlayer({ id: 113, web_name: 'EVE_DEF', team: 5, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 114, web_name: 'BOU_FWD', team: 4, element_type: 4, now_cost: 60, minutes: 900 }),
    makePlayer({ id: 115, web_name: 'EVE_FWD', team: 5, element_type: 4, now_cost: 60, minutes: 900 }),
  ];

  // Candidate market players:
  // 201: MCI MID (cost 65, huge xP) -> BLOCKED by max-3-per-club when selling Team 5 player!
  // 202: ARS MID (cost 70, also 3 ARS players already in squad 105,106,109 -> BLOCKED!)
  // 203: BOU MID (cost 75, high xP) -> Affordable ONLY if using now_cost (70+5=75), MUST BE BLOCKED because selling_price=65 + bank=5 = 70!
  // 204: BHA MID (cost 70, strong xP) -> VALID! (BHA has 2 players 108, 111 -> adding 204 makes 3, cost 70 <= 70)
  const marketPlayers: FPLPlayerRaw[] = [
    makePlayer({ id: 201, web_name: 'MCI_STAR', team: 3, element_type: 3, now_cost: 65, minutes: 900, expected_goals_per_90: 0.7, expected_assists_per_90: 0.5 }),
    makePlayer({ id: 202, web_name: 'ARS_STAR', team: 1, element_type: 3, now_cost: 70, minutes: 900, expected_goals_per_90: 0.65, expected_assists_per_90: 0.45 }),
    makePlayer({ id: 203, web_name: 'TOO_EXPENSIVE', team: 4, element_type: 3, now_cost: 75, minutes: 900, expected_goals_per_90: 0.65, expected_assists_per_90: 0.45 }),
    makePlayer({ id: 204, web_name: 'VALID_BHA', team: 6, element_type: 3, now_cost: 70, minutes: 900, expected_goals_per_90: 0.45, expected_assists_per_90: 0.35 }),
  ];

  const picks: SquadPickRaw[] = squadPlayers.map((p, idx) => ({
    element: p.id,
    position: idx + 1,
    multiplier: idx < 11 ? 1 : 0,
    purchase_price: p.id === 104 ? 60 : p.now_cost,
    selling_price: p.id === 104 ? 65 : p.now_cost,
  }));

  // Verify 50% sell-on calculation fallback too
  assert.equal(resolveSellingPrice({ purchase_price: 60 }, squadPlayers[3]), 65);

  const result = recommendTransfers({
    players: [...squadPlayers, ...marketPlayers],
    teams,
    fixtures,
    currentGameweek: 11,
    picks,
    bank: 5,
    freeTransfers: 1,
    positionFilter: 'MID',
  });

  assert.ok(result.singleTransfers.length > 0);
  const topRec = result.singleTransfers[0];
  assert.equal(topRec.sell.id, 104);
  assert.equal(topRec.buy.id, 204, `Expected VALID_BHA (204), got ${topRec.buy.web_name} (${topRec.buy.id})`);
  assert.equal(topRec.sell.element_type, topRec.buy.element_type);
});

test('Transfer engine respects -4 hit thresholds and protects core assets', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);

  const squadPlayers: FPLPlayerRaw[] = [
    makePlayer({ id: 1, team: 1, element_type: 1, now_cost: 50, minutes: 900 }),
    makePlayer({ id: 2, team: 1, element_type: 2, now_cost: 55, minutes: 900 }),
    makePlayer({ id: 3, team: 3, element_type: 2, now_cost: 55, minutes: 900 }),
    makePlayer({ id: 4, team: 4, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 5, team: 5, element_type: 3, now_cost: 75, minutes: 900, expected_goals_per_90: 0.45, expected_assists_per_90: 0.35, form: '2.0' }), // Core asset with brief form dip
    makePlayer({ id: 6, team: 6, element_type: 3, now_cost: 75, minutes: 900, expected_goals_per_90: 0.25, expected_assists_per_90: 0.15 }),
    makePlayer({ id: 7, team: 4, element_type: 3, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 8, team: 5, element_type: 3, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 9, team: 6, element_type: 4, now_cost: 75, minutes: 900 }),
    makePlayer({ id: 10, team: 4, element_type: 4, now_cost: 75, minutes: 900 }),
    makePlayer({ id: 11, team: 5, element_type: 4, now_cost: 65, minutes: 900 }),
    // Playing bench
    makePlayer({ id: 12, team: 2, element_type: 1, now_cost: 40, minutes: 900 }),
    makePlayer({ id: 13, team: 2, element_type: 2, now_cost: 40, minutes: 900 }),
    makePlayer({ id: 14, team: 2, element_type: 3, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 15, team: 2, element_type: 4, now_cost: 45, minutes: 900 }),
  ];

  // Candidate giving ~+5.5 xP over 5 GWs (good for FT >= 3.5, NOT enough for -4 hit < 7.5 when bench cover exists)
  const moderateUpgrade = makePlayer({
    id: 50,
    web_name: 'ModUpgrade',
    team: 3,
    element_type: 3,
    now_cost: 75,
    minutes: 900,
    expected_goals_per_90: 0.45,
    expected_assists_per_90: 0.3,
  });

  const picks: SquadPickRaw[] = squadPlayers.map((p, idx) => ({
    element: p.id,
    position: idx + 1,
    multiplier: idx < 11 ? 1 : 0,
    selling_price: p.now_cost,
  }));

  // 0 free transfers -> should NOT recommend a -4 hit when net gain < 7.5 and bench has cover
  const noFtOutput = recommendTransfers({
    players: [...squadPlayers, moderateUpgrade],
    teams,
    fixtures,
    currentGameweek: 11,
    picks,
    bank: 0,
    freeTransfers: 0,
  });

  const coreEval = noFtOutput.sellCandidates.find((c) => c.player.id === 5);
  assert.equal(coreEval?.isProtectedCore, true);
  assert.ok(
    noFtOutput.singleTransfers.every((rec) => rec.netGain5GW >= 7.5),
    'When freeTransfers === 0 and bench has playing cover, only moves >= 7.5 xP should be recommended'
  );
});

test('2-Transfer Combo finds downgrade + upgrade unlocking a premium target', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);

  const squadPlayers: FPLPlayerRaw[] = [
    makePlayer({ id: 1, team: 1, element_type: 1, now_cost: 50, minutes: 900 }),
    makePlayer({ id: 2, team: 1, element_type: 2, now_cost: 55, minutes: 900 }),
    makePlayer({ id: 3, team: 4, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 4, team: 5, element_type: 2, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 5, team: 6, element_type: 2, now_cost: 45, minutes: 900 }),
    // Expensive injured FWD (105) + cheap MID (55)
    makePlayer({ id: 6, web_name: 'InjuredPrem', team: 5, element_type: 4, now_cost: 105, status: 'i', chance_of_playing_next_round: 0, minutes: 400 }),
    makePlayer({ id: 7, web_name: 'WeakMid', team: 1, element_type: 3, now_cost: 55, minutes: 900, expected_goals_per_90: 0.05, expected_assists_per_90: 0.05, form: '1.5' }),
    makePlayer({ id: 8, team: 4, element_type: 3, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 9, team: 6, element_type: 3, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 10, team: 4, element_type: 4, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 11, team: 3, element_type: 4, now_cost: 65, minutes: 900 }),
    makePlayer({ id: 12, team: 2, element_type: 1, now_cost: 40, minutes: 900 }),
    makePlayer({ id: 13, team: 2, element_type: 2, now_cost: 40, minutes: 900 }),
    makePlayer({ id: 14, team: 5, element_type: 3, now_cost: 45, minutes: 900 }),
    makePlayer({ id: 15, team: 2, element_type: 4, now_cost: 45, minutes: 900 }),
  ];

  // Cheap playing FWD (55) frees 50 (5.0m) -> upgrades WeakMid (55) to 105 PremiumMid!
  const cheapFwd = makePlayer({
    id: 301,
    web_name: 'BudgetFwd',
    team: 6,
    element_type: 4,
    now_cost: 55,
    minutes: 900,
    expected_goals_per_90: 0.35,
    expected_assists_per_90: 0.1,
  });
  const premiumMid = makePlayer({
    id: 302,
    web_name: 'PremiumMid',
    team: 3,
    element_type: 3,
    now_cost: 105,
    minutes: 900,
    expected_goals_per_90: 0.75,
    expected_assists_per_90: 0.45,
    penalties_order: 1,
    form: '8.5',
  });

  const picks: SquadPickRaw[] = squadPlayers.map((p, idx) => ({
    element: p.id,
    position: idx + 1,
    multiplier: idx < 11 ? 1 : 0,
    selling_price: p.now_cost,
  }));

  const output = recommendTransfers({
    players: [...squadPlayers, cheapFwd, premiumMid],
    teams,
    fixtures,
    currentGameweek: 11,
    picks,
    bank: 0,
    freeTransfers: 2,
  });

  assert.ok(output.doubleTransfers.length > 0, 'Expected at least one 2-transfer combo');
  const topCombo = output.doubleTransfers[0];
  const buyIds = topCombo.legs.map((l) => l.buy.id);
  assert.ok(buyIds.includes(301) && buyIds.includes(302), `Expected combo to include 301 & 302, got ${buyIds.join(', ')}`);
  assert.ok(topCombo.combinedBuyPrice <= topCombo.combinedSellPrice, 'Combo must satisfy combined budget');
  assert.equal(topCombo.hitJustified, false, '2 free transfers should not flag a hit');
});

test('formatNextOpponent formats home, away, DGW, and BGW cleanly', () => {
  const teams = createTeams();
  const baseFixtures = createStandardFixtures(11).filter(
    (f) => !(f.event === 11 && (f.team_h === 5 || f.team_a === 5))
  );
  // Add extra GW11 fixture for Team 1 (ARS) -> DGW vs SHU and BOU
  baseFixtures.push({
    id: 8888,
    event: 11,
    team_h: 1,
    team_a: 4,
    finished: false,
    team_h_difficulty: 2,
    team_a_difficulty: 4,
  });

  const ctx = buildXPContext(teams, baseFixtures, 11);

  const dgwOpp = formatNextOpponent(1, 11, ctx);
  const awayOpp = formatNextOpponent(2, 11, ctx);
  const bgwOpp = formatNextOpponent(5, 11, ctx);

  assert.equal(dgwOpp.isDouble, true);
  assert.equal(dgwOpp.label, 'SHU / BOU');
  assert.equal(awayOpp.label, 'ARS (A)');
  assert.equal(awayOpp.fdr, 5);
  assert.equal(bgwOpp.isBlank, true);
  assert.equal(bgwOpp.label, 'BGW');
});

test('Form & Momentum Protection Guard protects fit in-form stars (form >= 5.5) unless BGW or >= 6.5 xP with 2+ tough fixtures', () => {
  const teams = createTeams();
  const fixtures = createStandardFixtures(11);

  const inFormStar = makePlayer({
    id: 401,
    web_name: 'InFormStar',
    team: 6, // BHA: moderate FDR 3 fixtures away at EVE
    element_type: 3,
    now_cost: 80,
    status: 'a',
    minutes: 900,
    form: '6.8',
    expected_goals_per_90: 0.35,
    expected_assists_per_90: 0.25,
  });

  const coldPoorPlayer = makePlayer({
    id: 402,
    web_name: 'ColdMid',
    team: 2, // SHU: FDR 5 away at ARS
    element_type: 3,
    now_cost: 80,
    status: 'a',
    minutes: 900,
    form: '2.1',
    expected_goals_per_90: 0.08,
    expected_assists_per_90: 0.08,
  });

  const fillerSquad: FPLPlayerRaw[] = [
    makePlayer({ id: 403, team: 1, element_type: 1, now_cost: 50, form: '6.0' }),
    makePlayer({ id: 404, team: 1, element_type: 2, now_cost: 55, form: '6.0' }),
    makePlayer({ id: 405, team: 3, element_type: 2, now_cost: 55, form: '6.0' }),
    makePlayer({ id: 406, team: 6, element_type: 2, now_cost: 50, form: '6.0' }),
    makePlayer({ id: 407, team: 5, element_type: 3, now_cost: 70, form: '6.0' }),
    makePlayer({ id: 408, team: 4, element_type: 3, now_cost: 70, form: '6.0' }),
    makePlayer({ id: 409, team: 1, element_type: 4, now_cost: 75, form: '6.0' }),
    makePlayer({ id: 410, team: 3, element_type: 4, now_cost: 75, form: '6.0' }),
    makePlayer({ id: 411, team: 5, element_type: 4, now_cost: 70, form: '6.0' }),
    makePlayer({ id: 412, team: 5, element_type: 1, now_cost: 45, form: '5.5' }),
    makePlayer({ id: 413, team: 4, element_type: 2, now_cost: 45, form: '5.5' }),
    makePlayer({ id: 414, team: 2, element_type: 2, now_cost: 45, form: '5.5' }),
    makePlayer({ id: 415, team: 4, element_type: 4, now_cost: 45, form: '5.5' }),
  ];

  // Market option offering ~+4.5 xP over InFormStar (below 6.5 override)
  const slightlyBetterMid = makePlayer({
    id: 499,
    web_name: 'ModerateUpgrade',
    team: 3, // MCI
    element_type: 3,
    now_cost: 80,
    minutes: 900,
    form: '6.0',
    expected_goals_per_90: 0.45,
    expected_assists_per_90: 0.3,
  });

  const allSquad = [inFormStar, coldPoorPlayer, ...fillerSquad];
  const picks: SquadPickRaw[] = allSquad.map((p, idx) => ({
    element: p.id,
    position: idx + 1,
    multiplier: idx < 11 ? 1 : 0,
    selling_price: p.now_cost,
  }));

  const output = recommendTransfers({
    players: [...allSquad, slightlyBetterMid],
    teams,
    fixtures,
    currentGameweek: 11,
    picks,
    bank: 0,
    freeTransfers: 1,
  });

  const inFormEval = output.sellCandidates.find((c) => c.player.id === 401);
  const coldEval = output.sellCandidates.find((c) => c.player.id === 402);

  assert.equal(inFormEval?.isInFormProtected, true);
  assert.equal(inFormEval?.sellScore, 0);
  assert.ok((coldEval?.sellScore ?? 0) > 0);
  assert.equal(
    output.singleTransfers.some((rec) => rec.sell.id === 401),
    false,
    'In-form star should NOT be recommended to sell for a moderate upgrade'
  );
  assert.equal(
    output.singleTransfers[0]?.sell.id,
    402,
    'Cold-form player with tough fixtures should be prioritized for sale'
  );
});

test('Quick Win #5: smooth Poisson GC penalty, DEFCON upside, new-signing starts, and inferred 50% selling price', () => {
  // Smooth Poisson penalty has no step-cliff at 2.0 and penalizes lambda = 1.5 smoothly
  const pen05 = expectedGoalsConcededPenalty(0.5);
  const pen15 = expectedGoalsConcededPenalty(1.5);
  const pen25 = expectedGoalsConcededPenalty(2.5);
  assert.ok(pen05 < 0 && pen15 < pen05 && pen25 < pen15, 'Poisson GC penalty must be strictly decreasing');

  const teams = createTeams();
  const fixtures = createStandardFixtures(11); // 10 finished team games
  const ctx = buildXPContext(teams, fixtures, 11);

  // DEF with strong defensive contributions outscores identical DEF without defcon
  const defNoDefcon = makePlayer({
    id: 501,
    team: 1,
    element_type: 2,
    minutes: 900,
    defensive_contribution_per_90: 0,
  });
  const defWithDefcon = makePlayer({
    id: 502,
    team: 1,
    element_type: 2,
    minutes: 900,
    defensive_contribution_per_90: 11.2,
  });
  const xpNoDefcon = calculatePlayerXP(defNoDefcon, 11, ctx);
  const xpWithDefcon = calculatePlayerXP(defWithDefcon, 11, ctx);
  assert.ok((xpWithDefcon.breakdown[0].defconXP ?? 0) > 0.3);
  assert.ok(xpWithDefcon.xp > xpNoDefcon.xp);

  // Mid-season signing with 2 starts (180 mins) out of 10 team games keeps strong p60
  const newSigning = makePlayer({
    id: 503,
    team: 1,
    element_type: 3,
    minutes: 180,
    starts: 2,
    form: '6.2',
  });
  const signingMinutes = calculateMinutesModel(newSigning, 11, ctx);
  assert.ok(signingMinutes.p60 >= 0.75, `Expected signing p60 >= 0.75, got ${signingMinutes.p60}`);

  // Inferred purchase_price from transfers applies 50% profit rule
  const riser = makePlayer({ id: 504, now_cost: 90 });
  const enriched = enrichPicksWithInferredPurchasePrice(
    [{ element: 504, position: 1, multiplier: 1 }],
    [{ event: 5, element_in: 504, element_in_cost: 80 }]
  );
  assert.equal(resolveSellingPrice(enriched[0], riser), 85); // 80 + floor((90-80)/2) = 85
});

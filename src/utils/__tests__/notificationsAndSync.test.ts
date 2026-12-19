import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPlannedNotifications,
  buildTestNotificationPayload,
  DEFAULT_NOTIFICATION_PREFS,
} from '../notificationPlanner';
import {
  computeUserTeamFingerprint,
  extractManagerIdentity,
} from '../userTeamSync';

test('buildPlannedNotifications strictly guards team-dependent alerts when no teamId is linked', () => {
  const nowMs = Date.parse('2026-12-10T10:00:00Z');
  const events = [
    {
      id: 16,
      is_current: false,
      is_next: true,
      deadline_time: '2026-12-12T11:30:00Z',
    },
    {
      id: 19,
      is_current: false,
      is_next: false,
      deadline_time: '2026-12-30T18:00:00Z',
    },
  ];
  const fixtures = [
    {
      id: 1,
      event: 16,
      team_h: 2,
      team_a: 5,
      kickoff_time: '2026-12-13T16:30:00Z',
      started: false,
    },
  ];
  const players = [{ id: 411, web_name: 'Haaland', team: 2 }];

  const unlinked = buildPlannedNotifications({
    nowMs,
    prefs: DEFAULT_NOTIFICATION_PREFS,
    language: 'en',
    teamId: null,
    events,
    fixtures,
    players,
    userTeam: null,
    managerHistory: null,
    freeTransfers: 1,
  });

  // Only generic deadlines (24h, 2h, 45m) + gw_finalized; NO chip_expiry or captain_kickoff
  assert.ok(unlinked.some((n) => n.category === 'deadline_24h'));
  assert.ok(unlinked.some((n) => n.category === 'deadline_2h'));
  assert.ok(unlinked.some((n) => n.category === 'deadline_45m'));
  assert.ok(unlinked.some((n) => n.category === 'gw_finalized'));
  assert.equal(
    unlinked.some((n) => n.category === 'chip_expiry'),
    false
  );
  assert.equal(
    unlinked.some((n) => n.category === 'captain_kickoff'),
    false
  );
  assert.ok(
    unlinked
      .filter((n) => n.category.startsWith('deadline_'))
      .every((n) => n.data.route === 'Fixtures')
  );

  const testUnlinked = buildTestNotificationPayload({
    teamId: '',
    language: 'ar',
    nextGw: 16,
  });
  assert.equal(testUnlinked.data.route, 'Fixtures');
});

test('buildPlannedNotifications generates personalized deadline, GW19 chip expiry, captain kickoff, and rank alerts when linked', () => {
  const nowMs = Date.parse('2026-12-10T10:00:00Z');
  const events = [
    {
      id: 16,
      is_current: false,
      is_next: true,
      deadline_time: '2026-12-12T11:30:00Z',
    },
    {
      id: 19,
      is_current: false,
      is_next: false,
      deadline_time: '2026-12-30T18:00:00Z',
    },
  ];
  const fixtures = [
    {
      id: 1,
      event: 16,
      team_h: 2,
      team_a: 5,
      kickoff_time: '2026-12-13T16:30:00Z',
      started: false,
    },
  ];
  const players = [{ id: 411, web_name: 'Haaland', team: 2 }];
  const userTeam = {
    picks: [{ element: 411, position: 11, multiplier: 2, is_captain: true }],
  };
  const managerHistory = {
    chips: [{ name: 'wildcard', event: 6 }],
  };

  const linked = buildPlannedNotifications({
    nowMs,
    prefs: DEFAULT_NOTIFICATION_PREFS,
    language: 'en',
    teamId: '1565727',
    events,
    fixtures,
    players,
    userTeam,
    managerHistory,
    freeTransfers: 2,
  });

  const d24 = linked.find((n) => n.category === 'deadline_24h')!;
  assert.ok(d24.body.includes('2 FT'));
  assert.ok(d24.body.includes('Haaland'));
  assert.equal(d24.data.route, 'MyTeam');

  const chip = linked.find((n) => n.category === 'chip_expiry')!;
  assert.ok(chip);
  assert.equal(chip.data.route, 'DraftsAndChips');
  assert.equal(chip.body.includes('Wildcard'), false); // Already used in GW6
  assert.ok(chip.body.includes('Triple Captain'));

  const cap = linked.find((n) => n.category === 'captain_kickoff')!;
  assert.ok(cap);
  assert.equal(cap.data.route, 'Points');
  assert.equal(
    cap.triggerAtMs,
    Date.parse('2026-12-13T16:30:00Z') - 15 * 60_000
  );

  const fin = linked.find((n) => n.category === 'gw_finalized')!;
  assert.ok(fin);
  assert.equal(fin.data.route, 'Leagues');

  const testLinked = buildTestNotificationPayload({
    teamId: '1565727',
    language: 'en',
    nextGw: 16,
    captainName: 'Haaland',
    freeTransfers: 2,
  });
  assert.equal(testLinked.data.route, 'MyTeam');
  assert.ok(testLinked.body.includes('Haaland'));
});

test('extractManagerIdentity and computeUserTeamFingerprint detect API changes accurately', () => {
  const entry = {
    player_first_name: 'Mohmed',
    player_last_name: 'Seddig',
    name: 'SanFPL XI',
  };
  const identity = extractManagerIdentity(entry)!;
  assert.equal(identity.firstName, 'Mohmed');
  assert.equal(identity.fullName, 'Mohmed Seddig');
  assert.equal(identity.teamName, 'SanFPL XI');

  const userTeamA = {
    active_chip: null,
    entry_history: {
      event: 14,
      bank: 13,
      event_transfers: 1,
      event_transfers_cost: 0,
    },
    picks: [
      { element: 411, position: 11, multiplier: 2, is_captain: true, is_vice_captain: false },
      { element: 100, position: 1, multiplier: 1, is_captain: false, is_vice_captain: true },
    ],
  };

  // Same data with re-ordered picks array produces identical fingerprint
  const userTeamReordered = {
    ...userTeamA,
    picks: [userTeamA.picks[1], userTeamA.picks[0]],
  };

  const fpA = computeUserTeamFingerprint({
    teamId: '1565727',
    gameweek: 14,
    managerEntry: entry,
    userTeam: userTeamA,
  });
  const fpB = computeUserTeamFingerprint({
    teamId: '1565727',
    gameweek: 14,
    managerEntry: entry,
    userTeam: userTeamReordered,
  });
  assert.equal(fpA, fpB);

  // Changed bank / captain changes fingerprint
  const fpChanged = computeUserTeamFingerprint({
    teamId: '1565727',
    gameweek: 14,
    managerEntry: entry,
    userTeam: {
      ...userTeamA,
      entry_history: { ...userTeamA.entry_history, bank: 15 },
    },
  });
  assert.notEqual(fpA, fpChanged);
});

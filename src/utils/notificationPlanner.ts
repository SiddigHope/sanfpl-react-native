import type { Language } from '../i18n/translations';

export type NotificationCategory =
  | 'deadline_24h'
  | 'deadline_2h'
  | 'deadline_45m'
  | 'chip_expiry'
  | 'captain_kickoff'
  | 'gw_finalized';

export interface NotificationPreferences {
  enabled: boolean;
  deadline24h: boolean;
  deadline2h: boolean;
  deadline45m: boolean;
  chipExpiry: boolean;
  captainKickoff: boolean;
  gwFinalized: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  deadline24h: true,
  deadline2h: true,
  deadline45m: true,
  chipExpiry: true,
  captainKickoff: true,
  gwFinalized: true,
};

export interface NotificationRoutePayload {
  route: string;
  params?: Record<string, any>;
}

export interface PlannedNotificationItem {
  id: string;
  category: NotificationCategory;
  triggerAtMs: number;
  title: string;
  body: string;
  data: NotificationRoutePayload;
}

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const FIRST_HALF_CHIPS = ['wildcard', 'freehit', 'bboost', '3xc'] as const;

const CHIP_DISPLAY_EN: Record<string, string> = {
  wildcard: 'Wildcard',
  freehit: 'Free Hit',
  bboost: 'Bench Boost',
  '3xc': 'Triple Captain',
};

const CHIP_DISPLAY_AR: Record<string, string> = {
  wildcard: 'الوايلد كارد',
  freehit: 'الفري هيت',
  bboost: 'بنش بوست',
  '3xc': 'تريبل كابتن',
};

function findNextEvent(events: any[], nowMs: number): any | null {
  if (!Array.isArray(events) || events.length === 0) return null;
  const flaggedNext = events.find((e) => e?.is_next === true);
  if (flaggedNext?.deadline_time) {
    const ms = Date.parse(flaggedNext.deadline_time);
    if (Number.isFinite(ms) && ms > nowMs) return flaggedNext;
  }
  const upcoming = events
    .filter((e) => e?.deadline_time && Date.parse(e.deadline_time) > nowMs)
    .sort((a, b) => Date.parse(a.deadline_time) - Date.parse(b.deadline_time));
  return upcoming[0] ?? flaggedNext ?? null;
}

function getCaptainWebName(
  userTeam: any | null | undefined,
  players: any[]
): string | null {
  const picks = Array.isArray(userTeam?.picks) ? userTeam.picks : [];
  if (picks.length === 0 || !Array.isArray(players) || players.length === 0) {
    return null;
  }
  const capPick = picks.find((p: any) => p?.is_captain);
  if (!capPick) return null;
  const raw = players.find((pl: any) => Number(pl?.id) === Number(capPick.element));
  return raw?.web_name ? String(raw.web_name) : null;
}

function getCaptainPlayer(
  userTeam: any | null | undefined,
  players: any[]
): any | null {
  const picks = Array.isArray(userTeam?.picks) ? userTeam.picks : [];
  if (picks.length === 0 || !Array.isArray(players) || players.length === 0) {
    return null;
  }
  const capPick = picks.find((p: any) => p?.is_captain);
  if (!capPick) return null;
  return (
    players.find((pl: any) => Number(pl?.id) === Number(capPick.element)) ?? null
  );
}

/**
 * Builds deterministic local notifications for deadlines, chip expiry,
 * captain kickoffs, and finalized GW rank updates.
 * Strictly guards team-specific alerts when `!teamId`.
 */
export function buildPlannedNotifications(params: {
  nowMs?: number;
  prefs: NotificationPreferences;
  language: Language;
  teamId: string | null | undefined;
  events: any[];
  fixtures: any[];
  players: any[];
  userTeam?: any | null;
  managerHistory?: any | null;
  freeTransfers?: number;
}): PlannedNotificationItem[] {
  const {
    nowMs = Date.now(),
    prefs,
    language,
    teamId,
    events = [],
    fixtures = [],
    players = [],
    userTeam,
    managerHistory,
    freeTransfers = 1,
  } = params;

  if (!prefs.enabled) return [];

  const hasTeam = Boolean(String(teamId ?? '').trim());
  const isAr = language === 'ar';
  const items: PlannedNotificationItem[] = [];

  const nextEvent = findNextEvent(events, nowMs);
  const currentEvent =
    events.find((e) => e?.is_current === true) ?? nextEvent ?? null;
  const captainName = hasTeam ? getCaptainWebName(userTeam, players) : null;
  const captainPlayer = hasTeam ? getCaptainPlayer(userTeam, players) : null;

  // 1. Gameweek Deadline Alerts (24h, 2h, 45m)
  if (nextEvent?.deadline_time) {
    const deadlineMs = Date.parse(nextEvent.deadline_time);
    const gwNum = Number(nextEvent.id ?? 1);

    if (Number.isFinite(deadlineMs) && deadlineMs > nowMs) {
      const windows: {
        enabled: boolean;
        category: NotificationCategory;
        offsetMs: number;
        enWindow: string;
        arWindow: string;
      }[] = [
        {
          enabled: prefs.deadline24h,
          category: 'deadline_24h',
          offsetMs: 24 * HOUR_MS,
          enWindow: '24 hours',
          arWindow: '24 ساعة',
        },
        {
          enabled: prefs.deadline2h,
          category: 'deadline_2h',
          offsetMs: 2 * HOUR_MS,
          enWindow: '2 hours',
          arWindow: 'ساعتين',
        },
        {
          enabled: prefs.deadline45m,
          category: 'deadline_45m',
          offsetMs: 45 * MINUTE_MS,
          enWindow: '45 minutes',
          arWindow: '45 دقيقة',
        },
      ];

      for (const win of windows) {
        if (!win.enabled) continue;
        const triggerAtMs = deadlineMs - win.offsetMs;
        if (triggerAtMs <= nowMs) continue;

        if (hasTeam) {
          const ftTextEn = `${Math.max(1, freeTransfers)} FT`;
          const capPartEn = captainName ? ` • C: ${captainName}` : '';
          const ftTextAr = `${Math.max(1, freeTransfers)} انتقال`;
          const capPartAr = captainName ? ` • الكابتن: ${captainName}` : '';

          items.push({
            id: `gw${gwNum}-${win.category}`,
            category: win.category,
            triggerAtMs,
            title: isAr
              ? `إغلاق الجولة ${gwNum} خلال ${win.arWindow}`
              : `GW ${gwNum} Deadline in ${win.enWindow}`,
            body: isAr
              ? `لديك ${ftTextAr}${capPartAr} — اضغط لضبط تشكيلتك قبل القفل.`
              : `${ftTextEn} available${capPartEn} — tap to finalize your squad.`,
            data: { route: 'MyTeam' },
          });
        } else {
          items.push({
            id: `gw${gwNum}-${win.category}`,
            category: win.category,
            triggerAtMs,
            title: isAr
              ? `إغلاق الجولة ${gwNum} خلال ${win.arWindow}`
              : `GW ${gwNum} Deadline in ${win.enWindow}`,
            body: isAr
              ? `تُقفل الجولة ${gwNum} خلال ${win.arWindow} — راجع المباريات وأفضل الانتقالات.`
              : `GW ${gwNum} locks in ${win.enWindow} — check fixtures & top transfers.`,
            data: { route: 'Fixtures' },
          });
        }
      }
    }
  }

  // 2. First-half Chip Expiry Alert (GW 1-19 unused chips) — ONLY when teamId is linked
  if (hasTeam && prefs.chipExpiry) {
    const nextGwNum = Number(nextEvent?.id ?? currentEvent?.id ?? 1);
    const gw19 = events.find((e) => Number(e?.id) === 19);
    const gw19DeadlineMs = gw19?.deadline_time
      ? Date.parse(gw19.deadline_time)
      : NaN;

    if (
      nextGwNum <= 19 &&
      Number.isFinite(gw19DeadlineMs) &&
      gw19DeadlineMs > nowMs
    ) {
      const usedFirstHalf = new Set<string>(
        (Array.isArray(managerHistory?.chips) ? managerHistory.chips : [])
          .filter((c: any) => Number(c?.event ?? 0) >= 1 && Number(c?.event ?? 0) <= 19)
          .map((c: any) => String(c?.name || '').toLowerCase())
      );

      const unusedChips = FIRST_HALF_CHIPS.filter((c) => !usedFirstHalf.has(c));
      if (unusedChips.length > 0) {
        const triggerAtMs = gw19DeadlineMs - 48 * HOUR_MS;
        if (triggerAtMs > nowMs) {
          const namesEn = unusedChips.map((c) => CHIP_DISPLAY_EN[c]).join(', ');
          const namesAr = unusedChips.map((c) => CHIP_DISPLAY_AR[c]).join('، ');

          items.push({
            id: 'gw19-chip-expiry',
            category: 'chip_expiry',
            triggerAtMs,
            title: isAr
              ? 'تنبيه انتهاء خواص النصف الأول (جولة 19)'
              : 'GW 19 Chip Expiry Reminder',
            body: isAr
              ? `لا تزال لديك خواص غير مستخدمة: ${namesAr}. استخدمها قبل إغلاق الجولة 19.`
              : `Unused first-half chips: ${namesEn}. Use before GW 19 deadline.`,
            data: { route: 'DraftsAndChips' },
          });
        }
      }
    }
  }

  // 3. Captain Match Kickoff Reminder (15m before) — ONLY when teamId is linked
  if (hasTeam && prefs.captainKickoff && captainPlayer) {
    const targetGw = Number(
      currentEvent && !currentEvent.finished
        ? currentEvent.id
        : nextEvent?.id ?? currentEvent?.id ?? 1
    );
    const capFixtures = (fixtures || [])
      .filter(
        (f: any) =>
          Number(f?.event) === targetGw &&
          (Number(f?.team_h) === Number(captainPlayer.team) ||
            Number(f?.team_a) === Number(captainPlayer.team)) &&
          f?.kickoff_time &&
          !f?.started
      )
      .sort(
        (a: any, b: any) =>
          Date.parse(a.kickoff_time) - Date.parse(b.kickoff_time)
      );

    if (capFixtures.length > 0) {
      const kickoffMs = Date.parse(capFixtures[0].kickoff_time);
      const triggerAtMs = kickoffMs - 15 * MINUTE_MS;
      if (Number.isFinite(triggerAtMs) && triggerAtMs > nowMs) {
        const cName = String(captainPlayer.web_name ?? 'Captain');
        items.push({
          id: `gw${targetGw}-captain-${captainPlayer.id}`,
          category: 'captain_kickoff',
          triggerAtMs,
          title: isAr
            ? `مباراة الكابتن ${cName} بعد 15 دقيقة`
            : `Captain ${cName} kicks off in 15m`,
          body: isAr
            ? `تنطلق مباراة ${cName} قريباً — تابع النقاط المباشرة الآن.`
            : `${cName} is about to kick off in GW ${targetGw} — track live points.`,
          data: { route: 'Points' },
        });
      }
    }
  }

  // 4. GW Finalized & Bonus Confirmed (09:15 UTC morning after final GW fixture)
  if (prefs.gwFinalized) {
    const targetEvent =
      currentEvent && !currentEvent.data_checked
        ? currentEvent
        : nextEvent ?? currentEvent;
    const gwNum = Number(targetEvent?.id ?? 1);
    const gwFixtures = (fixtures || []).filter(
      (f: any) => Number(f?.event) === gwNum && f?.kickoff_time
    );

    let finalKickoffMs = 0;
    for (const f of gwFixtures) {
      const ms = Date.parse(f.kickoff_time);
      if (Number.isFinite(ms) && ms > finalKickoffMs) {
        finalKickoffMs = ms;
      }
    }

    if (finalKickoffMs > 0) {
      const nextMorning = new Date(finalKickoffMs + 24 * HOUR_MS);
      nextMorning.setUTCHours(9, 15, 0, 0);
      const triggerAtMs = nextMorning.getTime();

      if (triggerAtMs > nowMs) {
        items.push({
          id: `gw${gwNum}-finalized`,
          category: 'gw_finalized',
          triggerAtMs,
          title: isAr
            ? `تم اعتماد نقاط الجولة ${gwNum} والبونص`
            : `GW ${gwNum} Points & Bonus Finalized`,
          body: hasTeam
            ? isAr
              ? 'تحديث الترتيب النهائي جاهز — اضغط لمراجعة مراكز الدوريات.'
              : 'Final league ranks are in — tap to check your mini-leagues.'
            : isAr
              ? 'اكتملت نتائج الجولة — اضغط لعرض النتائج والمباريات.'
              : 'All GW results are locked — tap to review scores & fixtures.',
          data: { route: hasTeam ? 'Leagues' : 'Fixtures' },
        });
      }
    }
  }

  items.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
  return items;
}

export function buildTestNotificationPayload(params: {
  teamId: string | null | undefined;
  language: Language;
  nextGw: number;
  captainName?: string | null;
  freeTransfers?: number;
}): {
  title: string;
  body: string;
  data: NotificationRoutePayload;
} {
  const hasTeam = Boolean(String(params.teamId ?? '').trim());
  const isAr = params.language === 'ar';
  const gw = Math.max(1, params.nextGw || 1);

  if (hasTeam) {
    const cap = params.captainName || 'Captain';
    const ft = Math.max(1, params.freeTransfers || 1);
    return {
      title: isAr ? `تذكير تجريبي لجولة ${gw}` : `GW ${gw} Deadline Check`,
      body: isAr
        ? `الكابتن: ${cap} • ${ft} انتقال متاح — اضغط لمراجعة فريقك.`
        : `C: ${cap} • ${ft} FT ready — tap to review My Team.`,
      data: { route: 'MyTeam' },
    };
  }

  return {
    title: isAr ? `تذكير تجريبي لجولة ${gw}` : `GW ${gw} Deadline Check`,
    body: isAr
      ? `راجع مباريات الجولة ${gw} واتجاهات الانتقالات — اضغط للعرض.`
      : `Check upcoming GW ${gw} fixtures and transfer trends — tap to view.`,
    data: { route: 'Fixtures' },
  };
}

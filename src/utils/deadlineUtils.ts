export type UrgencyLevel = 'normal' | 'warning' | 'critical' | 'live';

export interface FPLEventRaw {
  id: number;
  name?: string;
  deadline_time?: string;
  finished?: boolean;
  is_current?: boolean;
  is_next?: boolean;
  is_previous?: boolean;
}

export interface DeadlineSnapshot {
  targetGameweek: number;
  currentGameweek: number;
  deadlineTime: string | null;
  isDeadlinePassedLive: boolean;
  isLiveGameweek: boolean;
  urgency: UrgencyLevel;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSecondsRemaining: number;
}

export function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

export function computeDeadlineSnapshot(
  events: FPLEventRaw[],
  nowMs: number = Date.now()
): DeadlineSnapshot | null {
  const safeEvents = Array.isArray(events) ? events : [];
  if (safeEvents.length === 0) return null;

  const currentEvent = safeEvents.find((e) => e.is_current);
  const isLiveGameweek = Boolean(currentEvent && !currentEvent.finished);

  const nextEvent =
    safeEvents.find((e) => e.is_next) ??
    safeEvents.find(
      (e) =>
        Boolean(e.deadline_time) &&
        new Date(e.deadline_time as string).getTime() > nowMs
    );

  if (!nextEvent || !nextEvent.deadline_time) {
    if (isLiveGameweek && currentEvent) {
      return {
        targetGameweek: currentEvent.id,
        currentGameweek: currentEvent.id,
        deadlineTime: currentEvent.deadline_time ?? null,
        isDeadlinePassedLive: true,
        isLiveGameweek: true,
        urgency: 'live',
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        totalSecondsRemaining: 0,
      };
    }
    return null;
  }

  const deadlineMs = new Date(nextEvent.deadline_time).getTime();
  if (!Number.isFinite(deadlineMs)) return null;

  const diffMs = deadlineMs - nowMs;
  const currentGw = currentEvent?.id ?? nextEvent.id;

  if (diffMs <= 0) {
    return {
      targetGameweek: nextEvent.id,
      currentGameweek: currentGw,
      deadlineTime: nextEvent.deadline_time,
      isDeadlinePassedLive: isLiveGameweek || Boolean(currentEvent?.is_current),
      isLiveGameweek,
      urgency: 'live',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalSecondsRemaining: 0,
    };
  }

  const totalSecondsRemaining = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSecondsRemaining / 86400);
  const hours = Math.floor((totalSecondsRemaining % 86400) / 3600);
  const minutes = Math.floor((totalSecondsRemaining % 3600) / 60);
  const seconds = totalSecondsRemaining % 60;

  let urgency: UrgencyLevel = 'normal';
  if (diffMs <= 2 * 3600 * 1000) {
    urgency = 'critical';
  } else if (diffMs <= 24 * 3600 * 1000) {
    urgency = 'warning';
  }

  return {
    targetGameweek: nextEvent.id,
    currentGameweek: currentGw,
    deadlineTime: nextEvent.deadline_time,
    isDeadlinePassedLive: false,
    isLiveGameweek,
    urgency,
    days,
    hours,
    minutes,
    seconds,
    totalSecondsRemaining,
  };
}

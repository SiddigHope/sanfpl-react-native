export interface FPLEventLike {
  id: number;
  is_current?: boolean;
  is_next?: boolean;
  finished?: boolean;
}

export interface ManagerHistoryCurrentEntry {
  event: number;
  event_transfers?: number;
  event_transfers_cost?: number;
}

export interface ManagerHistoryChip {
  name?: string;
  event: number;
}

export interface ManagerHistoryLike {
  current?: ManagerHistoryCurrentEntry[];
  chips?: ManagerHistoryChip[];
}

/**
 * Resolves the default Gameweek to display on FixturesScreen.
 * Advances past a finished `is_current` Gameweek unless it is the final Gameweek of the season (e.g., GW 38).
 */
export function resolveDefaultFixturesGameweek(
  events: FPLEventLike[] | null | undefined,
  fallbackGw = 1
): number {
  if (!Array.isArray(events) || events.length === 0) {
    return Math.max(1, fallbackGw);
  }

  const lastEventId =
    events.reduce((max, e) => Math.max(max, Number(e.id || 0)), 0) || 38;
  const currentEvent = events.find((e) => e.is_current);

  if (currentEvent) {
    if (currentEvent.finished === true) {
      if (currentEvent.id >= lastEventId) {
        return currentEvent.id;
      }
      const nextEvent = events.find((e) => e.is_next);
      return nextEvent?.id ?? Math.min(lastEventId, currentEvent.id + 1);
    }
    return currentEvent.id;
  }

  const nextEvent = events.find((e) => e.is_next);
  if (nextEvent?.id) {
    return nextEvent.id;
  }

  const lastFinished = events.some((e) => e.id === lastEventId && e.finished);
  if (lastFinished) {
    return lastEventId;
  }

  return Math.max(1, fallbackGw);
}

/**
 * Reconstructs exact available Free Transfers (1..5) from manager history & chips.
 * Wildcard and Free Hit preserve banked transfers under current FPL rules (no consumption, no +1 gain).
 */
export function calculateAvailableFreeTransfers(
  history: ManagerHistoryLike | null | undefined
): number {
  if (!history?.current || history.current.length === 0) {
    return 1;
  }

  const sorted = [...history.current].sort(
    (a, b) => Number(a.event) - Number(b.event)
  );
  const preservedChipEvents = new Set<number>();

  if (Array.isArray(history.chips)) {
    for (const chip of history.chips) {
      const chipName = String(chip.name || '').toLowerCase();
      if (chipName === 'wildcard' || chipName === 'freehit') {
        preservedChipEvents.add(Number(chip.event));
      }
    }
  }

  // Initial squad creation awards 1 FT entering the manager's second Gameweek.
  let freeTransfers = 1;

  for (let i = 1; i < sorted.length; i++) {
    const entry = sorted[i];
    const gw = Number(entry.event);

    if (preservedChipEvents.has(gw)) {
      freeTransfers = Math.max(1, Math.min(5, freeTransfers));
      continue;
    }

    const transfersMade = Math.max(0, Number(entry.event_transfers ?? 0));
    const hitCost = Math.max(0, Number(entry.event_transfers_cost ?? 0));

    if (hitCost > 0) {
      freeTransfers = 1;
    } else {
      const remaining = Math.max(0, freeTransfers - transfersMade);
      freeTransfers = Math.min(5, remaining + 1);
    }
  }

  return Math.max(1, Math.min(5, freeTransfers));
}

/**
 * Formats large transfer counts compactly (e.g. +124.5k, -1.25M) for tabular-nums cells.
 */
export function formatCompactTransfers(value: number, signed = false): string {
  const numeric = Number(value || 0);
  const abs = Math.abs(numeric);
  let formatted: string;

  if (abs >= 1_000_000) {
    formatted = `${(abs / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 1_000) {
    formatted = `${(abs / 1_000).toFixed(1)}k`;
  } else {
    formatted = `${Math.round(abs)}`;
  }

  if (!signed || numeric === 0) {
    return formatted;
  }
  return numeric > 0 ? `+${formatted}` : `-${formatted}`;
}

export const USER_TEAM_CACHE_KEY = 'sanfpl_user_team_v1';
export const TEAM_ID_STORAGE_KEY = '@sanfpl:team_id';

export interface ManagerIdentity {
  firstName: string;
  lastName: string;
  fullName: string;
  teamName: string;
}

export interface UserTeamPersistedSnapshot {
  teamId: string;
  gameweek: number;
  managerEntry: any | null;
  userTeam: any | null;
  managerHistory: any | null;
  managerTransfers: any[];
  bank: number;
  freeTransfers: number;
  fingerprint: string;
  updatedAt: number;
}

/**
 * Extracts original English manager & team identity from `entry/{managerId}/`.
 */
export function extractManagerIdentity(
  managerEntry: any | null | undefined
): ManagerIdentity | null {
  if (!managerEntry || typeof managerEntry !== 'object') return null;

  const firstName = String(managerEntry.player_first_name ?? '').trim();
  const lastName = String(managerEntry.player_last_name ?? '').trim();
  const teamName = String(managerEntry.name ?? '').trim();
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();

  if (!fullName && !teamName) return null;

  return {
    firstName: firstName || teamName,
    lastName,
    fullName: fullName || teamName,
    teamName: teamName || fullName,
  };
}

/**
 * Computes a deterministic fingerprint over squad picks, bank, transfers, chip,
 * and manager profile so background sync only updates state & AsyncStorage when data changed.
 */
export function computeUserTeamFingerprint(params: {
  teamId: string | null | undefined;
  gameweek: number;
  managerEntry?: any | null;
  userTeam?: any | null;
}): string {
  const safeTeamId = String(params.teamId ?? '').trim();
  const entryHistory = params.userTeam?.entry_history ?? {};
  const activeEvent = Number(entryHistory?.event ?? params.gameweek ?? 1);
  const bank = Number(entryHistory?.bank ?? 0);
  const eventTransfers = Number(entryHistory?.event_transfers ?? 0);
  const eventTransfersCost = Number(entryHistory?.event_transfers_cost ?? 0);
  const activeChip = String(params.userTeam?.active_chip ?? '');

  const picksArr = Array.isArray(params.userTeam?.picks)
    ? [...params.userTeam.picks]
    : [];
  picksArr.sort((a: any, b: any) => Number(a?.position ?? 0) - Number(b?.position ?? 0));

  const picksSig = picksArr
    .map(
      (p: any) =>
        `${Number(p?.element ?? 0)}:${Number(p?.position ?? 0)}:${Number(
          p?.multiplier ?? 0
        )}:${p?.is_captain ? 1 : 0}:${p?.is_vice_captain ? 1 : 0}`
    )
    .join(',');

  const teamName = String(params.managerEntry?.name ?? '').trim();
  const firstName = String(params.managerEntry?.player_first_name ?? '').trim();
  const lastName = String(params.managerEntry?.player_last_name ?? '').trim();

  return [
    safeTeamId,
    activeEvent,
    bank,
    eventTransfers,
    eventTransfersCost,
    activeChip,
    teamName,
    firstName,
    lastName,
    picksSig,
  ].join('|');
}

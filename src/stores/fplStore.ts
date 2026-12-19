import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  classifyFplError,
  fetchBootstrapData,
  fetchFixtures,
  fetchManagerEntry as fetchManagerEntryApi,
  fetchManagerHistory as fetchManagerHistoryApi,
  fetchManagerTransfers,
  fetchTeamPicks,
  type FplErrorCode,
} from '../api/fpl';
import { calculateAvailableFreeTransfers } from '../utils/fplHelpers';
import {
  computeUserTeamFingerprint,
  TEAM_ID_STORAGE_KEY,
  USER_TEAM_CACHE_KEY,
  type UserTeamPersistedSnapshot,
} from '../utils/userTeamSync';

const GLOBAL_CACHE_KEY = '@sanfpl:cache:global_v1';

interface Player {
  photo: any;
  value_form: string;
  code: number;
  selected_by_percent: string;
  transfers_out_event: number;
  transfers_in_event: number;
  id: number;
  web_name: string;
  team: number;
  element_type: number;
  now_cost: number;
  form: string;
  total_points: number;
  status: string;
  team_short_name: string;
  [key: string]: any;
}

interface Team {
  id: number;
  name: string;
  short_name: string;
  code?: number;
  [key: string]: any;
}

interface FPLState {
  players: Player[];
  teams: Team[];
  events: any[];
  chips: any[];
  currentGameweek: number;
  nextGameweek: number;
  isLoading: boolean;
  error: string | null;
  errorCode: FplErrorCode | null;
  isUsingCache: boolean;
  userHydrated: boolean;
  userTeamFingerprint: string | null;
  teamId: string | null;
  userTeam: any | null;
  managerEntry: any | null;
  managerHistory: any | null;
  managerTransfers: any[];
  fixtures: any[];
  bank: number;
  freeTransfers: number;
  setTeamId: (id: string) => void;
  hydrateUserData: () => Promise<void>;
  disconnectTeam: () => Promise<void>;
  fetchGlobalData: () => Promise<void>;
  fetchUserTeam: (gameweek: number, options?: { silent?: boolean }) => Promise<void>;
  fetchManagerEntry: () => Promise<void>;
  fetchManagerHistory: () => Promise<void>;
  refreshFixtures: () => Promise<void>;
}

async function persistUserSnapshot(snapshot: UserTeamPersistedSnapshot) {
  try {
    await AsyncStorage.setItem(USER_TEAM_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export const useFPLStore = create<FPLState>((set, get) => ({
  players: [],
  teams: [],
  events: [],
  chips: [],
  currentGameweek: 1,
  nextGameweek: 1,
  isLoading: false,
  error: null,
  errorCode: null,
  isUsingCache: false,
  userHydrated: false,
  userTeamFingerprint: null,
  teamId: null,
  userTeam: null,
  managerEntry: null,
  managerHistory: null,
  managerTransfers: [],
  fixtures: [],
  bank: 0,
  freeTransfers: 1,
  setTeamId: (id) => {
    const trimmed = String(id ?? '').trim();
    if (!trimmed) {
      AsyncStorage.multiRemove([TEAM_ID_STORAGE_KEY, USER_TEAM_CACHE_KEY]).catch(() => {});
      set({
        teamId: null,
        userTeam: null,
        managerEntry: null,
        managerHistory: null,
        managerTransfers: [],
        bank: 0,
        freeTransfers: 1,
        userTeamFingerprint: null,
        userHydrated: true,
      });
      return;
    }

    AsyncStorage.setItem(TEAM_ID_STORAGE_KEY, trimmed).catch(() => {});
    set((state) =>
      state.teamId === trimmed
        ? { ...state, userHydrated: true }
        : {
            teamId: trimmed,
            userTeam: null,
            managerEntry: null,
            managerHistory: null,
            managerTransfers: [],
            bank: 0,
            freeTransfers: 1,
            userTeamFingerprint: null,
            userHydrated: true,
          }
    );
  },

  hydrateUserData: async () => {
    if (get().userHydrated) return;
    try {
      const [rawSnap, legacyTeamId] = await Promise.all([
        AsyncStorage.getItem(USER_TEAM_CACHE_KEY),
        AsyncStorage.getItem(TEAM_ID_STORAGE_KEY),
      ]);

      if (rawSnap) {
        const parsed: UserTeamPersistedSnapshot = JSON.parse(rawSnap);
        const snapTeamId = String(parsed?.teamId ?? '').trim();
        if (snapTeamId && (!legacyTeamId || legacyTeamId === snapTeamId)) {
          set({
            teamId: snapTeamId,
            managerEntry: parsed.managerEntry ?? null,
            userTeam: parsed.userTeam ?? null,
            managerHistory: parsed.managerHistory ?? null,
            managerTransfers: Array.isArray(parsed.managerTransfers)
              ? parsed.managerTransfers
              : [],
            bank: Number(parsed.bank ?? parsed.userTeam?.entry_history?.bank ?? 0),
            freeTransfers: Number(parsed.freeTransfers ?? 1),
            userTeamFingerprint: parsed.fingerprint ?? null,
            userHydrated: true,
          });
          return;
        }
      }

      if (legacyTeamId && legacyTeamId.trim()) {
        set({ teamId: legacyTeamId.trim(), userHydrated: true });
        return;
      }
    } catch {
      // Ignore malformed cached user snapshot
    }
    set({ userHydrated: true });
  },

  disconnectTeam: async () => {
    try {
      await AsyncStorage.multiRemove([TEAM_ID_STORAGE_KEY, USER_TEAM_CACHE_KEY]);
    } catch {
      // Ignore storage errors
    }
    set({
      teamId: null,
      userTeam: null,
      managerEntry: null,
      managerHistory: null,
      managerTransfers: [],
      bank: 0,
      freeTransfers: 1,
      userTeamFingerprint: null,
      userHydrated: true,
    });
  },

  fetchGlobalData: async () => {
    set({ isLoading: true, error: null, errorCode: null });

    // Hydrate cached snapshot immediately for fast cold starts / offline fallback
    if (get().players.length === 0) {
      try {
        const rawCache = await AsyncStorage.getItem(GLOBAL_CACHE_KEY);
        if (rawCache) {
          const parsed = JSON.parse(rawCache);
          if (Array.isArray(parsed?.players) && parsed.players.length > 0) {
            set({
              players: parsed.players,
              teams: Array.isArray(parsed.teams) ? parsed.teams : [],
              events: Array.isArray(parsed.events) ? parsed.events : [],
              chips: Array.isArray(parsed.chips) ? parsed.chips : [],
              fixtures: Array.isArray(parsed.fixtures) ? parsed.fixtures : [],
              currentGameweek: Number(parsed.currentGameweek || 1),
              nextGameweek: Number(parsed.nextGameweek || 1),
              isUsingCache: true,
            });
          }
        }
      } catch {
        // Ignore malformed/unavailable cache
      }
    }

    try {
      const [data, fixturesData] = await Promise.all([
        fetchBootstrapData(),
        fetchFixtures(),
      ]);
      const events = Array.isArray(data?.events) ? data.events : [];
      const currentGw =
        events.find((event: any) => event.is_current)?.id || 1;
      const nextGw =
        events.find((event: any) => event.is_next)?.id ||
        Math.min(38, currentGw + 1);

      const freshPlayers = data.elements || [];
      const freshTeams = data.teams || [];
      const freshChips = Array.isArray(data?.chips) ? data.chips : [];
      const freshFixtures = Array.isArray(fixturesData) ? fixturesData : [];

      set({
        players: freshPlayers,
        teams: freshTeams,
        events,
        chips: freshChips,
        currentGameweek: currentGw,
        nextGameweek: nextGw,
        fixtures: freshFixtures,
        isLoading: false,
        error: null,
        errorCode: null,
        isUsingCache: false,
      });

      try {
        await AsyncStorage.setItem(
          GLOBAL_CACHE_KEY,
          JSON.stringify({
            players: freshPlayers,
            teams: freshTeams,
            events,
            chips: freshChips,
            fixtures: freshFixtures,
            currentGameweek: currentGw,
            nextGameweek: nextGw,
            cachedAt: Date.now(),
          })
        );
      } catch {
        // Ignore storage quota errors (e.g. mobile/web storage limits)
      }
    } catch (err: any) {
      const code = err?.fplErrorCode ?? classifyFplError(err);
      set({
        error: null,
        errorCode: code,
        isUsingCache: get().players.length > 0,
        isLoading: false,
      });
    }
  },

  refreshFixtures: async () => {
    set({ isLoading: true, error: null, errorCode: null });
    try {
      const fixturesData = await fetchFixtures();
      set({
        fixtures: Array.isArray(fixturesData) ? fixturesData : [],
        isLoading: false,
        errorCode: null,
      });
    } catch (err: any) {
      const code = err?.fplErrorCode ?? classifyFplError(err);
      set({
        error: null,
        errorCode: code,
        isLoading: false,
      });
    }
  },

  fetchManagerEntry: async () => {
    const { teamId } = get();
    if (!teamId) return;

    const parsedId = parseInt(teamId, 10);
    if (!Number.isFinite(parsedId)) return;

    const hasCachedEntry =
      get().managerEntry && String(get().managerEntry?.id) === String(parsedId);
    if (!hasCachedEntry) {
      set({ isLoading: true, error: null, errorCode: null });
    }
    try {
      const entry = await fetchManagerEntryApi(parsedId);
      const state = get();
      const nextFp = computeUserTeamFingerprint({
        teamId,
        gameweek: state.currentGameweek,
        managerEntry: entry,
        userTeam: state.userTeam,
      });

      if (nextFp !== state.userTeamFingerprint || !state.managerEntry) {
        set({
          managerEntry: entry,
          userTeamFingerprint: nextFp,
          isLoading: false,
          errorCode: null,
        });
        await persistUserSnapshot({
          teamId,
          gameweek: state.currentGameweek,
          managerEntry: entry,
          userTeam: state.userTeam,
          managerHistory: state.managerHistory,
          managerTransfers: state.managerTransfers,
          bank: state.bank,
          freeTransfers: state.freeTransfers,
          fingerprint: nextFp,
          updatedAt: Date.now(),
        });
      } else {
        set({ isLoading: false, errorCode: null });
      }
    } catch (err: any) {
      const code = err?.fplErrorCode ?? classifyFplError(err);
      set({ error: null, errorCode: code, isLoading: false });
    }
  },

  fetchManagerHistory: async () => {
    const { teamId } = get();
    if (!teamId) return;

    const parsedId = parseInt(teamId, 10);
    if (!Number.isFinite(parsedId)) return;

    try {
      const history = await fetchManagerHistoryApi(parsedId);
      set({
        managerHistory: history,
        freeTransfers: calculateAvailableFreeTransfers(history),
      });
    } catch {
      // Non-fatal: chip strategy falls back to public DGW/BGW analysis
    }
  },

  fetchUserTeam: async (gameweek, options) => {
    const { teamId } = get();
    if (!teamId) return;

    const parsedId = parseInt(teamId, 10);
    if (!Number.isFinite(parsedId)) return;

    const currentSnapshotGw = Number(
      get().userTeam?.entry_history?.event ?? 0
    );
    const hasSameCachedGw =
      Boolean(get().userTeam) && currentSnapshotGw === Number(gameweek);
    const silent = Boolean(options?.silent || hasSameCachedGw);

    if (!silent) {
      set({ isLoading: true, error: null, errorCode: null });
    }

    try {
      const needsEntry =
        !get().managerEntry || String(get().managerEntry?.id) !== String(parsedId);
      const [data, history, entry, transfers] = await Promise.all([
        fetchTeamPicks(parsedId, gameweek),
        fetchManagerHistoryApi(parsedId).catch(() => null),
        needsEntry ? fetchManagerEntryApi(parsedId).catch(() => null) : Promise.resolve(null),
        fetchManagerTransfers(parsedId).catch(() => null),
      ]);

      const state = get();
      const resolvedEntry = entry ?? state.managerEntry;
      const resolvedHistory = history ?? state.managerHistory;
      const resolvedTransfers = Array.isArray(transfers)
        ? transfers
        : state.managerTransfers;
      const resolvedBank = Number(data?.entry_history?.bank ?? 0);
      const resolvedFT = calculateAvailableFreeTransfers(resolvedHistory);

      const nextFingerprint = computeUserTeamFingerprint({
        teamId,
        gameweek,
        managerEntry: resolvedEntry,
        userTeam: data,
      });

      const isUnchanged =
        hasSameCachedGw &&
        nextFingerprint === state.userTeamFingerprint &&
        Boolean(resolvedEntry);

      if (isUnchanged) {
        if (!silent) {
          set({ isLoading: false, errorCode: null });
        }
        return;
      }

      set({
        userTeam: data,
        bank: resolvedBank,
        managerEntry: resolvedEntry,
        managerHistory: resolvedHistory,
        managerTransfers: resolvedTransfers,
        freeTransfers: resolvedFT,
        userTeamFingerprint: nextFingerprint,
        isLoading: false,
        errorCode: null,
      });

      await persistUserSnapshot({
        teamId,
        gameweek,
        managerEntry: resolvedEntry,
        userTeam: data,
        managerHistory: resolvedHistory,
        managerTransfers: resolvedTransfers,
        bank: resolvedBank,
        freeTransfers: resolvedFT,
        fingerprint: nextFingerprint,
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      const code = err?.fplErrorCode ?? classifyFplError(err);
      set({ error: null, errorCode: code, isLoading: false });
    }
  },
}));

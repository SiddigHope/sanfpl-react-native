import axios from 'axios';
import { Platform } from 'react-native';

export const FPL_API_BASE_URL =
  Platform.OS === 'web'
    ? process.env.EXPO_PUBLIC_FPL_API_PROXY || '/fpl-api'
    : 'https://fantasy.premierleague.com/api';

export type FplErrorCode = 'maintenance' | 'rate_limit' | 'network' | 'generic';

export function classifyFplError(error: any): FplErrorCode {
  const status = Number(error?.response?.status ?? 0);
  const rawBody =
    typeof error?.response?.data === 'string'
      ? error.response.data
      : JSON.stringify(error?.response?.data ?? '');

  if (
    status === 503 ||
    rawBody.toLowerCase().includes('game is being updated')
  ) {
    return 'maintenance';
  }
  if (status === 429) {
    return 'rate_limit';
  }
  if (
    !error?.response ||
    error?.code === 'ECONNABORTED' ||
    error?.code === 'ERR_NETWORK'
  ) {
    return 'network';
  }
  return 'generic';
}

const RETRY_DELAYS_MS = [600, 1400] as const;

const api = axios.create({
  baseURL: FPL_API_BASE_URL,
  timeout: 15000,
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config as (typeof error.config & { __retryCount?: number }) | undefined;
    const status = Number(error?.response?.status ?? 0);
    const shouldRetry = Boolean(config) && (status === 429 || !error?.response);

    if (shouldRetry && config) {
      const retryCount = Number(config.__retryCount ?? 0);
      if (retryCount < RETRY_DELAYS_MS.length) {
        config.__retryCount = retryCount + 1;
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAYS_MS[retryCount])
        );
        return api(config);
      }
    }

    if (error && typeof error === 'object') {
      error.fplErrorCode = classifyFplError(error);
    }
    return Promise.reject(error);
  }
);

export const fetchBootstrapData = async () => {
  try {
    const response = await api.get('/bootstrap-static/');
    return response.data;
  } catch (error) {
    console.error('Error fetching bootstrap data:', error);
    throw error;
  }
};

export const fetchTeamPicks = async (teamId: number, gameweek: number) => {
  try {
    const response = await api.get(`/entry/${teamId}/event/${gameweek}/picks/`);
    return response.data;
  } catch (error) {
    console.error('Error fetching team picks:', error);
    throw error;
  }
};

export const fetchManagerEntry = async (teamId: number) => {
  try {
    const response = await api.get(`/entry/${teamId}/`);
    return response.data;
  } catch (error) {
    console.error('Error fetching manager entry:', error);
    throw error;
  }
};

export const fetchManagerHistory = async (teamId: number) => {
  try {
    const response = await api.get(`/entry/${teamId}/history/`);
    return response.data;
  } catch (error) {
    console.error('Error fetching manager history:', error);
    throw error;
  }
};

export const fetchPlayerDetails = async (playerId: number) => {
  try {
    const response = await api.get(`/element-summary/${playerId}/`);
    return response.data;
  } catch (error) {
    console.error('Error fetching player details:', error);
    throw error;
  }
};

export const fetchFixtures = async () => {
  try {
    const response = await api.get('/fixtures/');
    return response.data;
  } catch (error) {
    console.error('Error fetching fixtures:', error);
    throw error;
  }
};

export const fetchFixturesByEvent = async (event: number) => {
  try {
    const response = await api.get(`/fixtures/?event=${event}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching event fixtures:', error);
    throw error;
  }
};

export const fetchFutureFixtures = async () => {
  try {
    const response = await api.get('/fixtures/?future=1');
    return response.data;
  } catch (error) {
    console.error('Error fetching future fixtures:', error);
    throw error;
  }
};

export const fetchSetPieceNotes = async () => {
  try {
    const response = await api.get('/team/set-piece-notes/');
    return response.data;
  } catch (error) {
    console.error('Error fetching set-piece notes:', error);
    throw error;
  }
};

const LIVE_CACHE_TTL_MS = 60_000;
const liveEventCache = new Map<number, { timestamp: number; data: any }>();
let eventStatusCache: { timestamp: number; data: any } | null = null;
const dreamTeamCache = new Map<number, { timestamp: number; data: any }>();

export const fetchEventStatus = async (forceRefresh = false) => {
  if (
    !forceRefresh &&
    eventStatusCache &&
    Date.now() - eventStatusCache.timestamp < LIVE_CACHE_TTL_MS
  ) {
    return eventStatusCache.data;
  }

  try {
    const response = await api.get('/event-status/');
    eventStatusCache = { timestamp: Date.now(), data: response.data };
    return response.data;
  } catch (error) {
    console.error('Error fetching event status:', error);
    throw error;
  }
};

export const fetchDreamTeam = async (gw: number, forceRefresh = false) => {
  const cached = dreamTeamCache.get(gw);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < LIVE_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const response = await api.get(`/dream-team/${gw}/`);
    dreamTeamCache.set(gw, { timestamp: Date.now(), data: response.data });
    return response.data;
  } catch (error) {
    console.error('Error fetching dream team:', error);
    throw error;
  }
};

export const fetchLivePoints = async (gameweek: number) => {
  try {
    const response = await api.get(`/event/${gameweek}/live/`);
    return response.data;
  } catch (error) {
    console.error('Error fetching live points:', error);
    throw error;
  }
};

export const fetchLiveEventElements = async (
  gw: number,
  forceRefresh = false
) => {
  const cached = liveEventCache.get(gw);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < LIVE_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const response = await api.get(`/event/${gw}/live/`);
    liveEventCache.set(gw, { timestamp: Date.now(), data: response.data });
    return response.data;
  } catch (error) {
    console.error('Error fetching live event elements:', error);
    throw error;
  }
};

export const fetchClassicLeagueStandings = async (
  leagueId: number,
  page = 1
) => {
  try {
    const response = await api.get(
      `/leagues-classic/${leagueId}/standings/?page_standings=${page}`
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching classic league standings:', error);
    throw error;
  }
};

export const fetchH2HLeagueStandings = async (leagueId: number, page = 1) => {
  try {
    const response = await api.get(
      `/leagues-h2h/${leagueId}/standings/?page_standings=${page}`
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching H2H league standings:', error);
    throw error;
  }
};

export const fetchH2HLeagueMatches = async (
  leagueId: number,
  page = 1,
  event?: number
) => {
  try {
    const eventParam = event ? `&event=${event}` : '';
    const response = await api.get(
      `/leagues-h2h-matches/league/${leagueId}/?page=${page}${eventParam}`
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching H2H league matches:', error);
    throw error;
  }
};

export const fetchManagerTransfers = async (teamId: number) => {
  try {
    const response = await api.get(`/entry/${teamId}/transfers/`);
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error('Error fetching manager transfers:', error);
    throw error;
  }
};

export const fetchRivalInspectorData = async (rivalId: number, gw: number) => {
  const [picks, history, transfers] = await Promise.all([
    fetchTeamPicks(rivalId, gw),
    fetchManagerHistory(rivalId).catch(() => null),
    fetchManagerTransfers(rivalId).catch(() => []),
  ]);

  return { picks, history, transfers };
};

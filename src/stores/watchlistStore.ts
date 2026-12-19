import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export const WATCHLIST_STORAGE_KEY = 'sanfpl_watchlist';
export const MAX_WATCHLIST_SIZE = 15;

interface WatchlistState {
  watchedIds: number[];
  hydrated: boolean;
  hydrateWatchlist: () => Promise<void>;
  toggleWatchlist: (playerId: number) => Promise<{
    added: boolean;
    limitReached: boolean;
  }>;
  removeFromWatchlist: (playerId: number) => Promise<void>;
  clearWatchlist: () => Promise<void>;
}

async function persistIds(ids: number[]): Promise<void> {
  try {
    await AsyncStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or serialization errors
  }
}

export const useWatchlistStore = create<WatchlistState>((set, get) => ({
  watchedIds: [],
  hydrated: false,

  hydrateWatchlist: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const clean = parsed
            .map((v) => Number(v))
            .filter((v) => Number.isFinite(v) && v > 0)
            .slice(0, MAX_WATCHLIST_SIZE);
          set({ watchedIds: Array.from(new Set(clean)), hydrated: true });
          return;
        }
      }
    } catch {
      // Ignore malformed stored watchlist
    }
    set({ hydrated: true });
  },

  toggleWatchlist: async (playerId: number) => {
    const id = Number(playerId);
    if (!Number.isFinite(id) || id <= 0) {
      return { added: false, limitReached: false };
    }

    const current = get().watchedIds;
    if (current.includes(id)) {
      const next = current.filter((x) => x !== id);
      set({ watchedIds: next, hydrated: true });
      await persistIds(next);
      return { added: false, limitReached: false };
    }

    if (current.length >= MAX_WATCHLIST_SIZE) {
      return { added: false, limitReached: true };
    }

    const next = [id, ...current];
    set({ watchedIds: next, hydrated: true });
    await persistIds(next);
    return { added: true, limitReached: false };
  },

  removeFromWatchlist: async (playerId: number) => {
    const id = Number(playerId);
    const next = get().watchedIds.filter((x) => x !== id);
    set({ watchedIds: next, hydrated: true });
    await persistIds(next);
  },

  clearWatchlist: async () => {
    set({ watchedIds: [], hydrated: true });
    await persistIds([]);
  },
}));

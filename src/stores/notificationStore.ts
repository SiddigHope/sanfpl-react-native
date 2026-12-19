import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type NotificationPreferences,
  type NotificationRoutePayload,
} from '../utils/notificationPlanner';

const NOTIFICATION_PREFS_KEY = 'sanfpl_notification_prefs_v1';

export interface ActiveNotificationToast {
  id: string;
  title: string;
  body: string;
  data: NotificationRoutePayload;
}

export type PermissionState = 'unknown' | 'granted' | 'denied';

interface NotificationStoreState {
  prefs: NotificationPreferences;
  hydrated: boolean;
  permissionStatus: PermissionState;
  scheduledCount: number;
  activeToast: ActiveNotificationToast | null;
  hydratePreferences: () => Promise<void>;
  updatePref: <K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K]
  ) => Promise<void>;
  setPermissionStatus: (status: PermissionState) => void;
  setScheduledCount: (count: number) => void;
  showInAppToast: (toast: ActiveNotificationToast) => void;
  dismissInAppToast: () => void;
}

async function persistPrefs(prefs: NotificationPreferences) {
  try {
    await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  prefs: DEFAULT_NOTIFICATION_PREFS,
  hydrated: false,
  permissionStatus: 'unknown',
  scheduledCount: 0,
  activeToast: null,

  hydratePreferences: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        set({
          prefs: { ...DEFAULT_NOTIFICATION_PREFS, ...parsed },
          hydrated: true,
        });
        return;
      }
    } catch {
      // Ignore malformed stored preferences
    }
    set({ hydrated: true });
  },

  updatePref: async (key, value) => {
    const next = { ...get().prefs, [key]: value };
    set({ prefs: next, hydrated: true });
    await persistPrefs(next);
  },

  setPermissionStatus: (status) => set({ permissionStatus: status }),
  setScheduledCount: (count) => set({ scheduledCount: count }),
  showInAppToast: (toast) => set({ activeToast: toast }),
  dismissInAppToast: () => set({ activeToast: null }),
}));

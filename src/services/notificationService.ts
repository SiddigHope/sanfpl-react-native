import type * as NotificationsType from 'expo-notifications';
import { Platform } from 'react-native';
import type { Language } from '../i18n/translations';
import {
  useNotificationStore,
  type PermissionState,
} from '../stores/notificationStore';
import {
  buildPlannedNotifications,
  buildTestNotificationPayload,
  type NotificationPreferences,
  type NotificationRoutePayload,
  type PlannedNotificationItem,
} from '../utils/notificationPlanner';

let Notifications: typeof NotificationsType | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications') as typeof NotificationsType;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (err) {
    console.warn('expo-notifications unavailable on this platform:', err);
    Notifications = null;
  }
}

let webQueue: PlannedNotificationItem[] = [];
const webFiredIds = new Set<string>();
let webIntervalHandle: ReturnType<typeof setInterval> | null = null;
let lastNativeNavCallback:
  | ((route: string, params?: Record<string, any>) => void)
  | null = null;

function dispatchToastAndWebAlert(
  title: string,
  body: string,
  data: NotificationRoutePayload,
  id = `notif-${Date.now()}`
) {
  useNotificationStore.getState().showInAppToast({
    id,
    title,
    body,
    data,
  });

  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      const browserNotif = new window.Notification(title, { body });
      browserNotif.onclick = () => {
        try {
          window.focus();
        } catch {
          // Ignore focus errors in embedded webviews
        }
        if (lastNativeNavCallback && data?.route) {
          lastNativeNavCallback(data.route, data.params);
        }
      };
    } catch {
      // Ignore browser notification exceptions in restricted contexts
    }
  }
}

export async function getCurrentPermissionStatus(): Promise<PermissionState> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied';
    }
    if (window.Notification.permission === 'granted') return 'granted';
    if (window.Notification.permission === 'denied') return 'denied';
    return 'unknown';
  }

  if (!Notifications) return 'denied';
  try {
    const res = await Notifications.getPermissionsAsync();
    const mapped: PermissionState =
      res.status === 'granted'
        ? 'granted'
        : res.status === 'denied'
          ? 'denied'
          : 'unknown';
    useNotificationStore.getState().setPermissionStatus(mapped);
    return mapped;
  } catch {
    return 'unknown';
  }
}

export async function requestNotificationPermissions(): Promise<PermissionState> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      useNotificationStore.getState().setPermissionStatus('denied');
      return 'denied';
    }
    try {
      const result = await window.Notification.requestPermission();
      const mapped: PermissionState =
        result === 'granted'
          ? 'granted'
          : result === 'denied'
            ? 'denied'
            : 'unknown';
      useNotificationStore.getState().setPermissionStatus(mapped);
      return mapped;
    } catch {
      return 'unknown';
    }
  }

  if (!Notifications) return 'denied';

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('matchday-alerts', {
        name: 'Matchday & Deadline Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 200, 120, 200],
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    const mapped: PermissionState =
      finalStatus === 'granted' ? 'granted' : 'denied';
    useNotificationStore.getState().setPermissionStatus(mapped);
    return mapped;
  } catch {
    return 'unknown';
  }
}

export async function syncScheduledNotifications(params: {
  prefs: NotificationPreferences;
  language: Language;
  teamId: string | null | undefined;
  events: any[];
  fixtures: any[];
  players: any[];
  userTeam?: any | null;
  managerHistory?: any | null;
  freeTransfers?: number;
}): Promise<number> {
  const planned = buildPlannedNotifications({
    ...params,
    nowMs: Date.now(),
  });

  useNotificationStore.getState().setScheduledCount(planned.length);

  if (Platform.OS === 'web') {
    webQueue = planned;
    return planned.length;
  }

  if (!Notifications) return 0;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (planned.length === 0) return 0;

    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return 0;

    for (const item of planned) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: item.data as unknown as Record<string, unknown>,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(item.triggerAtMs),
        },
      });
    }
    return planned.length;
  } catch (err) {
    console.warn('Failed syncing native notifications:', err);
    return 0;
  }
}

export async function sendTestNotification(params: {
  teamId: string | null | undefined;
  language: Language;
  nextGw: number;
  captainName?: string | null;
  freeTransfers?: number;
}) {
  const payload = buildTestNotificationPayload(params);

  // Always show in-app toast immediately on all platforms (iOS, Android, Web)
  dispatchToastAndWebAlert(
    payload.title,
    payload.body,
    payload.data,
    `test-${Date.now()}`
  );

  if (Platform.OS !== 'web' && Notifications) {
    try {
      const perm = await requestNotificationPermissions();
      if (perm === 'granted') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: payload.title,
            body: payload.body,
            sound: 'default',
            data: payload.data as unknown as Record<string, unknown>,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 1,
          },
        });
      }
    } catch {
      // Non-fatal: in-app toast already displayed
    }
  }
}

export function attachNotificationListeners(
  onNavigate: (route: string, params?: Record<string, any>) => void
): () => void {
  lastNativeNavCallback = onNavigate;

  if (Platform.OS === 'web') {
    if (webIntervalHandle) {
      clearInterval(webIntervalHandle);
    }
    webIntervalHandle = setInterval(() => {
      const now = Date.now();
      for (const item of webQueue) {
        if (
          item.triggerAtMs <= now &&
          now - item.triggerAtMs <= 120_000 &&
          !webFiredIds.has(item.id)
        ) {
          webFiredIds.add(item.id);
          dispatchToastAndWebAlert(item.title, item.body, item.data, item.id);
        }
      }
    }, 30_000);

    return () => {
      if (webIntervalHandle) {
        clearInterval(webIntervalHandle);
        webIntervalHandle = null;
      }
    };
  }

  if (!Notifications) {
    return () => {};
  }

  const receivedSub = Notifications.addNotificationReceivedListener((notif) => {
    const content = notif.request.content;
    const rawData = (content.data || {}) as unknown as NotificationRoutePayload;
    if (content.title || content.body) {
      useNotificationStore.getState().showInAppToast({
        id: notif.request.identifier || `fg-${Date.now()}`,
        title: String(content.title ?? ''),
        body: String(content.body ?? ''),
        data: rawData?.route ? rawData : { route: 'Home' },
      });
    }
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      const data = (response.notification.request.content.data ||
        {}) as unknown as NotificationRoutePayload;
      if (data?.route) {
        onNavigate(data.route, data.params);
      }
    }
  );

  Notifications.getLastNotificationResponseAsync()
    .then((last) => {
      const data = (last?.notification?.request?.content?.data ||
        {}) as unknown as NotificationRoutePayload;
      if (data?.route) {
        onNavigate(data.route, data.params);
      }
    })
    .catch(() => {});

  return () => {
    receivedSub.remove();
    responseSub.remove();
  };
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const STORAGE_KEY_REMINDERS = 'randsafe.reminders';

export interface ReminderSettings {
  weeklyCheckIn: boolean;
  paydayReminder: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  weeklyCheckIn: false,
  paydayReminder: false,
};

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function loadReminderSettings(): Promise<ReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_REMINDERS);
    if (!raw) return DEFAULT_REMINDERS;
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      weeklyCheckIn: Boolean(parsed.weeklyCheckIn),
      paydayReminder: Boolean(parsed.paydayReminder),
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export async function syncReminders(
  next: ReminderSettings,
  cycleStartDay: number
): Promise<{ ok: boolean; error?: string }> {
  await AsyncStorage.setItem(STORAGE_KEY_REMINDERS, JSON.stringify(next));

  if (Platform.OS === 'web') {
    return { ok: true };
  }

  const wantsAny = next.weeklyCheckIn || next.paydayReminder;
  if (wantsAny) {
    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;
    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') {
      return {
        ok: false,
        error:
          'Notification permission not granted. Enable Notifications for Expo Go in iOS Settings.',
      };
    }
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  if (next.weeklyCheckIn) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Randsafe Weekly Check-In',
        body: '60-second Sunday habit: export your Capitec CSV and check your Safe-to-Spend pace.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 1, // Sunday
        hour: 18,
        minute: 0,
      },
    });
  }

  if (next.paydayReminder) {
    const clampedDay = Math.min(28, Math.max(1, cycleStartDay));
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Payday Discipline Check',
        body: 'Allowance landed? Open Randsafe to see your exact Lock / Card / Cash split before spending.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
        day: clampedDay,
        hour: 8,
        minute: 30,
      },
    });
  }

  return { ok: true };
}

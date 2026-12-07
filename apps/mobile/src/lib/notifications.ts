import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {
  DEFAULT_REMINDER_TIMES,
  normalizeReminderTimes,
  parseReminderTime,
} from '../shared/outbox';

export const MEAL_REMINDER_CHANNEL_ID = 'meal-reminders';
const LAST_ACTIVE_TIMES_KEY = 'lang_last_active_reminder_times_v1';

// Cấu hình hiển thị thông báo khi app đang mở (Expo SDK 58)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface NotificationPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  message?: string;
}

let channelReadyPromise: Promise<void> | null = null;

/**
 * Đảm bảo Android Notification Channel 'meal-reminders' đã được khởi tạo.
 */
export async function ensureMealReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (!channelReadyPromise) {
    channelReadyPromise = Notifications.setNotificationChannelAsync(
      MEAL_REMINDER_CHANNEL_ID,
      {
        name: 'Nhắc giờ ăn',
        description: 'Thông báo cục bộ nhắc ghi bữa ăn hằng ngày',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#16A34A',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      },
    )
      .then(() => undefined)
      .catch((err) => {
        channelReadyPromise = null;
        throw err;
      });
  }
  await channelReadyPromise;
}

/**
 * Kiểm tra & xin quyền thông báo thân thiện (Android 13+ trên Samsung S23 FE).
 */
export async function ensureNotificationPermission(
  options: { promptIfNeeded?: boolean } = {},
): Promise<NotificationPermissionResult> {
  await ensureMealReminderChannel();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) {
    return { granted: true, canAskAgain: existing.canAskAgain };
  }

  if (!options.promptIfNeeded) {
    return { granted: false, canAskAgain: existing.canAskAgain };
  }

  const requested = await Notifications.requestPermissionsAsync();
  if (requested.granted) {
    return { granted: true, canAskAgain: requested.canAskAgain };
  }

  return {
    granted: false,
    canAskAgain: requested.canAskAgain,
    message:
      'LẠNG cần quyền Thông báo để nhắc giờ ăn. Hãy bật trong Cài đặt máy.',
  };
}

function copyForReminderHour(hour: number): { title: string; body: string } {
  if (hour < 10) {
    return {
      title: 'Bữa sáng nào!',
      body: 'Nói một câu để LẠNG ghi dinh dưỡng trong 10 giây.',
    };
  }
  if (hour < 15) {
    return {
      title: 'Đến giờ ăn trưa',
      body: 'Ghi nhanh bữa trưa để xem còn thiếu bao nhiêu đạm.',
    };
  }
  return {
    title: 'Bữa tối hôm nay?',
    body: 'Chạm để ghi nhanh bữa tối và chốt mục tiêu ngày.',
  };
}

async function cancelScheduledByKind(kind: 'meal_reminder_daily' | 'meal_reminder_test'): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((item) => item.content.data?.kind === kind)
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

/**
 * Hủy lịch nhắc lặp cũ và lập lịch lại theo mảng profiles.reminder_times (dạng HH:MM).
 * Mảng rỗng = tắt toàn bộ nhắc giờ ăn lặp hằng ngày.
 */
export async function syncDailyMealReminders(
  reminderTimes: ReadonlyArray<string>,
  options: { promptPermission?: boolean } = {},
): Promise<{ scheduledCount: number; granted: boolean; message?: string }> {
  await ensureMealReminderChannel();
  const normalized = normalizeReminderTimes(reminderTimes);

  if (normalized.length === 0) {
    await cancelScheduledByKind('meal_reminder_daily');
    return { scheduledCount: 0, granted: true };
  }

  const perm = await ensureNotificationPermission({
    promptIfNeeded: options.promptPermission,
  });
  if (!perm.granted) {
    return { scheduledCount: 0, granted: false, message: perm.message };
  }

  await cancelScheduledByKind('meal_reminder_daily');

  let scheduledCount = 0;
  for (const timeStr of normalized) {
    const parsed = parseReminderTime(timeStr);
    if (!parsed) continue;

    const copy = copyForReminderHour(parsed.hour);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: copy.title,
        body: copy.body,
        sound: true,
        data: {
          kind: 'meal_reminder_daily',
          action: 'open_capture',
          time: parsed.normalized,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: MEAL_REMINDER_CHANNEL_ID,
        hour: parsed.hour,
        minute: parsed.minute,
      },
    });
    scheduledCount += 1;
  }

  return { scheduledCount, granted: true };
}

/**
 * Đặt 1 thông báo thử sau N giây (mặc định 120 giây = 2 phút) để kiểm thử nhanh
 * khi khóa màn hình Samsung S23 FE.
 */
export async function scheduleTestMealReminder(
  delaySeconds = 120,
): Promise<{ granted: boolean; targetTimeLabel?: string; message?: string }> {
  const perm = await ensureNotificationPermission({ promptIfNeeded: true });
  if (!perm.granted) {
    return { granted: false, message: perm.message };
  }

  await cancelScheduledByKind('meal_reminder_test');

  const safeSeconds = Math.max(10, Math.round(delaySeconds));
  const targetDate = new Date(Date.now() + safeSeconds * 1000);
  const hh = String(targetDate.getHours()).padStart(2, '0');
  const mm = String(targetDate.getMinutes()).padStart(2, '0');

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'LẠNG · Đến giờ ghi bữa ăn!',
      body: 'Chạm để mở ngay thanh nhập bữa ăn.',
      sound: true,
      data: {
        kind: 'meal_reminder_test',
        action: 'open_capture',
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      channelId: MEAL_REMINDER_CHANNEL_ID,
      seconds: safeSeconds,
      repeats: false,
    },
  });

  return {
    granted: true,
    targetTimeLabel: `${hh}:${mm}`,
  };
}

/**
 * Lưu / đọc bộ giờ gần nhất user từng bật để khi bật lại Switch không bị mất giờ đã chỉnh.
 */
export async function saveLastActiveReminderTimes(times: ReadonlyArray<string>): Promise<void> {
  const normalized = normalizeReminderTimes(times);
  if (normalized.length === 0) return;
  try {
    await AsyncStorage.setItem(LAST_ACTIVE_TIMES_KEY, JSON.stringify(normalized));
  } catch {
    // Bỏ qua lỗi bộ nhớ cục bộ
  }
}

export async function readLastActiveReminderTimes(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(LAST_ACTIVE_TIMES_KEY);
    if (!raw) return [...DEFAULT_REMINDER_TIMES];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = normalizeReminderTimes(parsed.map(String));
      if (normalized.length > 0) return normalized;
    }
  } catch {
    // Dùng mặc định
  }
  return [...DEFAULT_REMINDER_TIMES];
}

const handledNotificationResponseIds = new Set<string>();

function isCaptureResponse(response: Notifications.NotificationResponse | null): boolean {
  if (!response) return false;
  const data = response.notification.request.content.data;
  if (!data || typeof data !== 'object') return true;
  return data.action === 'open_capture' || typeof data.kind === 'string';
}

/**
 * Lắng nghe chạm vào thông báo (cả lúc app đang mở/nền và lúc cold-start từ màn hình khóa).
 */
export function subscribeToCaptureNotificationTaps(
  onOpenCapture: () => void,
): () => void {
  let listening = true;
  const handleResponse = (response: Notifications.NotificationResponse | null) => {
    if (!listening || !response || !isCaptureResponse(response)) return;
    const id = `${response.notification.request.identifier}:${response.notification.date}`;
    if (handledNotificationResponseIds.has(id)) return;
    handledNotificationResponseIds.add(id);
    onOpenCapture();
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      // Bỏ qua nếu nền tảng không hỗ trợ
    }
  };

  // Kiểm tra trường hợp app vừa được mở từ màn hình khóa bằng cách chạm thông báo
  void Notifications.getLastNotificationResponseAsync()
    .then(handleResponse)
    .catch(() => undefined);

  const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
  return () => {
    listening = false;
    sub.remove();
  };
}

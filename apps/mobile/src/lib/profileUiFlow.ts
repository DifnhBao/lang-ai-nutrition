interface ReminderActions {
  readReminderTimes: () => Promise<string[]>;
  rememberReminderTimes: (times: readonly string[]) => Promise<void>;
  syncReminders: (times: readonly string[], options: { promptPermission: boolean }) => Promise<{
    granted: boolean;
    message?: string;
  }>;
}

export async function changeProfileReminders(
  action: { kind: 'disable' | 'edit'; times: string[] } | { kind: 'restore' },
  reminders: ReminderActions,
  saveTimes: (times: string[]) => Promise<void>,
): Promise<string | null> {
  if (action.kind === 'disable') {
    await reminders.rememberReminderTimes(action.times);
    await saveTimes([]);
    await reminders.syncReminders([], { promptPermission: false });
    return null;
  }
  const times = action.kind === 'restore' ? await reminders.readReminderTimes() : action.times;
  const sync = await reminders.syncReminders(times, { promptPermission: true });
  if (!sync.granted) return sync.message ?? 'Chưa được cấp quyền Thông báo trên thiết bị.';
  if (action.kind === 'edit') await reminders.rememberReminderTimes(times);
  await saveTimes(times);
  return null;
}

type ProfileEditorPhase = 'idle' | 'open' | 'closing';

export function getNextProfileEditorPhase(
  phase: ProfileEditorPhase,
  action: 'open' | 'close' | 'dismissed',
): ProfileEditorPhase {
  if (action === 'open' && phase === 'idle') return 'open';
  if (action === 'close' && phase === 'open') return 'closing';
  if (action === 'dismissed' && phase === 'closing') return 'idle';
  return phase;
}

export function canRunProfileAction(phase: ProfileEditorPhase, busy: boolean, fromEditor: boolean): boolean {
  return !busy && phase === (fromEditor ? 'open' : 'idle');
}

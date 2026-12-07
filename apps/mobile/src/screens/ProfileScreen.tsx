import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ProfileOverview, ProfilePortions, ProfileReminders, ProfileSettingRow } from '../components/ProfileCards';
import { createProfileDraft, ProfileEditors, type ProfileEditor } from '../components/ProfileEditors';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { StatusBanner } from '../components/ui/StatusBanner';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { DEFAULT_TZ, upsertUserProfile, type ProfileUpsertInput } from '../lib/api';
import { signOut } from '../lib/auth';
import {
  readLastActiveReminderTimes,
  saveLastActiveReminderTimes,
  scheduleTestMealReminder,
  syncDailyMealReminders,
} from '../lib/notifications';
import {
  buildProfilePayload,
  getProfileEditorDefaults,
  getProfileSummary,
  ricePortionPatch,
} from '../lib/profilePresentation';
import {
  canRunProfileAction,
  changeProfileReminders,
  getNextProfileEditorPhase,
} from '../lib/profileUiFlow';
import { DEFAULT_REMINDER_TIMES, normalizeReminderTimes } from '../shared/outbox';
import type { Profile } from '../shared/schemas/domain';
import { COLORS, SPACE } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';

export interface ProfileActions {
  saveProfile: typeof upsertUserProfile;
  readReminderTimes: typeof readLastActiveReminderTimes;
  rememberReminderTimes: typeof saveLastActiveReminderTimes;
  syncReminders: typeof syncDailyMealReminders;
  testReminder: typeof scheduleTestMealReminder;
  signOut?: typeof signOut;
}

const LIVE_ACTIONS: ProfileActions = {
  saveProfile: upsertUserProfile,
  readReminderTimes: readLastActiveReminderTimes,
  rememberReminderTimes: saveLastActiveReminderTimes,
  syncReminders: syncDailyMealReminders,
  testReminder: scheduleTestMealReminder,
  signOut,
};

interface ProfileScreenProps {
  onModalChange: (open: boolean) => void;
  userId: string;
  userEmail: string;
  profile: Profile | null;
  onProfileSaved: (profile: Profile) => void;
  onOpenDebug?: () => void;
  actions?: ProfileActions;
}

type Operation = 'save' | 'reminders' | 'test' | 'signout';

export function ProfileScreen({
  onModalChange,
  userId,
  userEmail,
  profile,
  onProfileSaved,
  onOpenDebug,
  actions = LIVE_ACTIONS,
}: ProfileScreenProps) {
  const [editor, setEditor] = useState<React.ComponentProps<typeof ProfileEditors>['session']>(null);
  const [closing, setClosing] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [savedNotice, setSavedNotice] = useState('');
  const [screenError, setScreenError] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [testNote, setTestNote] = useState<string | null>(null);
  const editorStatus = useRef<ReturnType<typeof getNextProfileEditorPhase>>('idle');
  const busy = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => onModalChange(false), [onModalChange]);
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  const year = new Date().getFullYear();
  const summary = getProfileSummary(profile, userEmail === userId ? '' : userEmail);
  const defaults = getProfileEditorDefaults(profile);
  const rice = profile?.portion_prefs?.bat_com_g ?? 180;
  const oil = profile?.default_oil_g ?? 10;
  const reminderTimes = profile
    ? normalizeReminderTimes(profile.reminder_times ?? [])
    : [...DEFAULT_REMINDER_TIMES];
  const blocked = editor !== null || operation !== null;

  function openEditor(kind: ProfileEditor) {
    if (busy.current || !transitionEditor('open')) return;
    setEditorError(null);
    setScreenError(null);
    setEditor({
      kind,
      draft: createProfileDraft(profile, defaults, year, kind === 'rice' ? rice : oil, reminderTimes),
    });
    onModalChange(true);
  }

  function closeEditor() {
    if (!transitionEditor('close')) return;
    Keyboard.dismiss();
    setClosing(true);
  }

  function finishDismissal() {
    if (!transitionEditor('dismissed')) return;
    setEditor(null);
    setClosing(false);
    setEditorError(null);
    onModalChange(false);
  }

  function transitionEditor(action: Parameters<typeof getNextProfileEditorPhase>[1]) {
    const next = getNextProfileEditorPhase(editorStatus.current, action);
    if (next === editorStatus.current) return false;
    editorStatus.current = next;
    return true;
  }

  function flashSaved(message: string) {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setSavedNotice(message);
    noticeTimer.current = setTimeout(() => setSavedNotice(''), 2200);
  }

  async function runAction(
    kind: Operation,
    work: () => Promise<void>,
    setError: (message: string | null) => void,
    fromEditor = false,
  ) {
    if (!canRunProfileAction(editorStatus.current, busy.current, fromEditor)) return;
    busy.current = true;
    setOperation(kind);
    setError(null);
    try {
      await work();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Thao tác chưa thành công. Hãy thử lại.');
    } finally {
      busy.current = false;
      setOperation(null);
    }
  }

  async function persistPatch(patch: Partial<ProfileUpsertInput>) {
    const payload = buildProfilePayload(profile, patch, reminderTimes, DEFAULT_TZ, year);
    const saved = await actions.saveProfile(userId, payload);
    onProfileSaved(saved);
  }

  function saveProfile(patch: Partial<ProfileUpsertInput>, fromEditor = false) {
    void runAction('save', async () => {
      if (fromEditor) Keyboard.dismiss();
      await persistPatch(patch);
      if (fromEditor) closeEditor();
      flashSaved('Đã lưu');
    }, fromEditor ? setEditorError : setScreenError, fromEditor);
  }

  function toggleReminders(enabled: boolean) {
    void runAction('reminders', async () => {
      const error = await changeProfileReminders(
        enabled ? { kind: 'restore' } : { kind: 'disable', times: reminderTimes },
        actions,
        (times) => persistPatch({ reminder_times: times }),
      );
      if (error !== null) {
        setReminderError(error);
        return;
      }
      flashSaved(enabled ? 'Đã bật nhắc' : 'Đã tắt nhắc');
    }, setReminderError);
  }

  function saveReminders(times: string[]) {
    void runAction('reminders', async () => {
      Keyboard.dismiss();
      setReminderError(null);
      const error = await changeProfileReminders(
        { kind: 'edit', times },
        actions,
        (savedTimes) => persistPatch({ reminder_times: savedTimes }),
      );
      if (error !== null) {
        setEditorError(error);
        return;
      }
      closeEditor();
      flashSaved('Đã cập nhật giờ nhắc');
    }, setEditorError, true);
  }

  function testReminder() {
    void runAction('test', async () => {
      setTestNote(null);
      const result = await actions.testReminder(120);
      if (!result.granted) {
        setReminderError(result.message ?? 'Chưa được cấp quyền Thông báo trên thiết bị.');
        return;
      }
      setTestNote(result.targetTimeLabel
        ? `Sẽ nhắc sau 2 phút (${result.targetTimeLabel})`
        : 'Sẽ nhắc sau 2 phút');
      flashSaved('Đã đặt nhắc thử');
    }, setReminderError);
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={TYPOGRAPHY.screenTitle}>Cá nhân</Text>
          {operation ? <ActivityIndicator color={COLORS.forest} accessibilityLabel="Đang xử lý" /> : null}
          {!operation && savedNotice ? (
            <Text accessibilityLiveRegion="polite" style={TYPOGRAPHY.captionStrong}>{savedNotice}</Text>
          ) : null}
        </View>
        {screenError ? <StatusBanner variant="error" message={screenError} /> : null}
        <ProfileOverview
          profile={profile}
          summary={summary}
          disabled={blocked}
          onEditBody={() => openEditor('body')}
          onEditTargets={() => openEditor('targets')}
        />
        <ProfilePortions
          rice={rice}
          oil={oil}
          disabled={blocked}
          onPreset={(kind, grams) => saveProfile(kind === 'rice' ? ricePortionPatch(profile, grams) : { default_oil_g: grams })}
          onCustom={(kind) => openEditor(kind)}
        />
        <Text accessibilityRole="header" style={TYPOGRAPHY.sectionTitle}>Cài đặt</Text>
        <SurfaceCard padding="md">
          <ProfileSettingRow icon="sliders" label="Vận động" value={summary.activity} disabled={blocked} onPress={() => openEditor('activity')} />
          <ProfileSettingRow icon="tab-user" label="Hướng mục tiêu" value={summary.goal} disabled={blocked} onPress={() => openEditor('goal')} />
        </SurfaceCard>
        <ProfileReminders
          times={reminderTimes}
          error={reminderError}
          note={testNote}
          testing={operation === 'test'}
          disabled={blocked}
          onToggle={toggleReminders}
          onEdit={() => openEditor('reminders')}
          onTest={testReminder}
        />
        {!profile ? <PrimaryButton label="Lưu hồ sơ" disabled={blocked} loading={operation === 'save'} onPress={() => saveProfile({})} /> : null}
        {onOpenDebug || actions.signOut ? (
          <SurfaceCard padding="md">
            {onOpenDebug ? <ProfileSettingRow icon="settings" label="Kiểm tra kết nối" disabled={blocked} onPress={onOpenDebug} /> : null}
            {actions.signOut ? (
              <ProfileSettingRow
                label="Đăng xuất"
                disabled={blocked}
                danger
                onPress={() => {
                  void runAction('signout', async () => { await actions.signOut?.(); }, setScreenError);
                }}
              />
            ) : null}
          </SurfaceCard>
        ) : null}
      </ScrollView>
      <ProfileEditors
        session={editor}
        profile={profile}
        defaults={defaults}
        year={year}
        closing={closing}
        saving={operation !== null}
        error={editorError}
        onDraftChange={(draft) => {
          if (busy.current || editorStatus.current !== 'open') return;
          setEditor((session) => session && { ...session, draft });
        }}
        onError={setEditorError}
        onClose={() => { if (!busy.current) closeEditor(); }}
        onDismissed={finishDismissal}
        onSave={(patch) => saveProfile(patch, true)}
        onSaveReminders={saveReminders}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  content: { paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xl, gap: SPACE.md },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm },
});

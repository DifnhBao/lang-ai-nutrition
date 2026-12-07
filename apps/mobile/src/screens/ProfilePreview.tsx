import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { DEFAULT_REMINDER_TIMES } from '../shared/outbox';
import type { Profile } from '../shared/schemas/domain';
import { COLORS, SPACE } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { ProfileScreen, type ProfileActions } from './ProfileScreen';

export type ProfilePreviewCase = 'complete' | 'missing' | 'long';

const FIXTURE_ID = '00000000-0000-4000-8000-000000000007';
const COMPLETE_PROFILE: Profile = {
  user_id: FIXTURE_ID,
  display_name: 'Hồ sơ mẫu LẠNG',
  sex: 'male',
  birth_year: 1998,
  weight_kg: 70,
  height_cm: 175,
  activity_level: 'moderate',
  goal_direction: 'gain',
  target_kcal: 2480,
  target_protein_g: 120,
  target_carb_g: 250,
  target_fat_g: 66,
  target_overridden: true,
  portion_prefs: { bat_com_g: 275 },
  default_oil_g: 12.5,
  reminder_times: [...DEFAULT_REMINDER_TIMES],
  tz: 'Asia/Ho_Chi_Minh',
};

const LONG_EMAIL = 'ho-so-mau-voi-dia-chi-email-dai-de-kiem-tra-bo-cuc@example.invalid';
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function ProfilePreview({ scenario, onBack }: {
  scenario: ProfilePreviewCase;
  onBack: () => void;
}) {
  const [profile, setProfile] = useState<Profile | null>(() => {
    if (scenario === 'missing') return null;
    if (scenario === 'long') {
      return { ...COMPLETE_PROFILE, display_name: null, weight_kg: null, reminder_times: [] };
    }
    return COMPLETE_PROFILE;
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [allowNotifications, setAllowNotifications] = useState(scenario === 'complete');
  const lastTimes = useRef([...DEFAULT_REMINDER_TIMES]);
  const failedSave = useRef(false);

  useEffect(() => {
    if (modalOpen) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => listener.remove();
  }, [modalOpen, onBack]);

  const actions = useMemo<ProfileActions>(() => ({
    async saveProfile(userId, payload) {
      await delay(850);
      if (!failedSave.current) {
        failedSave.current = true;
        throw new Error('Lỗi lưu mô phỏng. Thử lại với dữ liệu đang nhập.');
      }
      return {
        ...COMPLETE_PROFILE,
        ...payload,
        user_id: userId,
        reminder_times: payload.reminder_times ?? [],
        tz: payload.tz ?? COMPLETE_PROFILE.tz,
      };
    },
    rememberReminderTimes(times) {
      if (times.length) lastTimes.current = [...times];
      return Promise.resolve();
    },
    readReminderTimes() {
      return Promise.resolve([...lastTimes.current]);
    },
    async syncReminders(times) {
      await delay(350);
      return !times.length || allowNotifications
        ? { granted: true, scheduledCount: times.length }
        : { granted: false, scheduledCount: 0, message: 'Quyền thông báo bị từ chối (mô phỏng).' };
    },
    async testReminder() {
      await delay(550);
      return allowNotifications
        ? { granted: true }
        : { granted: false, message: 'Quyền thông báo bị từ chối (mô phỏng).' };
    },
  }), [allowNotifications]);

  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <PrimaryButton label="Về Prototype" onPress={onBack} variant="secondary" size="md" fullWidth={false} disabled={modalOpen} />
        <PrimaryButton
          label={allowNotifications ? 'Mô phỏng từ chối quyền' : 'Mô phỏng cấp quyền'}
          onPress={() => setAllowNotifications((allowed) => !allowed)}
          variant="secondary" size="md" fullWidth={false} disabled={modalOpen}
        />
        <Text style={TYPOGRAPHY.caption}>Dữ liệu mô phỏng · Lần lưu hợp lệ đầu tiên báo lỗi.</Text>
      </View>
      <ProfileScreen
        userId={FIXTURE_ID}
        userEmail={scenario === 'long' ? LONG_EMAIL : 'ho-so-mau@example.invalid'}
        profile={profile}
        onModalChange={setModalOpen}
        onProfileSaved={setProfile}
        actions={actions}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACE.lg, gap: SPACE.sm, paddingVertical: SPACE.sm },
});

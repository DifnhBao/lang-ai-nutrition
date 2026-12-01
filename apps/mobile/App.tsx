import React, { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import type { Session } from '@supabase/supabase-js';
import { handleAuthCallbackUrl } from './src/lib/auth';
import { fetchUserProfile } from './src/lib/api';
import { supabase } from './src/lib/supabase';
import { useKeyboardHeight } from './src/lib/useKeyboardHeight';
import type { Profile } from './src/shared/schemas/domain';
import type { AppIconName } from './src/assets';
import { AppIcon } from './src/components/illustrations';
import { BORDER_WIDTH, COLORS, RADII, TOUCH_TARGET } from './src/theme/tokens';
import { FONT_SCALE_CAPS } from './src/theme/typography';
import { ConnectionCheckScreen } from './src/screens/ConnectionCheckScreen';
import { DesignSystemPreviewScreen } from './src/screens/DesignSystemPreviewScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { PotsScreen } from './src/screens/PotsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

// Cấu trúc tab thuần TypeScript (Quyết định D02 — không cài native navigation).
// Hiện tại: 3 tab thực tế (Hôm nay | Nồi của tôi | Cá nhân). M6 sẽ bổ sung 'pantry' (Tủ đồ).
type TabId = 'home' | 'pots' | 'profile';

interface TabConfig {
  id: TabId;
  label: string;
  icon: AppIconName;
}

const TABS: ReadonlyArray<TabConfig> = [
  { id: 'home', label: 'Hôm nay', icon: 'tab-home' },
  { id: 'pots', label: 'Nồi của tôi', icon: 'tab-pot' },
  { id: 'profile', label: 'Cá nhân', icon: 'tab-user' },
];

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <ScrollView contentContainerStyle={styles.errorBoundary}>
          <Text style={styles.errorBoundaryTitle}>Đã xảy ra lỗi giao diện</Text>
          <Text style={styles.errorBoundaryText}>{this.state.error.message}</Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => this.setState({ error: null })}
          >
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </ScrollView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [visitedTabs, setVisitedTabs] = useState<Record<TabId, boolean>>({
    home: true,
    pots: false,
    profile: false,
  });
  const [showDebugScreen, setShowDebugScreen] = useState(false);
  const [showDesignPreview, setShowDesignPreview] = useState(false);

  const switchTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [homeRefreshTick, setHomeRefreshTick] = useState(0);
  const [potsRefreshTick, setPotsRefreshTick] = useState(0);
  const [potsInitialToast, setPotsInitialToast] = useState<string | null>(null);
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session ?? null);
        setInitializing(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      if (!nextSession) {
        setProfile(null);
        setProfileLoaded(false);
        setProfileError(null);
        setActiveTab('home');
        setVisitedTabs({ home: true, pots: false, profile: false });
        setShowDebugScreen(false);
        setShowDesignPreview(false);
      }
    });

    const linkSub = Linking.addEventListener('url', ({ url }) => {
      void handleAuthCallbackUrl(url);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      linkSub.remove();
    };
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    setProfileError(null);
    try {
      const p = await fetchUserProfile(userId);
      setProfile(p);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Không tải được hồ sơ mục tiêu.',
      );
    } finally {
      setProfileLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      setProfileLoaded(false);
      void loadProfile(session.user.id);
    }
  }, [session?.user?.id, loadProfile]);

  const handleRetryProfile = useCallback(() => {
    if (session?.user?.id) {
      setProfileLoaded(false);
      void loadProfile(session.user.id);
    }
  }, [session?.user?.id, loadProfile]);

  const handlePotCreated = useCallback(
    (info: { potName: string; defaultOilUpdated: boolean }) => {
      setPotsRefreshTick((n) => n + 1);
      setPotsInitialToast(
        info.defaultOilUpdated
          ? `Đã tạo Nồi · ${info.potName} (đã nhớ mức dầu mới)`
          : `Đã tạo Nồi · ${info.potName}`,
      );
      if (info.defaultOilUpdated && session?.user?.id) {
        void loadProfile(session.user.id);
      }
      switchTab('pots');
    },
    [session?.user?.id, loadProfile, switchTab],
  );

  const handlePotConsumed = useCallback(() => {
    setPotsRefreshTick((n) => n + 1);
  }, []);

  const handleMealLoggedFromPot = useCallback(() => {
    setHomeRefreshTick((n) => n + 1);
  }, []);

  const topInset = Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 24) : 44;

  return (
    <ErrorBoundary>
      <View style={[styles.root, { paddingTop: topInset }]}>
        <StatusBar style="dark" />
        {initializing ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.forest} />
          </View>
        ) : !session ? (
          <LoginScreen />
        ) : __DEV__ && showDesignPreview ? (
          <DesignSystemPreviewScreen onBack={() => setShowDesignPreview(false)} />
        ) : showDebugScreen ? (
          <ConnectionCheckScreen
            userEmail={session.user.email ?? session.user.id}
            onBack={() => setShowDebugScreen(false)}
            onOpenDesignPreview={
              __DEV__ ? () => setShowDesignPreview(true) : undefined
            }
          />
        ) : (
          <View style={styles.shell}>
            <View style={styles.contentArea}>
              <View
                style={[styles.tabPane, activeTab !== 'home' && styles.tabPaneHidden]}
              >
                <HomeScreen
                  userId={session.user.id}
                  profile={profile}
                  profileLoaded={profileLoaded}
                  profileError={profileError}
                  refreshTick={homeRefreshTick}
                  onGoToProfile={() => switchTab('profile')}
                  onRetryProfile={handleRetryProfile}
                  onPotCreated={handlePotCreated}
                  onPotConsumed={handlePotConsumed}
                />
              </View>

              {visitedTabs.pots ? (
                <View
                  style={[styles.tabPane, activeTab !== 'pots' && styles.tabPaneHidden]}
                >
                  <PotsScreen
                    userId={session.user.id}
                    refreshTick={potsRefreshTick}
                    initialToast={potsInitialToast}
                    onClearInitialToast={() => setPotsInitialToast(null)}
                    onMealLoggedFromPot={handleMealLoggedFromPot}
                    onGoToHome={() => switchTab('home')}
                  />
                </View>
              ) : null}

              {visitedTabs.profile ? (
                <View
                  style={[
                    styles.tabPane,
                    activeTab !== 'profile' && styles.tabPaneHidden,
                  ]}
                >
                  <ProfileScreen
                    userId={session.user.id}
                    userEmail={session.user.email ?? session.user.id}
                    profile={profile}
                    onProfileSaved={(saved) => {
                      setProfile(saved);
                      setProfileError(null);
                      setProfileLoaded(true);
                    }}
                    onOpenDebug={() => setShowDebugScreen(true)}
                  />
                </View>
              ) : null}
            </View>

            {/* Ẩn Bottom Navigation khi bàn phím đang mở để vùng nhập liệu bám sát đỉnh bàn phím */}
            {keyboardHeight === 0 ? (
              <View style={styles.tabBar} accessibilityRole="tablist">
                {TABS.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      style={({ pressed }) => [
                        styles.tabItem,
                        pressed && styles.tabItemPressed,
                      ]}
                      onPress={() => switchTab(tab.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={tab.label}
                    >
                      <View
                        style={[
                          styles.tabIconPill,
                          active && styles.tabIconPillActive,
                        ]}
                      >
                        <AppIcon
                          name={tab.icon}
                          size={22}
                          active={active}
                          color={active ? COLORS.forest : COLORS.inkMuted}
                        />
                      </View>
                      <Text
                        style={[styles.tabLabel, active && styles.tabLabelActive]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        )}
      </View>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.canvas,
  },
  shell: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  contentArea: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  tabPaneHidden: {
    display: 'none',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: BORDER_WIDTH.hairline,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    paddingBottom: Platform.OS === 'android' ? 12 : 22,
    minHeight: 58,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: TOUCH_TARGET.min,
  },
  tabItemPressed: {
    opacity: 0.78,
  },
  tabIconPill: {
    width: 48,
    height: 30,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconPillActive: {
    backgroundColor: COLORS.sageSoft,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    color: COLORS.inkMuted,
  },
  tabLabelActive: {
    color: COLORS.forest,
    fontWeight: '800',
  },
  errorBoundary: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.dangerSoft,
    gap: 12,
  },
  errorBoundaryTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.danger,
  },
  errorBoundaryText: {
    fontSize: 13,
    color: COLORS.ink,
    lineHeight: 20,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.danger,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADII.control,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

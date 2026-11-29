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
import { COLORS, RADII } from './src/theme/tokens';
import { ConnectionCheckScreen } from './src/screens/ConnectionCheckScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { PotsScreen } from './src/screens/PotsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

// Cấu trúc tab thuần TypeScript (không cài native navigation).
// M4: Hôm nay | Nồi | Hồ sơ; M6 sẽ thêm 'pantry' (Tủ đồ).
type TabId = 'home' | 'pots' | 'profile';

interface TabConfig {
  id: TabId;
  label: string;
}

const TABS: ReadonlyArray<TabConfig> = [
  { id: 'home', label: 'Hôm nay' },
  { id: 'pots', label: 'Nồi' },
  { id: 'profile', label: 'Hồ sơ' },
];

/** Biểu tượng tối giản vẽ bằng View thuần (không cần icon font hay SVG native) */
function TabGlyph({ id, active }: { id: TabId; active: boolean }) {
  const color = active ? COLORS.brand : COLORS.inkSubtle;
  if (id === 'home') {
    return (
      <View style={styles.glyphBox}>
        <View
          style={[
            styles.glyphHomeRoof,
            { borderBottomColor: color },
          ]}
        />
        <View
          style={[
            styles.glyphHomeBody,
            {
              borderColor: color,
              backgroundColor: active ? COLORS.brand : 'transparent',
            },
          ]}
        />
      </View>
    );
  }
  if (id === 'pots') {
    return (
      <View style={styles.glyphBox}>
        <View style={[styles.glyphPotKnob, { backgroundColor: color }]} />
        <View style={[styles.glyphPotLid, { backgroundColor: color }]} />
        <View style={styles.glyphPotBodyRow}>
          <View style={[styles.glyphPotHandle, { backgroundColor: color }]} />
          <View
            style={[
              styles.glyphPotBody,
              {
                borderColor: color,
                backgroundColor: active ? COLORS.brand : 'transparent',
              },
            ]}
          />
          <View style={[styles.glyphPotHandle, { backgroundColor: color }]} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.glyphBox}>
      <View
        style={[
          styles.glyphUserHead,
          {
            borderColor: color,
            backgroundColor: active ? COLORS.brand : 'transparent',
          },
        ]}
      />
      <View
        style={[
          styles.glyphUserShoulder,
          {
            borderColor: color,
            backgroundColor: active ? COLORS.brand : 'transparent',
          },
        ]}
      />
    </View>
  );
}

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

  const switchTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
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
        setActiveTab('home');
        setVisitedTabs({ home: true, pots: false, profile: false });
        setShowDebugScreen(false);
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
    try {
      const p = await fetchUserProfile(userId);
      setProfile(p);
    } catch {
      // Giữ trạng thái an toàn nếu mạng yếu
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
            <ActivityIndicator size="large" color={COLORS.brand} />
          </View>
        ) : !session ? (
          <LoginScreen />
        ) : showDebugScreen ? (
          <ConnectionCheckScreen
            userEmail={session.user.email ?? session.user.id}
            onBack={() => setShowDebugScreen(false)}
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
                  refreshTick={homeRefreshTick}
                  onGoToProfile={() => switchTab('profile')}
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
                    onProfileSaved={(saved) => setProfile(saved)}
                    onOpenDebug={() => setShowDebugScreen(true)}
                  />
                </View>
              ) : null}
            </View>

            {/* Ẩn Bottom Tab Bar khi bàn phím đang mở để vùng nhập liệu bám sát đỉnh bàn phím */}
            {keyboardHeight === 0 ? (
              <View style={styles.tabBar}>
                {TABS.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      style={styles.tabItem}
                      onPress={() => switchTab(tab.id)}
                    >
                      <TabGlyph id={tab.id} active={active} />
                      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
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
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 12 : 22,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
  },
  glyphBox: {
    width: 22,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphHomeRoof: {
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  glyphHomeBody: {
    width: 13,
    height: 9,
    borderWidth: 1.8,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  glyphPotKnob: {
    width: 4,
    height: 2,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    marginBottom: 1,
  },
  glyphPotLid: {
    width: 15,
    height: 2,
    borderRadius: 1,
    marginBottom: 1.5,
  },
  glyphPotBodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  glyphPotHandle: {
    width: 2.5,
    height: 2,
    borderRadius: 1,
    marginTop: 2,
  },
  glyphPotBody: {
    width: 13,
    height: 9,
    borderWidth: 1.8,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    marginHorizontal: 1,
  },
  glyphUserHead: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.8,
    marginBottom: 2,
  },
  glyphUserShoulder: {
    width: 15,
    height: 7,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: 1.8,
    borderBottomWidth: 0,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSubtle,
  },
  tabLabelActive: {
    color: COLORS.brandDark,
    fontWeight: '700',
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

import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  AUTH_REDIRECT_URL,
  signInWithEmailPassword,
  signInWithGoogle,
} from '../lib/auth';

export function LoginScreen() {
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGooglePress = async () => {
    setErrorMsg(null);
    setLoadingGoogle(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleEmailSubmit = async () => {
    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setErrorMsg(null);
    setLoadingEmail(true);
    try {
      const res = await signInWithEmailPassword(email, password);
      if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setLoadingEmail(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.brand}>LẠNG</Text>
        <Text style={styles.tagline}>
          Nói một câu, xong một bữa — tính đúng theo cách người Việt đi chợ và nấu ăn.
        </Text>

        {!isSupabaseConfigured && (
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>Chưa cấu hình Supabase</Text>
            <Text style={styles.warnText}>
              Điền EXPO_PUBLIC_SUPABASE_URL và EXPO_PUBLIC_SUPABASE_ANON_KEY vào
              apps/mobile/.env (tham khảo .env.example) rồi khởi động lại Metro.
            </Text>
          </View>
        )}

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <Pressable
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.buttonPressed,
            loadingGoogle && styles.buttonDisabled,
          ]}
          onPress={handleGooglePress}
          disabled={loadingGoogle || loadingEmail}
        >
          {loadingGoogle ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>Đăng nhập bằng Google</Text>
          )}
        </Pressable>

        <Pressable
          style={styles.toggleLink}
          onPress={() => setShowEmailForm((prev) => !prev)}
        >
          <Text style={styles.toggleLinkText}>
            {showEmailForm
              ? 'Ẩn đăng nhập Email / Demo'
              : 'Hoặc đăng nhập bằng Email (tài khoản test/demo)'}
          </Text>
        </Pressable>

        {showEmailForm && (
          <View style={styles.emailForm}>
            <TextInput
              style={styles.input}
              placeholder="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Mật khẩu"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <Pressable
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.buttonPressed,
                loadingEmail && styles.buttonDisabled,
              ]}
              onPress={handleEmailSubmit}
              disabled={loadingGoogle || loadingEmail}
            >
              {loadingEmail ? (
                <ActivityIndicator color="#15803D" />
              ) : (
                <Text style={styles.secondaryButtonText}>Đăng nhập bằng Email</Text>
              )}
            </Pressable>
          </View>
        )}

        <Text style={styles.footerHint}>Redirect URI: {AUTH_REDIRECT_URL}</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  brand: {
    fontSize: 34,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 1,
    textAlign: 'center',
  },
  tagline: {
    marginTop: 8,
    marginBottom: 24,
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
  },
  warnBox: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  warnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
    marginBottom: 4,
  },
  warnText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#92400E',
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    color: '#991B1B',
  },
  primaryButton: {
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  toggleLink: {
    marginTop: 16,
    alignItems: 'center',
  },
  toggleLinkText: {
    fontSize: 13,
    color: '#0F766E',
    fontWeight: '600',
  },
  emailForm: {
    marginTop: 14,
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  secondaryButton: {
    borderWidth: 1.5,
    borderColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#15803D',
    fontSize: 14,
    fontWeight: '700',
  },
  footerHint: {
    marginTop: 20,
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
  },
});

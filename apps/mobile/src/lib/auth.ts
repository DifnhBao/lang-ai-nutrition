import * as WebBrowser from 'expo-web-browser';
import { isSupabaseConfigured, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export const AUTH_REDIRECT_URL = 'lang://auth-callback';

function extractParamsFromUrl(url: string): URLSearchParams {
  const params = new URLSearchParams();
  const [, queryAndHash = ''] = url.split('?');
  const [query = '', hashFromQuery = ''] = queryAndHash.split('#');
  const hashOnly = url.includes('#') && !queryAndHash ? url.split('#')[1] ?? '' : hashFromQuery;

  for (const part of [query, hashOnly]) {
    if (!part) continue;
    const sp = new URLSearchParams(part);
    sp.forEach((value, key) => {
      params.set(key, value);
    });
  }
  return params;
}

export async function handleAuthCallbackUrl(url: string): Promise<{ error?: string }> {
  if (!url.startsWith(AUTH_REDIRECT_URL)) {
    return {};
  }

  const params = extractParamsFromUrl(url);
  const errorDescription = params.get('error_description') ?? params.get('error');
  if (errorDescription) {
    return { error: errorDescription };
  }

  const code = params.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? { error: error.message } : {};
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    return error ? { error: error.message } : {};
  }

  return { error: 'Không tìm thấy mã xác thực trong đường dẫn callback.' };
}

export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) {
    return {
      error:
        'Chưa cấu hình EXPO_PUBLIC_SUPABASE_URL và EXPO_PUBLIC_SUPABASE_ANON_KEY trong apps/mobile/.env.',
    };
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: AUTH_REDIRECT_URL,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    return { error: error?.message ?? 'Không tạo được phiên đăng nhập Google.' };
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT_URL);
  if (result.type === 'success' && result.url) {
    return handleAuthCallbackUrl(result.url);
  }
  if (result.type === 'cancel' || result.type === 'dismiss') {
    return { error: 'Bạn đã hủy đăng nhập Google.' };
  }

  return { error: 'Đăng nhập Google chưa hoàn tất.' };
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) {
    return {
      error:
        'Chưa cấu hình EXPO_PUBLIC_SUPABASE_URL và EXPO_PUBLIC_SUPABASE_ANON_KEY trong apps/mobile/.env.',
    };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  return error ? { error: error.message } : {};
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

# Hướng dẫn chuẩn bị môi trường cho Bước 1B (Windows PowerShell)

> Thực hiện các bước sau trên máy bạn để điền khóa bí mật **cục bộ** (không dán key vào khung chat).

## 1. Tạo và điền `apps/mobile/.env`
Từ thư mục gốc `D:\code\AI\LANG`:
```powershell
Copy-Item apps/mobile/.env.example apps/mobile/.env
notepad apps/mobile/.env
```
Điền 2 khóa công khai từ **Supabase Dashboard → Project Settings → API**:
```env
EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
```

## 2. Tạo và điền `tools/.env`
```powershell
Copy-Item tools/.env.example tools/.env
notepad tools/.env
```
Điền đầy đủ:
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` (từ Supabase Dashboard → Project Settings → API)
- `GEMINI_API_KEY` (từ Google AI Studio)
- Giữ nguyên:
  ```env
  EMBED_MODEL=gemini-embedding-001
  EMBED_DIM=768
  ```

## 3. Đăng nhập & liên kết Supabase CLI + đặt Secrets
```powershell
npx supabase login
npx supabase link --project-ref <PROJECT_REF>

npx supabase secrets set `
  LLM_PROVIDER=gemini `
  LLM_MODEL_DEFAULT=gemini-3.5-flash-lite `
  LLM_MODEL_HARD=gemini-3.8-flash `
  EMBED_MODEL=gemini-embedding-001 `
  EMBED_DIM=768 `
  GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
```
*(Nếu chưa có `SUPABASE_DB_PASSWORD`, lệnh `supabase link` sẽ hỏi mật khẩu DB bạn đã đặt lúc tạo project `lang-dev`.)*

## 4. Bật Google OAuth trong Supabase Dashboard
1. Vào **Supabase Dashboard → Authentication → URL Configuration**:
   - Thêm vào **Redirect URLs**: `lang://auth-callback`
2. Vào **Supabase Dashboard → Authentication → Providers → Google**:
   - Bật **Enable Sign in with Google** và điền `Client ID` + `Client Secret` từ Google Cloud Console (Authorized redirect URI của Google là `https://<PROJECT_REF>.supabase.co/auth/v1/callback`).

## 5. Đăng nhập Expo / EAS CLI (để build APK cài lên S23 FE)
```powershell
cd apps/mobile
npx eas-cli login
npx eas-cli whoami
```

Sau khi hoàn tất các bước trên, nhắn mình để chạy **Nhịp 2**: `db push`, nạp `seed_db.py` + `embed_foods.py`, kiểm tra SQL `match_foods`, và build EAS APK!

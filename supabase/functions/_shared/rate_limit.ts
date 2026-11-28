import type { SupabaseClient } from '@supabase/supabase-js';

export interface RateLimitResult {
  allowed: boolean;
  used: number;
  limit: number;
}

/**
 * Kiểm tra giới hạn số lượt gọi AI trong ngày (UTC) theo từng người dùng.
 * Đọc biến môi trường DAILY_PARSE_LIMIT (mặc định 200; đặt <= 0 để tắt).
 */
export async function checkDailyRateLimit(
  supabase: SupabaseClient,
  userId: string,
  endpoint = '/parse',
): Promise<RateLimitResult> {
  const rawLimit = Deno.env.get('DAILY_PARSE_LIMIT');
  const limit = rawLimit !== undefined ? Number(rawLimit) : 200;

  if (!Number.isFinite(limit) || limit <= 0) {
    return { allowed: true, used: 0, limit: 0 };
  }

  const now = new Date();
  const startOfUtcDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0),
  ).toISOString();

  const { count, error } = await supabase
    .from('ai_calls')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('endpoint', endpoint)
    .gte('created_at', startOfUtcDay);

  if (error) {
    // Không chặn người dùng nếu truy vấn đếm gặp sự cố thoáng qua, chỉ log cảnh báo
    console.warn('[rate_limit] Failed to check daily quota:', error.message);
    return { allowed: true, used: 0, limit };
  }

  const used = count ?? 0;
  return {
    allowed: used < limit,
    used,
    limit,
  };
}

// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync
/**
 * LẠNG — Máy trạng thái One-Way Outbox (thuần TypeScript, không phụ thuộc native)
 * Dùng chung để đảm bảo:
 * - Loại A (parse_text | parse_audio | parse_label | parse_receipt) sau khi gọi /parse
 *   LUÔN chuyển sang `needs_review` (giữ vững nguyên tắc #1: không bao giờ tự lưu).
 * - Loại B (commit_meal cho Ăn lại 1 chạm offline) chuyển sang `done` sau khi RPC thành công.
 * - Retry exponential backoff tối đa 5 lần khi gặp lỗi mạng / 5xx; lỗi 4xx chuyển `failed` ngay.
 * - Chống ghi trùng bằng id cố định (Idempotency-Key / client_id).
 */

export type OutboxParseJobType =
  | 'parse_text'
  | 'parse_audio'
  | 'parse_label'
  | 'parse_receipt';

export type OutboxCommitJobType = 'commit_meal';

export type OutboxJobType = OutboxParseJobType | OutboxCommitJobType;

export type OutboxJobStatus =
  | 'queued'
  | 'processing'
  | 'needs_review'
  | 'done'
  | 'failed';

export interface OutboxJobState {
  id: string;
  job_type: OutboxJobType;
  status: OutboxJobStatus;
  attempts: number;
  next_retry_at: number;
  last_error: string | null;
}

export type OutboxTransitionEvent =
  | { type: 'start' }
  | { type: 'parse_success' }
  | { type: 'commit_success' }
  | { type: 'retryable_error'; message: string }
  | { type: 'fatal_error'; message: string }
  | { type: 'pause'; message?: string }
  | { type: 'user_confirmed' }
  | { type: 'user_discarded' };

export const OUTBOX_MAX_ATTEMPTS = 5;
export const OUTBOX_BASE_BACKOFF_MS = 2_000;
export const OUTBOX_MAX_BACKOFF_MS = 60_000;

export function isParseJobType(jobType: OutboxJobType): jobType is OutboxParseJobType {
  return (
    jobType === 'parse_text' ||
    jobType === 'parse_audio' ||
    jobType === 'parse_label' ||
    jobType === 'parse_receipt'
  );
}

export function isCommitJobType(jobType: OutboxJobType): jobType is OutboxCommitJobType {
  return jobType === 'commit_meal';
}

/**
 * Exponential backoff: 2s, 4s, 8s, 16s, 32s (trần 60s).
 */
export function computeOutboxBackoffMs(attemptNumber: number): number {
  const safeAttempt = Math.max(1, Math.floor(attemptNumber));
  const delay = OUTBOX_BASE_BACKOFF_MS * Math.pow(2, safeAttempt - 1);
  return Math.min(OUTBOX_MAX_BACKOFF_MS, delay);
}

/**
 * Kiểm tra một job đã đến hạn gửi lại chưa.
 */
export function isJobDueForSync(
  job: Pick<OutboxJobState, 'status' | 'next_retry_at'>,
  nowMs: number,
): boolean {
  return job.status === 'queued' && job.next_retry_at <= nowMs;
}

/**
 * Kiểm tra idempotency trước khi đưa vào hàng đợi (không bao giờ chấp nhận trùng id/client_id).
 */
export function canEnqueueOutboxId(
  existingIds: ReadonlySet<string>,
  candidateId: string,
): boolean {
  const clean = candidateId.trim();
  if (!clean) return false;
  return !existingIds.has(clean);
}

/**
 * Chuyển trạng thái tất định cho 1 job trong Outbox.
 */
export function transitionOutboxJob(
  job: OutboxJobState,
  event: OutboxTransitionEvent,
  nowMs: number,
): OutboxJobState {
  switch (event.type) {
    case 'start': {
      if (job.status !== 'queued') {
        throw new Error(`Không thể bắt đầu job ở trạng thái "${job.status}".`);
      }
      return {
        ...job,
        status: 'processing',
        last_error: null,
      };
    }

    case 'parse_success': {
      if (!isParseJobType(job.job_type)) {
        throw new Error(`Job loại "${job.job_type}" không dùng sự kiện parse_success.`);
      }
      if (job.status !== 'processing') {
        throw new Error(`Job phải ở trạng thái "processing" trước khi chuyển needs_review.`);
      }
      // Nguyên tắc bất biến #1: kết quả AI không bao giờ tự lưu -> luôn sang needs_review
      return {
        ...job,
        status: 'needs_review',
        next_retry_at: 0,
        last_error: null,
      };
    }

    case 'commit_success': {
      if (!isCommitJobType(job.job_type)) {
        throw new Error(`Job loại "${job.job_type}" không được phép tự commit.`);
      }
      if (job.status !== 'processing') {
        throw new Error(`Job phải ở trạng thái "processing" trước khi hoàn tất.`);
      }
      return {
        ...job,
        status: 'done',
        next_retry_at: 0,
        last_error: null,
      };
    }

    case 'retryable_error': {
      const nextAttempts = job.attempts + 1;
      if (nextAttempts >= OUTBOX_MAX_ATTEMPTS) {
        return {
          ...job,
          status: 'failed',
          attempts: nextAttempts,
          next_retry_at: 0,
          last_error: event.message,
        };
      }
      return {
        ...job,
        status: 'queued',
        attempts: nextAttempts,
        next_retry_at: nowMs + computeOutboxBackoffMs(nextAttempts),
        last_error: event.message,
      };
    }

    case 'fatal_error': {
      return {
        ...job,
        status: 'failed',
        attempts: job.attempts + 1,
        next_retry_at: 0,
        last_error: event.message,
      };
    }

    case 'pause': {
      return {
        ...job,
        status: 'queued',
        next_retry_at: nowMs,
        last_error: event.message ?? job.last_error,
      };
    }

    case 'user_confirmed':
    case 'user_discarded': {
      if (job.status !== 'needs_review') {
        throw new Error(`Chỉ xác nhận/hủy được job ở trạng thái "needs_review".`);
      }
      return {
        ...job,
        status: 'done',
        next_retry_at: 0,
        last_error: null,
      };
    }
  }
}

// ============================================================================
// Helper thuần cho giờ nhắc bữa ăn (HH:MM)
// ============================================================================

export const DEFAULT_REMINDER_TIMES: ReadonlyArray<string> = [
  '07:30',
  '12:00',
  '18:30',
];

export interface ParsedReminderTime {
  hour: number;
  minute: number;
  normalized: string;
}

/**
 * Parse chuỗi giờ dạng "H:MM" hoặc "HH:MM" (00:00 – 23:59).
 */
export function parseReminderTime(raw: string): ParsedReminderTime | null {
  const trimmed = raw.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  return {
    hour,
    minute,
    normalized: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * Chuẩn hóa danh sách giờ nhắc: lọc hợp lệ, bỏ trùng, giữ thứ tự tăng dần.
 */
export function normalizeReminderTimes(times: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const valid: ParsedReminderTime[] = [];
  for (const t of times) {
    const parsed = parseReminderTime(t);
    if (!parsed || seen.has(parsed.normalized)) continue;
    seen.add(parsed.normalized);
    valid.push(parsed);
  }
  valid.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  return valid.map((v) => v.normalized);
}

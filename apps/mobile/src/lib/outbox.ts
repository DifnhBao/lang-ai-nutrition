import { AppState, type AppStateStatus } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import {
  isJobDueForSync,
  isParseJobType,
  transitionOutboxJob,
  type OutboxJobState,
  type OutboxJobStatus,
  type OutboxJobType,
  type OutboxParseJobType,
} from '../shared/outbox';
import { ParseResponseSchema, type ParseResponse } from '../shared/schemas/parse';
import { CommitMealPayloadSchema, type CommitMealPayload } from '../shared/schemas/rpc';
import {
  ApiRequestError,
  DEFAULT_TZ,
  isNetworkFailureError,
  parseAudioMeal,
  parseImageLabel,
  parseImageReceipt,
  parseTextMeal,
  submitCommitMealPayload,
} from './api';

const OUTBOX_DB_NAME = 'lang_outbox.db';
const OUTBOX_MEDIA_DIR_NAME = 'outbox_media';
const DONE_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface OutboxParseTextPayload {
  text: string;
  tz: string;
}

export interface OutboxParseAudioPayload {
  mime: 'audio/mp4' | 'audio/m4a';
  tz: string;
}

export interface OutboxParseImagePayload {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  tz: string;
}

export interface OutboxJobRecord extends OutboxJobState {
  user_id: string;
  payload_json: string;
  media_uri: string | null;
  result_json: string | null;
  created_at: number;
  updated_at: number;
}

export interface OutboxReviewDraft {
  job: OutboxJobRecord;
  jobType: OutboxParseJobType;
  parseResult: ParseResponse;
  mediaUri: string | null;
  inputText: string | null;
}

export interface OutboxSummary {
  needsReview: OutboxReviewDraft[];
  queuedCount: number;
  processingCount: number;
  failedJobs: OutboxJobRecord[];
}

export type OutboxEvent =
  | { type: 'changed' }
  | { type: 'draft_ready'; jobId: string; jobType: OutboxParseJobType }
  | { type: 'meal_synced'; jobId: string; totalKcal: number; deduplicated: boolean };

type OutboxListener = (event: OutboxEvent) => void;

const listeners = new Set<OutboxListener>();

function emitOutboxEvent(event: OutboxEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Không để lỗi ở 1 subscriber phá hỏng worker
    }
  }
}

export function subscribeOutboxEvents(listener: OutboxListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let activeWorker: { userId: string; controller: AbortController } | null = null;
let syncInFlight = false;
let syncQueuedAgain = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

async function getOutboxDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(OUTBOX_DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS outbox_jobs (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NOT NULL,
          job_type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          media_uri TEXT,
          status TEXT NOT NULL DEFAULT 'queued',
          result_json TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          next_retry_at INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_outbox_jobs_user_status
          ON outbox_jobs (user_id, status, created_at);
      `);
      // Khôi phục job bị kẹt ở 'processing' nếu app bị tắt ngang giữa chừng
      const now = Date.now();
      await db.runAsync(
        `UPDATE outbox_jobs
         SET status = 'queued', next_retry_at = 0, updated_at = ?
         WHERE status = 'processing'`,
        [now],
      );
      return db;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function getOutboxMediaDirectory(): Directory {
  const dir = new Directory(Paths.document, OUTBOX_MEDIA_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

/**
 * Sao chép tệp media tạm (cache) vào thư mục bền vững Paths.document/outbox_media/
 * để không bị Android dọn sạch khi ở trạng thái offline hoặc khởi động lại app.
 */
async function persistMediaForOutbox(
  sourceUri: string,
  jobId: string,
  ext: '.m4a' | '.jpg',
): Promise<string> {
  const sourceFile = new File(sourceUri);
  if (!sourceFile.exists) {
    throw new Error('Không tìm thấy tệp media cục bộ để lưu offline.');
  }

  const outboxDir = getOutboxMediaDirectory();
  const destFile = new File(outboxDir, `${jobId}${ext}`);
  await sourceFile.copy(destFile, { overwrite: true });

  return destFile.uri;
}

export function deleteOutboxMediaFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Bỏ qua nếu tệp đã bị xóa trước đó
  }
}

function isNetStateOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

/**
 * Kiểm tra nhanh trạng thái kết nối mạng của thiết bị qua NetInfo.
 */
export async function isDeviceOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    return isNetStateOnline(state);
  } catch {
    return true;
  }
}

async function insertOutboxRow(row: OutboxJobRecord): Promise<OutboxJobRecord> {
  const db = await getOutboxDb();
  // INSERT OR IGNORE đảm bảo idempotency theo khóa chính id (Idempotency-Key / p_client_id)
  await db.runAsync(
    `INSERT OR IGNORE INTO outbox_jobs (
      id, user_id, job_type, payload_json, media_uri, status,
      result_json, attempts, next_retry_at, last_error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      row.id,
      row.user_id,
      row.job_type,
      row.payload_json,
      row.media_uri,
      row.status,
      row.result_json,
      row.attempts,
      row.next_retry_at,
      row.last_error,
      row.created_at,
      row.updated_at,
    ],
  );
  emitOutboxEvent({ type: 'changed' });
  void syncOutbox(row.user_id);
  return row;
}

/**
 * Loại A1: Đưa câu nhập chữ vào hàng đợi offline.
 */
export async function enqueueParseTextJob(params: {
  userId: string;
  text: string;
  tz?: string;
  idempotencyKey?: string;
}): Promise<OutboxJobRecord> {
  const id = params.idempotencyKey ?? Crypto.randomUUID();
  const now = Date.now();
  const payload: OutboxParseTextPayload = {
    text: params.text.trim(),
    tz: params.tz ?? DEFAULT_TZ,
  };
  return insertOutboxRow({
    id,
    user_id: params.userId,
    job_type: 'parse_text',
    payload_json: JSON.stringify(payload),
    media_uri: null,
    status: 'queued',
    result_json: null,
    attempts: 0,
    next_retry_at: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
  });
}

// Transfer file ownership only after SQLite has durably accepted the job.
async function insertMediaJob(sourceUri: string, row: OutboxJobRecord): Promise<OutboxJobRecord> {
  try {
    await insertOutboxRow(row);
  } catch (err) {
    if (row.media_uri !== sourceUri) deleteOutboxMediaFile(row.media_uri);
    throw err;
  }
  if (row.media_uri !== sourceUri) deleteOutboxMediaFile(sourceUri);
  return row;
}

/**
 * Loại A2: Sao chép file ghi âm .m4a sang thư mục bền vững và đưa vào hàng đợi offline.
 */
export async function enqueueParseAudioJob(params: {
  userId: string;
  sourceUri: string;
  mime?: 'audio/mp4' | 'audio/m4a';
  tz?: string;
  idempotencyKey?: string;
}): Promise<OutboxJobRecord> {
  const id = params.idempotencyKey ?? Crypto.randomUUID();
  const durableUri = await persistMediaForOutbox(params.sourceUri, id, '.m4a');
  const now = Date.now();
  const payload: OutboxParseAudioPayload = {
    mime: params.mime ?? 'audio/mp4',
    tz: params.tz ?? DEFAULT_TZ,
  };
  return insertMediaJob(params.sourceUri, {
    id,
    user_id: params.userId,
    job_type: 'parse_audio',
    payload_json: JSON.stringify(payload),
    media_uri: durableUri,
    status: 'queued',
    result_json: null,
    attempts: 0,
    next_retry_at: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
  });
}

/**
 * Loại A3/A4: Sao chép file ảnh .jpg (nhãn hoặc hóa đơn) sang thư mục bền vững và đưa vào hàng đợi offline.
 */
export async function enqueueParseImageJob(params: {
  userId: string;
  jobType: 'parse_label' | 'parse_receipt';
  sourceUri: string;
  mime?: 'image/jpeg' | 'image/png' | 'image/webp';
  tz?: string;
  idempotencyKey?: string;
}): Promise<OutboxJobRecord> {
  const id = params.idempotencyKey ?? Crypto.randomUUID();
  const durableUri = await persistMediaForOutbox(params.sourceUri, id, '.jpg');
  const now = Date.now();
  const payload: OutboxParseImagePayload = {
    mime: params.mime ?? 'image/jpeg',
    tz: params.tz ?? DEFAULT_TZ,
  };
  return insertMediaJob(params.sourceUri, {
    id,
    user_id: params.userId,
    job_type: params.jobType,
    payload_json: JSON.stringify(payload),
    media_uri: durableUri,
    status: 'queued',
    result_json: null,
    attempts: 0,
    next_retry_at: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
  });
}

/**
 * Loại B: Lưu nguyên CommitMealPayload (mang p_client_id UUID cố định) cho Ăn lại 1 chạm lúc offline.
 */
export async function enqueueCommitMealJob(params: {
  userId: string;
  payload: CommitMealPayload;
}): Promise<OutboxJobRecord> {
  const validated = CommitMealPayloadSchema.parse(params.payload);
  const now = Date.now();
  return insertOutboxRow({
    id: validated.p_client_id,
    user_id: params.userId,
    job_type: 'commit_meal',
    payload_json: JSON.stringify(validated),
    media_uri: null,
    status: 'queued',
    result_json: null,
    attempts: 0,
    next_retry_at: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
  });
}

function parseDraftFromRow(row: OutboxJobRecord): OutboxReviewDraft | null {
  if (!isParseJobType(row.job_type) || !row.result_json) return null;
  try {
    const raw = JSON.parse(row.result_json);
    const parsed = ParseResponseSchema.safeParse(raw);
    if (!parsed.success) return null;

    let inputText: string | null = null;
    if (row.job_type === 'parse_text') {
      try {
        const p = JSON.parse(row.payload_json) as Partial<OutboxParseTextPayload>;
        inputText = typeof p.text === 'string' ? p.text : null;
      } catch {
        inputText = null;
      }
    }

    return {
      job: row,
      jobType: row.job_type,
      parseResult: parsed.data,
      mediaUri: row.media_uri,
      inputText,
    };
  } catch {
    return null;
  }
}

/**
 * Đọc tổng hợp hàng đợi hiện tại của user để hiển thị PendingDraftsBanner.
 */
export async function getOutboxSummary(userId: string): Promise<OutboxSummary> {
  const db = await getOutboxDb();
  const rows = await db.getAllAsync<OutboxJobRecord>(
    `SELECT * FROM outbox_jobs
     WHERE user_id = ? AND status != 'done'
     ORDER BY created_at ASC`,
    [userId],
  );

  const needsReview: OutboxReviewDraft[] = [];
  const failedJobs: OutboxJobRecord[] = [];
  let queuedCount = 0;
  let processingCount = 0;

  for (const row of rows) {
    if (row.status === 'needs_review') {
      const draft = parseDraftFromRow(row);
      if (draft) {
        needsReview.push(draft);
      }
    } else if (row.status === 'queued') {
      queuedCount += 1;
    } else if (row.status === 'processing') {
      processingCount += 1;
    } else if (row.status === 'failed') {
      failedJobs.push(row);
    }
  }

  return { needsReview, queuedCount, processingCount, failedJobs };
}

/**
 * Xóa job khỏi hàng đợi SQLite và dọn sạch file media cục bộ tương ứng
 * (gọi khi người dùng đã bấm Lưu hoặc Hủy trên Thẻ xác nhận).
 */
export async function removeOutboxJobAndMedia(jobId: string): Promise<void> {
  const db = await getOutboxDb();
  const existing = await db.getFirstAsync<Pick<OutboxJobRecord, 'media_uri'>>(
    `SELECT media_uri FROM outbox_jobs WHERE id = ?`,
    [jobId],
  );
  await db.runAsync(`DELETE FROM outbox_jobs WHERE id = ?`, [jobId]);
  deleteOutboxMediaFile(existing?.media_uri);
  emitOutboxEvent({ type: 'changed' });
}

/**
 * Thử lại toàn bộ các mục đang ở trạng thái failed.
 */
export async function retryFailedOutboxJobs(userId: string): Promise<void> {
  const db = await getOutboxDb();
  const now = Date.now();
  await db.runAsync(
    `UPDATE outbox_jobs
     SET status = 'queued', attempts = 0, next_retry_at = 0, last_error = NULL, updated_at = ?
     WHERE user_id = ? AND status = 'failed'`,
    [now, userId],
  );
  emitOutboxEvent({ type: 'changed' });
  void syncOutbox(userId);
}

/**
 * Xóa toàn bộ các mục failed cùng file media cục bộ của chúng.
 */
export async function clearFailedOutboxJobs(userId: string): Promise<void> {
  const db = await getOutboxDb();
  const rows = await db.getAllAsync<Pick<OutboxJobRecord, 'id' | 'media_uri'>>(
    `SELECT id, media_uri FROM outbox_jobs WHERE user_id = ? AND status = 'failed'`,
    [userId],
  );
  for (const r of rows) {
    deleteOutboxMediaFile(r.media_uri);
  }
  await db.runAsync(
    `DELETE FROM outbox_jobs WHERE user_id = ? AND status = 'failed'`,
    [userId],
  );
  emitOutboxEvent({ type: 'changed' });
}

async function updateJobState(
  db: SQLite.SQLiteDatabase,
  next: OutboxJobState,
  resultJson?: string | null,
): Promise<void> {
  const now = Date.now();
  if (resultJson !== undefined) {
    await db.runAsync(
      `UPDATE outbox_jobs
       SET status = ?, attempts = ?, next_retry_at = ?, last_error = ?, result_json = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.status,
        next.attempts,
        next.next_retry_at,
        next.last_error,
        resultJson,
        now,
        next.id,
      ],
    );
  } else {
    await db.runAsync(
      `UPDATE outbox_jobs
       SET status = ?, attempts = ?, next_retry_at = ?, last_error = ?, updated_at = ?
       WHERE id = ?`,
      [next.status, next.attempts, next.next_retry_at, next.last_error, now, next.id],
    );
  }
}

async function executeSingleJob(
  db: SQLite.SQLiteDatabase,
  row: OutboxJobRecord,
  signal: AbortSignal,
): Promise<void> {
  const options = { idempotencyKey: row.id, expectedUserId: row.user_id, signal };
  const startNow = Date.now();
  const processing = transitionOutboxJob(row, { type: 'start' }, startNow);
  await updateJobState(db, processing);
  emitOutboxEvent({ type: 'changed' });

  try {
    if (signal.aborted) throw new Error('Phiên đồng bộ đã kết thúc.');
    if (isParseJobType(row.job_type)) {
      let response: ParseResponse;

      if (row.job_type === 'parse_text') {
        const payload = JSON.parse(row.payload_json) as OutboxParseTextPayload;
        response = await parseTextMeal(payload.text, payload.tz ?? DEFAULT_TZ, options);
      } else if (row.job_type === 'parse_audio') {
        const payload = JSON.parse(row.payload_json) as OutboxParseAudioPayload;
        if (!row.media_uri) {
          throw new ApiRequestError('Thiếu tệp ghi âm offline.', {
            isNetworkError: false,
            isRetryable: false,
          });
        }
        const file = new File(row.media_uri);
        if (!file.exists) {
          throw new ApiRequestError('Tệp ghi âm offline không còn tồn tại trên máy.', {
            isNetworkError: false,
            isRetryable: false,
          });
        }
        const b64 = await file.base64();
        response = await parseAudioMeal(b64, payload.mime ?? 'audio/mp4', payload.tz ?? DEFAULT_TZ, options);
      } else {
        const payload = JSON.parse(row.payload_json) as OutboxParseImagePayload;
        if (!row.media_uri) {
          throw new ApiRequestError('Thiếu tệp ảnh offline.', {
            isNetworkError: false,
            isRetryable: false,
          });
        }
        const file = new File(row.media_uri);
        if (!file.exists) {
          throw new ApiRequestError('Tệp ảnh offline không còn tồn tại trên máy.', {
            isNetworkError: false,
            isRetryable: false,
          });
        }
        const b64 = await file.base64();
        response =
          row.job_type === 'parse_label'
            ? await parseImageLabel(b64, payload.mime ?? 'image/jpeg', payload.tz ?? DEFAULT_TZ, options)
            : await parseImageReceipt(
                b64,
                payload.mime ?? 'image/jpeg',
                payload.tz ?? DEFAULT_TZ,
                options,
              );
      }

      if (row.job_type === 'parse_label' && !response.label) {
        throw new ApiRequestError(
          'Không đọc được bảng dinh dưỡng trong ảnh. Hãy chụp gần và rõ hơn.',
          { isNetworkError: false, isRetryable: false },
        );
      }

      // Loại A: LUÔN chuyển sang needs_review, tuyệt đối KHÔNG tự commit!
      const reviewed = transitionOutboxJob(processing, { type: 'parse_success' }, Date.now());
      await updateJobState(db, reviewed, JSON.stringify(response));
      if (signal.aborted) return;
      emitOutboxEvent({
        type: 'draft_ready',
        jobId: row.id,
        jobType: row.job_type,
      });
      emitOutboxEvent({ type: 'changed' });
      return;
    }

    // Loại B: commit_meal (Ăn lại 1 chạm lúc offline) với p_client_id cố định
    const parsedPayload = CommitMealPayloadSchema.safeParse(JSON.parse(row.payload_json));
    if (!parsedPayload.success) {
      throw new ApiRequestError('Dữ liệu bữa ăn offline không hợp lệ.', {
        isNetworkError: false,
        isRetryable: false,
      });
    }

    const commitRes = await submitCommitMealPayload(parsedPayload.data, options);
    const done = transitionOutboxJob(processing, { type: 'commit_success' }, Date.now());
    await updateJobState(db, done);
    if (signal.aborted) return;
    emitOutboxEvent({
      type: 'meal_synced',
      jobId: row.id,
      totalKcal: commitRes.total_kcal,
      deduplicated: commitRes.deduplicated,
    });
    emitOutboxEvent({ type: 'changed' });
  } catch (err) {
    const errNow = Date.now();
    const message = err instanceof Error ? err.message : 'Lỗi đồng bộ không xác định.';

    // Hết phiên đăng nhập (401) -> tạm dừng không đốt lượt retry
    if (signal.aborted || (err instanceof ApiRequestError && err.status === 401)) {
      const paused = transitionOutboxJob(processing, { type: 'pause', message }, errNow);
      await updateJobState(db, paused);
      emitOutboxEvent({ type: 'changed' });
      return;
    }

    const isRetryable =
      (err instanceof ApiRequestError && (err.isRetryable || err.isNetworkError)) ||
      isNetworkFailureError(err);

    const next = transitionOutboxJob(
      processing,
      isRetryable
        ? { type: 'retryable_error', message }
        : { type: 'fatal_error', message },
      errNow,
    );
    await updateJobState(db, next);
    emitOutboxEvent({ type: 'changed' });
  }
}

function scheduleNextRetryTimer(userId: string, delayMs: number): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  const safeDelay = Math.max(500, Math.min(delayMs, 65_000));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void syncOutbox(userId);
  }, safeDelay);
}

/**
 * Quét và xử lý các mục đang ở trạng thái `queued` khi thiết bị có mạng.
 * Có khóa chống chạy song song để tránh gửi lặp đồng thời.
 */
export async function syncOutbox(userId: string): Promise<void> {
  const worker = activeWorker;
  if (!worker || worker.userId !== userId) return;
  const signal = worker.controller.signal;
  if (syncInFlight) {
    syncQueuedAgain = true;
    return;
  }

  syncInFlight = true;
  try {
    if (!(await isDeviceOnline()) || signal.aborted) return;
    const db = await getOutboxDb();

    // Dọn các bản ghi `done` đã cũ hơn 24h (giữ ngắn để bảo vệ idempotency cục bộ)
    await db.runAsync(
      `DELETE FROM outbox_jobs WHERE status = 'done' AND updated_at < ?`,
      [Date.now() - DONE_RETENTION_MS],
    );

    const queuedRows = await db.getAllAsync<OutboxJobRecord>(
      `SELECT * FROM outbox_jobs
       WHERE user_id = ? AND status = 'queued'
       ORDER BY created_at ASC`,
      [userId],
    );

    let earliestFutureRetry: number | null = null;
    for (const row of queuedRows) {
      const stillOnline = await isDeviceOnline();
      if (signal.aborted) return;
      if (!stillOnline) break;

      const now = Date.now();
      if (!isJobDueForSync(row, now)) {
        if (earliestFutureRetry === null || row.next_retry_at < earliestFutureRetry) {
          earliestFutureRetry = row.next_retry_at;
        }
        continue;
      }

      await executeSingleJob(db, row, signal);
    }

    // Kiểm tra xem sau vòng chạy còn job nào cần đợi backoff không
    const nextPending = await db.getFirstAsync<{ min_retry: number | null }>(
      `SELECT MIN(next_retry_at) AS min_retry
       FROM outbox_jobs
       WHERE user_id = ? AND status = 'queued'`,
      [userId],
    );
    const minRetry = nextPending?.min_retry ?? earliestFutureRetry;
    if (!signal.aborted && minRetry !== null && minRetry !== undefined) {
      const waitMs = Math.max(500, minRetry - Date.now());
      scheduleNextRetryTimer(userId, waitMs);
    }
  } catch {
    // Không làm crash app nếu SQLite hoặc NetInfo tạm thời bận
  } finally {
    syncInFlight = false;
    if (syncQueuedAgain) {
      syncQueuedAgain = false;
      if (activeWorker) void syncOutbox(activeWorker.userId);
    }
  }
}

/**
 * Khởi chạy bộ lắng nghe NetInfo + AppState cho user đang đăng nhập.
 * Trả về hàm dọn dẹp khi đăng xuất / unmount.
 */
export function startOutboxWorker(userId: string): () => void {
  if (!userId) return () => {};

  const controller = new AbortController();
  activeWorker = { userId, controller };
  const unsubscribeNet = NetInfo.addEventListener((state) => {
    if (isNetStateOnline(state)) {
      void syncOutbox(userId);
    }
  });

  const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      void syncOutbox(userId);
    }
  });

  // Quét ngay lúc mở app
  void syncOutbox(userId);

  return () => {
    controller.abort();
    if (activeWorker?.controller === controller) activeWorker = null;
    unsubscribeNet();
    appStateSub.remove();
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };
}

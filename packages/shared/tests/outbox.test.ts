import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTBOX_MAX_ATTEMPTS,
  canEnqueueOutboxId,
  computeOutboxBackoffMs,
  isJobDueForSync,
  normalizeReminderTimes,
  parseReminderTime,
  transitionOutboxJob,
  type OutboxJobState,
} from '../src/outbox.ts';

function makeJob(overrides: Partial<OutboxJobState> = {}): OutboxJobState {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    job_type: 'parse_audio',
    status: 'queued',
    attempts: 0,
    next_retry_at: 0,
    last_error: null,
    ...overrides,
  };
}

describe('Outbox state machine & backoff', () => {
  it('transitions Loại A (parse_*) to needs_review and NEVER allows direct commit_success', () => {
    const queued = makeJob({ job_type: 'parse_audio' });
    const processing = transitionOutboxJob(queued, { type: 'start' }, 1_000);
    assert.equal(processing.status, 'processing');

    // Nguyên tắc #1: Loại A không được tự commit_success
    assert.throws(
      () => transitionOutboxJob(processing, { type: 'commit_success' }, 2_000),
      /không được phép tự commit/,
    );

    const needsReview = transitionOutboxJob(processing, { type: 'parse_success' }, 2_000);
    assert.equal(needsReview.status, 'needs_review');
    assert.equal(needsReview.last_error, null);

    const done = transitionOutboxJob(needsReview, { type: 'user_confirmed' }, 5_000);
    assert.equal(done.status, 'done');
  });

  it('transitions Loại B (commit_meal) directly to done on commit_success', () => {
    const queued = makeJob({ job_type: 'commit_meal' });
    const processing = transitionOutboxJob(queued, { type: 'start' }, 1_000);

    assert.throws(
      () => transitionOutboxJob(processing, { type: 'parse_success' }, 2_000),
      /không dùng sự kiện parse_success/,
    );

    const done = transitionOutboxJob(processing, { type: 'commit_success' }, 2_000);
    assert.equal(done.status, 'done');
    assert.equal(done.last_error, null);
  });

  it('retries with exponential backoff up to 5 attempts then marks failed', () => {
    let job = makeJob({ job_type: 'parse_label' });
    let now = 10_000;

    for (let attempt = 1; attempt < OUTBOX_MAX_ATTEMPTS; attempt++) {
      job = transitionOutboxJob(job, { type: 'start' }, now);
      job = transitionOutboxJob(
        job,
        { type: 'retryable_error', message: `Network error #${attempt}` },
        now,
      );
      assert.equal(job.status, 'queued');
      assert.equal(job.attempts, attempt);
      const expectedBackoff = computeOutboxBackoffMs(attempt);
      assert.equal(job.next_retry_at, now + expectedBackoff);
      assert.equal(isJobDueForSync(job, now + expectedBackoff - 1), false);
      assert.equal(isJobDueForSync(job, now + expectedBackoff), true);
      now = job.next_retry_at;
    }

    // Lần thử thứ 5 thất bại -> failed
    job = transitionOutboxJob(job, { type: 'start' }, now);
    job = transitionOutboxJob(
      job,
      { type: 'retryable_error', message: 'Network error #5' },
      now,
    );
    assert.equal(job.status, 'failed');
    assert.equal(job.attempts, OUTBOX_MAX_ATTEMPTS);
    assert.equal(isJobDueForSync(job, now + 999_999), false);
  });

  it('marks failed immediately on fatal 4xx error without waiting for 5 retries', () => {
    const processing = transitionOutboxJob(
      makeJob({ job_type: 'parse_receipt' }),
      { type: 'start' },
      1_000,
    );
    const failed = transitionOutboxJob(
      processing,
      { type: 'fatal_error', message: 'HTTP 400 Bad Request' },
      2_000,
    );
    assert.equal(failed.status, 'failed');
    assert.equal(failed.attempts, 1);
    assert.equal(failed.last_error, 'HTTP 400 Bad Request');
  });

  it('pauses without consuming retry attempts when offline/session paused', () => {
    const processing = transitionOutboxJob(
      makeJob({ job_type: 'commit_meal', attempts: 1 }),
      { type: 'start' },
      5_000,
    );
    const paused = transitionOutboxJob(
      processing,
      { type: 'pause', message: 'Mất kết nối mạng' },
      6_000,
    );
    assert.equal(paused.status, 'queued');
    assert.equal(paused.attempts, 1);
    assert.equal(isJobDueForSync(paused, 6_000), true);
  });

  it('prevents duplicate enqueue for the same id / client_id', () => {
    const seen = new Set<string>(['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);
    assert.equal(canEnqueueOutboxId(seen, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), false);
    assert.equal(canEnqueueOutboxId(seen, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), true);
    assert.equal(canEnqueueOutboxId(seen, '   '), false);
  });
});

describe('Reminder time helpers', () => {
  it('parses valid HH:MM and rejects invalid times', () => {
    assert.deepEqual(parseReminderTime('7:30'), {
      hour: 7,
      minute: 30,
      normalized: '07:30',
    });
    assert.deepEqual(parseReminderTime('18:30'), {
      hour: 18,
      minute: 30,
      normalized: '18:30',
    });
    assert.equal(parseReminderTime('24:00'), null);
    assert.equal(parseReminderTime('12:60'), null);
    assert.equal(parseReminderTime('abc'), null);
  });

  it('normalizes, deduplicates, and sorts reminder times', () => {
    assert.deepEqual(normalizeReminderTimes(['18:30', '7:30', '12:00', '07:30', '99:99']), [
      '07:30',
      '12:00',
      '18:30',
    ]);
  });
});

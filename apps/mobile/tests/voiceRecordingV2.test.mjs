import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSymmetricWaveformBars,
  createWaveformHistory,
  METERING_MAX_DB,
  METERING_MIN_DB,
  normalizeMeteringDb,
  pushWaveformSample,
  smoothMeteringLevel,
  WAVEFORM_BAR_COUNT,
} from '../src/lib/voiceMetering.ts';
import { createVoiceRecorderController } from '../src/lib/voiceRecorderMachine.ts';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createFakeClockAndTimers() {
  let currentMs = 1_000_000;
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();

  return {
    now: () => currentMs,
    advance: (ms) => {
      currentMs += ms;
    },
    setIntervalFn: (cb, ms) => {
      const id = nextId++;
      intervals.set(id, { cb, ms });
      return id;
    },
    clearIntervalFn: (id) => {
      intervals.delete(id);
    },
    setTimeoutFn: (cb, ms) => {
      const id = nextId++;
      timeouts.set(id, { cb, ms });
      return id;
    },
    clearTimeoutFn: (id) => {
      timeouts.delete(id);
    },
    tickIntervals: () => {
      for (const entry of Array.from(intervals.values())) {
        entry.cb();
      }
    },
    fireAllTimeouts: () => {
      for (const [id, entry] of Array.from(timeouts.entries())) {
        timeouts.delete(id);
        entry.cb();
      }
    },
    activeIntervalCount: () => intervals.size,
    activeTimeoutCount: () => timeouts.size,
  };
}

function createFakeRecorder(uri, opts = {}) {
  let statusListeners = [];
  let meteringValue = Object.prototype.hasOwnProperty.call(opts, 'initialMetering')
    ? opts.initialMetering
    : -25;
  let throwOnStatus = false;

  const rec = {
    uri,
    prepareCalls: 0,
    recordCalls: 0,
    stopCalls: 0,
    listenerRemovals: 0,
    prepareDeferred: opts.deferPrepare ? createDeferred() : null,
    stopDeferred: opts.deferStop ? createDeferred() : null,
    setMetering: (v) => {
      meteringValue = v;
    },
    setThrowOnStatus: (v) => {
      throwOnStatus = v;
    },
    emitNativeEvent: (evt) => {
      for (const fn of Array.from(statusListeners)) {
        fn(evt);
      }
    },
    activeListenerCount: () => statusListeners.length,
    prepareToRecordAsync: async () => {
      rec.prepareCalls += 1;
      if (rec.prepareDeferred) {
        await rec.prepareDeferred.promise;
      }
    },
    record: () => {
      rec.recordCalls += 1;
    },
    stop: async () => {
      rec.stopCalls += 1;
      if (rec.stopDeferred) {
        await rec.stopDeferred.promise;
      }
    },
    getStatus: () => {
      if (throwOnStatus) {
        throw new Error('Native getStatus error');
      }
      return {
        isRecording: rec.recordCalls > 0 && rec.stopCalls === 0,
        metering: meteringValue,
        url: uri,
      };
    },
    addStatusListener: (listener) => {
      statusListeners.push(listener);
      return {
        remove: () => {
          rec.listenerRemovals += 1;
          statusListeners = statusListeners.filter((l) => l !== listener);
        },
      };
    },
  };
  return rec;
}

// =========================================================================
// 1. Real Audio Metering & Waveform Math (Pure TS)
// =========================================================================

test('voiceMetering: handles undefined, null, NaN, -160 silence, 0 dBFS peak, and monotonic levels', () => {
  // Missing / invalid -> null (metering unavailable)
  assert.equal(normalizeMeteringDb(undefined), null);
  assert.equal(normalizeMeteringDb(null), null);
  assert.equal(normalizeMeteringDb(Number.NaN), null);
  assert.equal(normalizeMeteringDb(Number.POSITIVE_INFINITY), null);

  // Silence (-160 and <= METERING_MIN_DB) -> 0 (NOT null!)
  assert.equal(normalizeMeteringDb(-160), 0);
  assert.equal(normalizeMeteringDb(METERING_MIN_DB), 0);

  // Max loudness (0 dBFS) -> 1 (NEVER treated as falsy/missing!)
  assert.equal(normalizeMeteringDb(0), 1);
  assert.equal(normalizeMeteringDb(METERING_MAX_DB), 1);

  // Quiet < normal < loud speech
  const quiet = normalizeMeteringDb(-46);
  const normal = normalizeMeteringDb(-28);
  const loud = normalizeMeteringDb(-10);
  assert.ok(quiet !== null && normal !== null && loud !== null);
  assert.ok(quiet > 0 && quiet < normal && normal < loud && loud < 1);

  // Asymmetric smoothing
  const attacked = smoothMeteringLevel(0, 1);
  const decayed = smoothMeteringLevel(1, 0);
  assert.ok(attacked > 0.3 && attacked < 0.7);
  assert.ok(decayed > 0.5 && decayed < 0.9);

  // Silence history produces flat 0 symmetric bars (0% randomness)
  const emptyHistory = createWaveformHistory(WAVEFORM_BAR_COUNT);
  const silentBars = computeSymmetricWaveformBars(emptyHistory, WAVEFORM_BAR_COUNT);
  assert.equal(silentBars.length, WAVEFORM_BAR_COUNT);
  assert.equal(silentBars.every((v) => v === 0), true);

  // Loud sample peaks at center and tapers symmetrically toward edges
  const loudHistory = pushWaveformSample(emptyHistory, 1, WAVEFORM_BAR_COUNT);
  const bars = computeSymmetricWaveformBars(loudHistory, WAVEFORM_BAR_COUNT);
  const centerIdx = Math.floor(WAVEFORM_BAR_COUNT / 2);
  assert.equal(bars[centerIdx], 1);
  assert.equal(bars[0], bars[WAVEFORM_BAR_COUNT - 1]);
  assert.ok(bars[centerIdx] > bars[0]);
});

// =========================================================================
// 2. Permission, AppState Focus Blur, and Start/Cancel Race Conditions
// =========================================================================

test('voiceRecorderMachine: permission denied vs permanently denied, and AppState blur during permission dialog', async () => {
  const clock = createFakeClockAndTimers();
  const permDeferred = createDeferred();
  const deletedFiles = [];
  let createdCount = 0;

  const ctrl = createVoiceRecorderController({
    ensurePermission: () => permDeferred.promise,
    prepareAudioMode: async () => {},
    createRecorder: () => {
      createdCount += 1;
      return createFakeRecorder(`file:///rec-${createdCount}.m4a`);
    },
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async () => {},
    ...clock,
  });

  const startPromise = ctrl.startSession();
  assert.equal(ctrl.getState().phase, 'requesting_permission');
  assert.equal(ctrl.getState().sheetVisible, true);
  assert.equal(ctrl.getTelemetry().elapsedMs, 0);

  // Android permission dialog causes AppState -> inactive / background: MUST NOT cancel session!
  ctrl.handleAppStateChange('inactive');
  ctrl.handleAppStateChange('background');
  assert.equal(ctrl.getState().phase, 'requesting_permission');

  // User permanently denies permission
  permDeferred.resolve({ granted: false, canAskAgain: false });
  await startPromise;
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(ctrl.getState().errorCode, 'permission_denied_permanent');
  assert.equal(ctrl.getState().canAskPermissionAgain, false);
  assert.equal(ctrl.getState().busy, false);
  assert.equal(createdCount, 0);
  assert.equal(clock.activeIntervalCount(), 0);
  ctrl.dispose();
});

test('voiceRecorderMachine: permission or prepare resolving AFTER user cancel never starts recording', async () => {
  const clock = createFakeClockAndTimers();
  const permDeferred = createDeferred();
  const deletedFiles = [];
  let createdRec = null;

  // Case A: Cancel while requesting permission
  const ctrlA = createVoiceRecorderController({
    ensurePermission: () => permDeferred.promise,
    prepareAudioMode: async () => {},
    createRecorder: () => {
      createdRec = createFakeRecorder('file:///should-not-exist.m4a');
      return createdRec;
    },
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async () => {},
    ...clock,
  });

  const startA = ctrlA.startSession();
  await ctrlA.cancelSession();
  assert.equal(ctrlA.getState().phase, 'idle');
  assert.equal(ctrlA.getState().sheetVisible, false);

  permDeferred.resolve({ granted: true });
  await startA;
  assert.equal(ctrlA.getState().phase, 'idle');
  assert.equal(createdRec, null);
  ctrlA.dispose();

  // Case B: Cancel while prepareToRecordAsync is pending
  const recB = createFakeRecorder('file:///late-prepare.m4a', { deferPrepare: true });
  const ctrlB = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => recB,
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async () => {},
    ...clock,
  });

  const startB = ctrlB.startSession();
  // Chờ luồng bất đồng bộ tới đúng bước prepareToRecordAsync
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ctrlB.getState().phase, 'preparing');
  assert.equal(recB.prepareCalls, 1);

  await ctrlB.cancelSession();
  assert.equal(ctrlB.getState().phase, 'idle');

  // Now prepare resolves late -> must stop/release local recorder, delete temp file, NEVER call record()!
  recB.prepareDeferred.resolve();
  await startB;
  assert.equal(recB.recordCalls, 0);
  assert.equal(deletedFiles.includes('file:///late-prepare.m4a'), true);
  assert.equal(ctrlB.getState().phase, 'idle');
  assert.equal(clock.activeIntervalCount(), 0);
  ctrlB.dispose();
});

// =========================================================================
// 3. Metering Samples, Unavailable Metering, Cancel, Short Tap & Stop/Submit
// =========================================================================

test('voiceRecorderMachine: real metering telemetry, metering unavailable fallback, and clean cancel', async () => {
  const clock = createFakeClockAndTimers();
  const rec = createFakeRecorder('file:///meter-test.m4a', { initialMetering: 0 });
  const deletedFiles = [];
  const telemetrySamples = [];
  let processCalls = 0;

  const ctrl = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => rec,
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async () => {
      processCalls += 1;
    },
    ...clock,
  });

  ctrl.subscribeTelemetry((t) => telemetrySamples.push(t));
  await ctrl.startSession();
  assert.equal(ctrl.getState().phase, 'recording');
  assert.equal(clock.activeIntervalCount(), 1);

  // Sample 1: 0 dBFS (peak loudness — must NOT be treated as missing!)
  clock.advance(90);
  clock.tickIntervals();
  assert.equal(ctrl.getTelemetry().meteringDb, 0);
  assert.equal(ctrl.getTelemetry().meteringAvailable, true);
  assert.equal(ctrl.getTelemetry().elapsedMs, 90);

  // Sample 2: -160 dBFS (silence)
  rec.setMetering(-160);
  clock.advance(90);
  clock.tickIntervals();
  assert.equal(ctrl.getTelemetry().meteringDb, -160);
  assert.equal(ctrl.getTelemetry().meteringAvailable, true);

  // Sample 3: getStatus throws -> does NOT crash recording
  rec.setThrowOnStatus(true);
  clock.advance(90);
  clock.tickIntervals();
  assert.equal(ctrl.getState().phase, 'recording');

  // Cancel cleans up recorder, interval, listener, and deletes temp file without submitting
  await ctrl.cancelSession();
  assert.equal(ctrl.getState().phase, 'idle');
  assert.equal(processCalls, 0);
  assert.equal(rec.stopCalls, 1);
  assert.equal(rec.activeListenerCount(), 0);
  assert.equal(clock.activeIntervalCount(), 0);
  assert.deepEqual(deletedFiles, ['file:///meter-test.m4a']);

  // Session 2: metering completely unavailable (undefined / NaN)
  const recNoMeter = createFakeRecorder('file:///no-meter.m4a', {
    initialMetering: undefined,
  });
  const ctrl2 = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => recNoMeter,
    deleteTempFile: () => {},
    processRecording: async () => {},
    ...clock,
  });
  await ctrl2.startSession();
  for (let i = 0; i < 4; i++) {
    clock.advance(90);
    clock.tickIntervals();
  }
  assert.equal(ctrl2.getTelemetry().meteringAvailable, false);
  assert.equal(ctrl2.getTelemetry().meteringDb, null);
  ctrl.dispose();
  ctrl2.dispose();
});

// =========================================================================
// 4. Manual Stop, Double-Tap Stop, Auto-Stop 30s & Native Event Single-Flight
// =========================================================================

test('voiceRecorderMachine: manual stop + double-tap + native auto-stop produce strictly ONE submission and no duplicate stop()', async () => {
  const clock = createFakeClockAndTimers();
  const submissions = [];
  const deletedFiles = [];

  // Case A: Manual double-tap stop while stop() is async
  const recA = createFakeRecorder('file:///double-tap.m4a', { deferStop: true });
  const ctrlA = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => recA,
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async (cap, ctx) => {
      ctx.onFileReadFinished();
      submissions.push(cap);
    },
    ...clock,
  });

  await ctrlA.startSession();
  clock.advance(2500);
  const p1 = ctrlA.stopAndSubmit();
  const p2 = ctrlA.stopAndSubmit(); // double-tap
  assert.equal(ctrlA.getState().phase, 'stopping');
  assert.equal(ctrlA.getState().busy, true);

  // Back / backdrop close must be blocked while stopping
  await ctrlA.closeSheet();
  assert.equal(ctrlA.getState().sheetVisible, true);

  recA.stopDeferred.resolve();
  await Promise.all([p1, p2]);
  assert.equal(recA.stopCalls, 1);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].uri, 'file:///double-tap.m4a');
  assert.equal(ctrlA.getState().phase, 'idle');
  assert.equal(ctrlA.getState().sheetVisible, false);
  ctrlA.dispose();
  await Promise.resolve();
  assert.deepEqual(deletedFiles, [], 'Confirmation owns the audio after successful handoff');

  // Case B: Native auto-stop fires FIRST at 30s -> MUST NOT call recorder.stop() again, AND manual stop right after is ignored!
  const recB = createFakeRecorder('file:///auto-native.m4a');
  const nativeSubmissions = [];
  const ctrlB = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => recB,
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async (cap, ctx) => {
      ctx.onFileReadFinished();
      nativeSubmissions.push(cap);
    },
    ...clock,
  });

  await ctrlB.startSession();
  clock.advance(30_000);
  recB.emitNativeEvent({
    isFinished: true,
    hasError: false,
    error: null,
    url: 'file:///auto-native.m4a',
  });
  // Simultaneous manual stop & timer tick
  clock.tickIntervals();
  await ctrlB.stopAndSubmit();
  // Drain microtasks
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(recB.stopCalls, 0, 'Must NOT call recorder.stop() again when native already finished');
  assert.equal(nativeSubmissions.length, 1);
  assert.equal(nativeSubmissions[0].uri, 'file:///auto-native.m4a');
  assert.equal(clock.activeIntervalCount(), 0);
  ctrlB.dispose();
});

// =========================================================================
// 5. Stale Session Isolation, Teardown Sequencing, In-Flight Read & Timeout Recovery
// =========================================================================

test('voiceRecorderMachine: stale native callbacks & old cleanup never touch new session; new start waits for old teardown', async () => {
  const clock = createFakeClockAndTimers();
  const rec1 = createFakeRecorder('file:///session-1.m4a', { deferStop: true });
  const rec2 = createFakeRecorder('file:///session-2.m4a');
  const recorders = [rec1, rec2];
  let idx = 0;
  const deletedFiles = [];
  const submissions = [];

  const ctrl = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => recorders[idx++],
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async (cap, ctx) => {
      ctx.onFileReadFinished();
      submissions.push(cap);
    },
    ...clock,
  });

  // Start session 1, then cancel while stop() is still pending
  await ctrl.startSession();
  const cancelP = ctrl.cancelSession();

  // Start session 2 while session 1's recorder stop() has NOT finished yet
  const start2P = ctrl.startSession();
  await Promise.resolve();
  // Session 2 must wait for session 1 teardown before creating rec2
  assert.equal(idx, 1);

  // Finish session 1 teardown
  rec1.stopDeferred.resolve();
  await cancelP;
  await start2P;
  assert.equal(idx, 2);
  assert.equal(ctrl.getState().phase, 'recording');

  // Stale native callback from session 1 arrives during session 2 -> MUST BE IGNORED
  rec1.emitNativeEvent({
    isFinished: true,
    hasError: false,
    error: null,
    url: 'file:///session-1.m4a',
  });
  assert.equal(ctrl.getState().phase, 'recording');
  assert.equal(submissions.length, 0);

  // Stop session 2 -> submits ONLY session 2's URL, session 2's file was NOT deleted by session 1 cleanup
  clock.advance(2000);
  await ctrl.stopAndSubmit();
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].uri, 'file:///session-2.m4a');
  assert.deepEqual(deletedFiles, ['file:///session-1.m4a']);
  ctrl.dispose();
});

test('voiceRecorderMachine: file read in-flight protection, timeout recovery, late API response & background abort', async () => {
  const clock = createFakeClockAndTimers();
  const deletedFiles = [];
  const readDeferred = createDeferred();
  const apiDeferred = createDeferred();
  let handoffCount = 0;
  let recCounter = 0;

  const ctrl = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => {
      recCounter += 1;
      return createFakeRecorder(`file:///proc-${recCounter}.m4a`);
    },
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async (_cap, ctx) => {
      try {
        await readDeferred.promise;
      } finally {
        ctx.onFileReadFinished();
      }
      await apiDeferred.promise;
      if (ctx.isCurrentSession()) {
        handoffCount += 1;
      }
    },
    processingTimeoutMs: 5000,
    ...clock,
  });

  await ctrl.startSession();
  clock.advance(3000);
  const stopP = ctrl.stopAndSubmit();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ctrl.getState().phase, 'processing');
  assert.equal(ctrl.getState().busy, true);

  // Processing times out WHILE readAudioAsBase64 is still in-flight!
  clock.fireAllTimeouts();
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(ctrl.getState().errorCode, 'processing_timeout');
  assert.equal(ctrl.getState().busy, false, 'Modal must unlock on timeout so user can recover');
  // File MUST NOT be deleted yet while readDeferred is still in-flight!
  assert.equal(deletedFiles.includes('file:///proc-1.m4a'), false);

  // Once file read finishes, queued delete runs immediately
  readDeferred.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(deletedFiles.includes('file:///proc-1.m4a'), true);

  // Late API response arrives AFTER timeout -> MUST NOT trigger ConfirmationCard handoff
  apiDeferred.resolve();
  await stopP;
  assert.equal(handoffCount, 0);
  assert.equal(clock.activeTimeoutCount(), 0);

  // User recovers by starting a new recording ("Ghi lại"), then puts app into background
  await ctrl.startSession();
  assert.equal(ctrl.getState().phase, 'recording');
  ctrl.handleAppStateChange('background');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(ctrl.getState().errorCode, 'background_aborted');
  assert.equal(deletedFiles.includes('file:///proc-2.m4a'), true);

  // Returning to foreground MUST NOT auto-restart recorder
  ctrl.handleAppStateChange('active');
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(recCounter, 2);

  ctrl.dispose();
  assert.equal(clock.activeIntervalCount(), 0);
  assert.equal(clock.activeTimeoutCount(), 0);
});

test('voiceRecorderMachine: short recording (<500ms) and upload/AI rejection both clean up and recover cleanly', async () => {
  const clock = createFakeClockAndTimers();
  const deletedFiles = [];
  let shouldFailProcess = false;
  let recCounter = 0;

  const ctrl = createVoiceRecorderController({
    ensurePermission: async () => ({ granted: true }),
    prepareAudioMode: async () => {},
    createRecorder: () => {
      recCounter += 1;
      return createFakeRecorder(`file:///err-${recCounter}.m4a`);
    },
    deleteTempFile: (u) => deletedFiles.push(u),
    processRecording: async (_cap, ctx) => {
      ctx.onFileReadFinished();
      if (shouldFailProcess) {
        throw new Error('Mất kết nối máy chủ');
      }
    },
    ...clock,
  });

  // 1. Short recording (200ms < 500ms)
  await ctrl.startSession();
  clock.advance(200);
  await ctrl.stopAndSubmit();
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(ctrl.getState().errorCode, 'short_recording');
  assert.equal(ctrl.getState().busy, false);
  assert.deepEqual(deletedFiles, ['file:///err-1.m4a']);

  // 2. Upload / AI failure -> cleans up file, unlocks modal, shows real error message
  shouldFailProcess = true;
  await ctrl.startSession();
  clock.advance(2000);
  await ctrl.stopAndSubmit();
  assert.equal(ctrl.getState().phase, 'error');
  assert.equal(ctrl.getState().errorCode, 'processing_failed');
  assert.equal(ctrl.getState().errorMessage, 'Mất kết nối máy chủ');
  assert.equal(ctrl.getState().busy, false);
  assert.deepEqual(deletedFiles, ['file:///err-1.m4a', 'file:///err-2.m4a']);

  // 3. Can cleanly close sheet (e.g., switch to text mode) after error
  await ctrl.closeSheet();
  assert.equal(ctrl.getState().phase, 'idle');
  assert.equal(ctrl.getState().sheetVisible, false);

  ctrl.dispose();
});

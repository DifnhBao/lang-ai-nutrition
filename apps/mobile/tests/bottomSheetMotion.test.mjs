import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeBottomSheetAnimation,
  createInitialBottomSheetLifecycle,
  requestBottomSheetVisibility,
} from '../src/components/ui/bottomSheetLifecycle.ts';

test('BottomSheet lifecycle: initial visible=false starts dismissed and stays no-op on false', () => {
  const s0 = createInitialBottomSheetLifecycle(false);
  assert.equal(s0.phase, 'dismissed');
  assert.equal(s0.mounted, false);
  assert.equal(s0.token, 0);

  const req = requestBottomSheetVisibility(s0, false);
  assert.equal(req.action, 'none');
  assert.equal(req.nextState.mounted, false);
  assert.equal(req.nextState.phase, 'dismissed');

  // Stale/spurious completion while dismissed never fires onDismissed
  const done = completeBottomSheetAnimation(req.nextState, {
    kind: 'close',
    token: 0,
    finished: true,
  });
  assert.equal(done.shouldNotifyDismissed, false);
  assert.equal(done.nextState.mounted, false);
});

test('BottomSheet lifecycle: initial visible=true starts opening and completes cleanly', () => {
  const s0 = createInitialBottomSheetLifecycle(true);
  assert.equal(s0.phase, 'opening');
  assert.equal(s0.mounted, true);
  assert.equal(s0.token, 1);

  const dup = requestBottomSheetVisibility(s0, true);
  assert.equal(dup.action, 'none');

  const opened = completeBottomSheetAnimation(s0, {
    kind: 'open',
    token: s0.token,
    finished: true,
  });
  assert.equal(opened.shouldNotifyDismissed, false);
  assert.equal(opened.nextState.phase, 'open');
  assert.equal(opened.nextState.mounted, true);
});

test('BottomSheet lifecycle: open -> close notifies onDismissed strictly once', () => {
  let state = createInitialBottomSheetLifecycle(false);

  const tOpen = requestBottomSheetVisibility(state, true);
  assert.equal(tOpen.action, 'start_open');
  assert.equal(tOpen.nextState.phase, 'opening');
  assert.equal(tOpen.nextState.mounted, true);
  state = tOpen.nextState;

  const cOpen = completeBottomSheetAnimation(state, {
    kind: 'open',
    token: state.token,
    finished: true,
  });
  assert.equal(cOpen.shouldNotifyDismissed, false);
  assert.equal(cOpen.nextState.phase, 'open');
  state = cOpen.nextState;

  const tClose = requestBottomSheetVisibility(state, false);
  assert.equal(tClose.action, 'start_close');
  assert.equal(tClose.nextState.phase, 'closing');
  assert.equal(tClose.nextState.mounted, true);
  const closeToken = tClose.nextState.token;
  state = tClose.nextState;

  // Repeated false while closing is a no-op
  const dupClose = requestBottomSheetVisibility(state, false);
  assert.equal(dupClose.action, 'none');

  const cClose = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: closeToken,
    finished: true,
  });
  assert.equal(cClose.shouldNotifyDismissed, true);
  assert.equal(cClose.nextState.phase, 'dismissed');
  assert.equal(cClose.nextState.mounted, false);
  state = cClose.nextState;

  // Re-delivering the exact same close completion must NOT notify a second time
  const dupComplete = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: closeToken,
    finished: true,
  });
  assert.equal(dupComplete.shouldNotifyDismissed, false);
  assert.equal(dupComplete.nextState.mounted, false);
});

test('BottomSheet lifecycle: close requested during opening ignores stale open callback', () => {
  let state = createInitialBottomSheetLifecycle(false);

  const tOpen = requestBottomSheetVisibility(state, true);
  const openToken = tOpen.nextState.token;
  state = tOpen.nextState;

  const tClose = requestBottomSheetVisibility(state, false);
  assert.equal(tClose.action, 'start_close');
  assert.equal(tClose.nextState.phase, 'closing');
  assert.equal(tClose.nextState.mounted, true);
  const closeToken = tClose.nextState.token;
  assert.ok(closeToken > openToken);
  state = tClose.nextState;

  // Stale open callback arrives (either finished=false or finished=true) -> ignored
  const staleOpenInterrupted = completeBottomSheetAnimation(state, {
    kind: 'open',
    token: openToken,
    finished: false,
  });
  assert.equal(staleOpenInterrupted.nextState.phase, 'closing');
  assert.equal(staleOpenInterrupted.shouldNotifyDismissed, false);

  const staleOpenFinished = completeBottomSheetAnimation(state, {
    kind: 'open',
    token: openToken,
    finished: true,
  });
  assert.equal(staleOpenFinished.nextState.phase, 'closing');
  assert.equal(staleOpenFinished.shouldNotifyDismissed, false);

  // Close completes normally
  const cClose = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: closeToken,
    finished: true,
  });
  assert.equal(cClose.nextState.phase, 'dismissed');
  assert.equal(cClose.nextState.mounted, false);
  assert.equal(cClose.shouldNotifyDismissed, true);
});

test('BottomSheet lifecycle: reopen during closing prevents stale close from unmounting or firing onDismissed', () => {
  let state = createInitialBottomSheetLifecycle(true);
  state = completeBottomSheetAnimation(state, {
    kind: 'open',
    token: state.token,
    finished: true,
  }).nextState;

  const tClose = requestBottomSheetVisibility(state, false);
  const closeToken = tClose.nextState.token;
  state = tClose.nextState;
  assert.equal(state.phase, 'closing');
  assert.equal(state.mounted, true);

  // User reopens sheet before close animation finishes
  const tReopen = requestBottomSheetVisibility(state, true);
  assert.equal(tReopen.action, 'start_open');
  assert.equal(tReopen.nextState.phase, 'opening');
  assert.equal(tReopen.nextState.mounted, true);
  const reopenToken = tReopen.nextState.token;
  assert.ok(reopenToken > closeToken);
  state = tReopen.nextState;

  // Stale close callback arrives with finished=true -> MUST NOT unmount or fire onDismissed
  const staleClose = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: closeToken,
    finished: true,
  });
  assert.equal(staleClose.shouldNotifyDismissed, false);
  assert.equal(staleClose.nextState.phase, 'opening');
  assert.equal(staleClose.nextState.mounted, true);

  // New open completes
  const cReopen = completeBottomSheetAnimation(staleClose.nextState, {
    kind: 'open',
    token: reopenToken,
    finished: true,
  });
  assert.equal(cReopen.shouldNotifyDismissed, false);
  assert.equal(cReopen.nextState.phase, 'open');
  assert.equal(cReopen.nextState.mounted, true);
});

test('BottomSheet lifecycle: finished=false never transitions to dismissed or notifies onDismissed', () => {
  let state = createInitialBottomSheetLifecycle(true);
  const tClose = requestBottomSheetVisibility(state, false);
  state = tClose.nextState;

  const interrupted = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: state.token,
    finished: false,
  });
  assert.equal(interrupted.shouldNotifyDismissed, false);
  assert.equal(interrupted.nextState.phase, 'closing');
  assert.equal(interrupted.nextState.mounted, true);
});

test('BottomSheet lifecycle: rapid open/close/open/close sequence fires onDismissed only on final close', () => {
  let state = createInitialBottomSheetLifecycle(false);
  let dismissedCount = 0;

  // Cycle 1: open -> close (interrupted) -> reopen -> close (completes)
  const r1 = requestBottomSheetVisibility(state, true);
  state = r1.nextState;
  const r2 = requestBottomSheetVisibility(state, false);
  const staleCloseToken = r2.nextState.token;
  state = r2.nextState;
  const r3 = requestBottomSheetVisibility(state, true);
  state = r3.nextState;

  const lateClose = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: staleCloseToken,
    finished: true,
  });
  if (lateClose.shouldNotifyDismissed) dismissedCount += 1;
  state = lateClose.nextState;
  assert.equal(dismissedCount, 0);
  assert.equal(state.mounted, true);

  const r4 = requestBottomSheetVisibility(state, false);
  state = r4.nextState;
  const finalClose = completeBottomSheetAnimation(state, {
    kind: 'close',
    token: state.token,
    finished: true,
  });
  if (finalClose.shouldNotifyDismissed) dismissedCount += 1;
  state = finalClose.nextState;

  assert.equal(dismissedCount, 1);
  assert.equal(state.phase, 'dismissed');
  assert.equal(state.mounted, false);
});

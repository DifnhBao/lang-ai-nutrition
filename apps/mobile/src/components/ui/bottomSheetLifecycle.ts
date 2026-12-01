/**
 * Pure deterministic lifecycle state helper for BottomSheetModal open/close motion.
 *
 * Phân biệt rõ:
 * - requestedVisible (prop `visible` từ cha)
 * - mounted (trạng thái mount native `<Modal>`)
 * - phase: 'dismissed' | 'opening' | 'open' | 'closing'
 *
 * Không import react-native để unit test trực tiếp bằng `node --test`.
 */

export type BottomSheetMotionPhase = 'dismissed' | 'opening' | 'open' | 'closing';

export interface BottomSheetLifecycleState {
  phase: BottomSheetMotionPhase;
  /** true trong opening | open | closing; false chỉ khi dismissed */
  mounted: boolean;
  /** Token đơn điệu chặn callback hoàn tất lỗi thời khi mở/đóng nhanh */
  token: number;
  /** Bảo đảm onDismissed chỉ gọi đúng 1 lần cho mỗi lần đóng hợp lệ */
  dismissedNotifiedForToken: number;
}

export interface BottomSheetVisibilityTransition {
  nextState: BottomSheetLifecycleState;
  action: 'none' | 'start_open' | 'start_close';
}

export interface BottomSheetCompletionResult {
  nextState: BottomSheetLifecycleState;
  shouldNotifyDismissed: boolean;
}

export function createInitialBottomSheetLifecycle(
  initialVisible: boolean,
): BottomSheetLifecycleState {
  if (initialVisible) {
    return {
      phase: 'opening',
      mounted: true,
      token: 1,
      dismissedNotifiedForToken: 0,
    };
  }
  return {
    phase: 'dismissed',
    mounted: false,
    token: 0,
    dismissedNotifiedForToken: 0,
  };
}

export function requestBottomSheetVisibility(
  state: BottomSheetLifecycleState,
  requestedVisible: boolean,
): BottomSheetVisibilityTransition {
  if (requestedVisible) {
    if (state.phase === 'opening' || state.phase === 'open') {
      return { nextState: state, action: 'none' };
    }
    return {
      nextState: {
        phase: 'opening',
        mounted: true,
        token: state.token + 1,
        dismissedNotifiedForToken: state.dismissedNotifiedForToken,
      },
      action: 'start_open',
    };
  }

  // requestedVisible === false
  if (state.phase === 'dismissed' || state.phase === 'closing') {
    return { nextState: state, action: 'none' };
  }

  return {
    nextState: {
      phase: 'closing',
      mounted: true, // Giữ Modal mounted trong suốt animation đóng
      token: state.token + 1,
      dismissedNotifiedForToken: state.dismissedNotifiedForToken,
    },
    action: 'start_close',
  };
}

export function completeBottomSheetAnimation(
  state: BottomSheetLifecycleState,
  event: {
    kind: 'open' | 'close';
    token: number;
    finished: boolean;
  },
): BottomSheetCompletionResult {
  // Bỏ qua callback lỗi thời (ví dụ người dùng đã mở lại trong lúc đóng) hoặc animation bị ngắt (finished=false)
  if (event.token !== state.token || !event.finished) {
    return { nextState: state, shouldNotifyDismissed: false };
  }

  if (event.kind === 'open' && state.phase === 'opening') {
    return {
      nextState: {
        ...state,
        phase: 'open',
        mounted: true,
      },
      shouldNotifyDismissed: false,
    };
  }

  if (event.kind === 'close' && state.phase === 'closing') {
    const shouldNotify = state.dismissedNotifiedForToken !== event.token;
    return {
      nextState: {
        ...state,
        phase: 'dismissed',
        mounted: false,
        dismissedNotifiedForToken: event.token,
      },
      shouldNotifyDismissed: shouldNotify,
    };
  }

  return { nextState: state, shouldNotifyDismissed: false };
}

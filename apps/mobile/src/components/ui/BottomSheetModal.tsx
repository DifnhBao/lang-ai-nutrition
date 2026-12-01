import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useKeyboardHeight } from '../../lib/useKeyboardHeight';
import { COLORS, RADII, SHADOWS, SPACE, TOUCH_TARGET } from '../../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../../theme/typography';
import {
  completeBottomSheetAnimation,
  createInitialBottomSheetLifecycle,
  requestBottomSheetVisibility,
  type BottomSheetLifecycleState,
} from './bottomSheetLifecycle';

const BACKDROP_OPEN_MS = 220;
const BACKDROP_CLOSE_MS = 180;
const SHEET_OPEN_MS = 240;
const SHEET_CLOSE_MS = 190;
const REDUCE_MOTION_MS = 90;
const SHEET_SLIDE_OFFSET = 260;

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  /**
   * Callback tùy chọn do BottomSheetModal quản lý (không phụ thuộc Modal.onDismiss chỉ có trên iOS).
   * Chỉ được gọi đúng 1 lần sau khi animation đóng hoàn tất hợp lệ và native Modal chuyển sang ẩn.
   */
  onDismissed?: () => void;
  /** Khóa đóng sheet khi đang lưu/gửi mạng (chặn cả nút Back Android & chạm nền tối) */
  busy?: boolean;
  /** Cho phép chạm nền tối hoặc nút Back để đóng (mặc định true) */
  dismissable?: boolean;
  title?: string;
  subtitle?: string;
  /** Slot hiển thị phía trước tiêu đề (vd icon sparkle sau Phase 2) */
  headerLeft?: React.ReactNode;
  /** Slot hiển thị góc phải trên cùng thay nút ✕ mặc định hoặc bổ sung */
  headerRight?: React.ReactNode;
  /** Hiện nút đóng ✕ góc phải (mặc định true khi có title) */
  showCloseButton?: boolean;
  /** Slot trang trí góc trên phải (cành lá botanical_sprig) */
  topRightDecoration?: React.ReactNode;
  /** Slot trang trí sát cạnh đáy (phong cảnh voice_village_footer) */
  bottomDecoration?: React.ReactNode;
  /** Bật ScrollView nội bộ cho thân sheet (mặc định true) */
  scrollable?: boolean;
  /** Chiều cao tối đa sheet (mặc định '90%') */
  maxHeight?: DimensionValue;
  /** Vùng nút hành động neo đáy luôn hiển thị */
  footer?: React.ReactNode;
  children: React.ReactNode;
  sheetStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Bottom Sheet chuẩn V2 dùng chung toàn app:
 * - Animation mượt trên native driver: backdrop fade (220/180ms) + sheet translateY (240/190ms),
 *   tôn trọng Reduce Motion (fade nhanh ~90ms).
 * - Phân tách rõ requested visibility, mounted, opening, open, closing, dismissed
 *   để chống callback lỗi thời khi mở/đóng nhanh và tránh backdrop vô hình chặn màn hình nền.
 * - An toàn bàn phím Android edge-to-edge nhờ useKeyboardHeight(), Back Android & busy lock.
 */
export function BottomSheetModal({
  visible,
  onClose,
  onDismissed,
  busy = false,
  dismissable = true,
  title,
  subtitle,
  headerLeft,
  headerRight,
  showCloseButton = true,
  topRightDecoration,
  bottomDecoration,
  scrollable = true,
  maxHeight = '90%',
  footer,
  children,
  sheetStyle,
  contentStyle,
}: BottomSheetModalProps) {
  const keyboardHeight = useKeyboardHeight();
  const [reduceMotion, setReduceMotion] = useState(false);

  const [lifecycle, setLifecycle] = useState<BottomSheetLifecycleState>(() =>
    createInitialBottomSheetLifecycle(visible),
  );
  const lifecycleRef = useRef<BottomSheetLifecycleState>(lifecycle);
  lifecycleRef.current = lifecycle;

  const backdropOpacity = useRef(new Animated.Value(visible ? 0 : 0)).current;
  const sheetTranslateY = useRef(
    new Animated.Value(visible ? SHEET_SLIDE_OFFSET : SHEET_SLIDE_OFFSET),
  ).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const reduceMotionRef = useRef(false);
  const onDismissedRef = useRef(onDismissed);
  onDismissedRef.current = onDismissed;
  const pendingDismissedTokenRef = useRef<number | null>(null);
  const hasRunInitialOpenRef = useRef(false);
  const unmountedRef = useRef(false);

  useEffect(() => {
    reduceMotionRef.current = reduceMotion;
  }, [reduceMotion]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      pendingDismissedTokenRef.current = null;
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
      // Vô hiệu hóa token khi unmount để không gọi callback lỗi thời
      lifecycleRef.current = {
        ...lifecycleRef.current,
        token: lifecycleRef.current.token + 1,
      };
    };
  }, []);

  useEffect(() => {
    const startMotion = (kind: 'open' | 'close', token: number) => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;

      const reduced = reduceMotionRef.current;

      if (kind === 'open') {
        if (reduced) {
          sheetTranslateY.setValue(0);
          const anim = Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: REDUCE_MOTION_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
            isInteraction: false,
          });
          activeAnimRef.current = anim;
          anim.start(({ finished }) => {
            if (unmountedRef.current) return;
            if (activeAnimRef.current === anim) activeAnimRef.current = null;
            const res = completeBottomSheetAnimation(lifecycleRef.current, {
              kind: 'open',
              token,
              finished,
            });
            if (res.nextState !== lifecycleRef.current) {
              lifecycleRef.current = res.nextState;
              setLifecycle(res.nextState);
            }
          });
          return;
        }

        const anim = Animated.parallel([
          Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: BACKDROP_OPEN_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
            isInteraction: false,
          }),
          Animated.timing(sheetTranslateY, {
            toValue: 0,
            duration: SHEET_OPEN_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
            isInteraction: false,
          }),
        ]);
        activeAnimRef.current = anim;
        anim.start(({ finished }) => {
          if (unmountedRef.current) return;
          if (activeAnimRef.current === anim) activeAnimRef.current = null;
          const res = completeBottomSheetAnimation(lifecycleRef.current, {
            kind: 'open',
            token,
            finished,
          });
          if (res.nextState !== lifecycleRef.current) {
            lifecycleRef.current = res.nextState;
            setLifecycle(res.nextState);
          }
        });
        return;
      }

      // kind === 'close'
      const anim = reduced
        ? Animated.timing(backdropOpacity, {
            toValue: 0,
            duration: REDUCE_MOTION_MS,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
            isInteraction: false,
          })
        : Animated.parallel([
            Animated.timing(backdropOpacity, {
              toValue: 0,
              duration: BACKDROP_CLOSE_MS,
              easing: Easing.in(Easing.cubic),
              useNativeDriver: true,
              isInteraction: false,
            }),
            Animated.timing(sheetTranslateY, {
              toValue: SHEET_SLIDE_OFFSET,
              duration: SHEET_CLOSE_MS,
              easing: Easing.in(Easing.cubic),
              useNativeDriver: true,
              isInteraction: false,
            }),
          ]);

      activeAnimRef.current = anim;
      anim.start(({ finished }) => {
        if (unmountedRef.current) return;
        if (activeAnimRef.current === anim) activeAnimRef.current = null;
        const res = completeBottomSheetAnimation(lifecycleRef.current, {
          kind: 'close',
          token,
          finished,
        });
        if (res.shouldNotifyDismissed) {
          pendingDismissedTokenRef.current = res.nextState.token;
        }
        if (res.nextState !== lifecycleRef.current) {
          lifecycleRef.current = res.nextState;
          setLifecycle(res.nextState);
        }
      });
    };

    // Trường hợp mount lần đầu với visible=true -> chạy animation mở cho token=1
    if (!hasRunInitialOpenRef.current) {
      hasRunInitialOpenRef.current = true;
      if (visible && lifecycleRef.current.phase === 'opening') {
        startMotion('open', lifecycleRef.current.token);
        return;
      }
    }

    const transition = requestBottomSheetVisibility(lifecycleRef.current, visible);
    if (transition.action === 'none') return;

    const prevPhase = lifecycleRef.current.phase;
    lifecycleRef.current = transition.nextState;
    setLifecycle(transition.nextState);

    if (transition.action === 'start_open') {
      pendingDismissedTokenRef.current = null;
      if (prevPhase === 'dismissed') {
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(reduceMotionRef.current ? 0 : SHEET_SLIDE_OFFSET);
      }
      startMotion('open', transition.nextState.token);
    } else if (transition.action === 'start_close') {
      startMotion('close', transition.nextState.token);
    }
  }, [visible, backdropOpacity, sheetTranslateY]);

  // Gọi onDismissed sau khi React commit gỡ <Modal> (lifecycle.mounted = false) để giảm nguy cơ chồng modal kế tiếp
  useEffect(() => {
    if (
      !lifecycle.mounted &&
      lifecycle.phase === 'dismissed' &&
      pendingDismissedTokenRef.current === lifecycle.token
    ) {
      pendingDismissedTokenRef.current = null;
      onDismissedRef.current?.();
    }
  }, [lifecycle]);

  if (!lifecycle.mounted) {
    return null;
  }

  const isClosing = lifecycle.phase === 'closing';
  const canDismiss = dismissable && !busy && !isClosing;

  const handleRequestClose = () => {
    if (canDismiss) {
      onClose();
    }
  };

  return (
    <Modal
      visible={lifecycle.mounted}
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.root,
          Platform.OS === 'android' &&
            keyboardHeight > 0 && { paddingBottom: keyboardHeight },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Lớp nền tối mờ fade độc lập trên native driver */}
        <Animated.View
          pointerEvents="none"
          style={[styles.backdropTint, { opacity: backdropOpacity }]}
        />

        {/* Vùng nền tối phía trên sheet — chạm để đóng khi canDismiss = true */}
        <Pressable
          style={styles.dismissBackdrop}
          onPress={handleRequestClose}
          accessibilityLabel="Đóng hộp thoại"
          accessibilityRole="button"
          disabled={!canDismiss}
        />

        <Animated.View
          pointerEvents={isClosing ? 'none' : 'auto'}
          style={[
            styles.sheet,
            { maxHeight, transform: [{ translateY: sheetTranslateY }] },
            keyboardHeight > 0 && styles.sheetWithKeyboard,
            sheetStyle,
          ]}
        >
          {topRightDecoration ? (
            <View style={styles.topRightDecoration} pointerEvents="none">
              {topRightDecoration}
            </View>
          ) : null}

          {bottomDecoration ? (
            <View style={styles.bottomDecoration} pointerEvents="none">
              {bottomDecoration}
            </View>
          ) : null}

          <View style={styles.grabber} />

          {title || subtitle || headerLeft || headerRight ? (
            <View style={styles.header}>
              <View style={styles.headerMain}>
                <View style={styles.titleRow}>
                  {headerLeft}
                  {title ? (
                    <Text
                      style={[TYPOGRAPHY.sheetTitle, styles.titleText]}
                      numberOfLines={2}
                      maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                    >
                      {title}
                    </Text>
                  ) : null}
                </View>
                {subtitle ? (
                  <Text
                    style={styles.subtitleText}
                    numberOfLines={2}
                    maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>

              {headerRight ??
                (showCloseButton ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.closeBtn,
                      pressed && canDismiss && styles.closeBtnPressed,
                      !canDismiss && styles.closeBtnDisabled,
                    ]}
                    disabled={!canDismiss}
                    onPress={handleRequestClose}
                    accessibilityLabel="Đóng"
                    accessibilityRole="button"
                    hitSlop={6}
                  >
                    <Text style={styles.closeGlyph}>✕</Text>
                  </Pressable>
                ) : null)}
            </View>
          ) : null}

          {scrollable ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.scrollContent, contentStyle]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.staticContent, contentStyle]}>{children}</View>
          )}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropTint: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.backdrop,
  },
  dismissBackdrop: {
    flex: 1,
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingTop: SPACE.md,
    paddingHorizontal: SPACE.lg,
    paddingBottom: Platform.OS === 'android' ? SPACE.xl : 30,
    overflow: 'hidden',
    ...SHADOWS.sheet,
  },
  sheetWithKeyboard: {
    paddingBottom: SPACE.md,
  },
  topRightDecoration: {
    position: 'absolute',
    top: 0,
    right: 0,
    zIndex: 0,
  },
  bottomDecoration: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: SPACE.md,
    zIndex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginBottom: SPACE.md,
    zIndex: 1,
  },
  headerMain: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  titleText: {
    flexShrink: 1,
  },
  subtitleText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.inkMuted,
  },
  closeBtn: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -6,
    marginRight: -6,
  },
  closeBtnPressed: {
    opacity: 0.78,
  },
  closeBtnDisabled: {
    opacity: 0.4,
  },
  closeGlyph: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  scroll: {
    flexGrow: 0,
    zIndex: 1,
  },
  scrollContent: {
    gap: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  staticContent: {
    gap: SPACE.md,
    zIndex: 1,
  },
  footer: {
    paddingTop: SPACE.md,
    gap: SPACE.sm,
    zIndex: 1,
  },
});

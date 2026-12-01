import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { formatVoiceSheetClock } from '../lib/audio';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import type {
  VoiceRecorderPhase,
  VoiceRecorderSnapshot,
  VoiceTelemetrySnapshot,
} from '../lib/voiceRecorderMachine';
import {
  BORDER_WIDTH,
  COLORS,
  RADII,
  SHADOWS,
  SPACE,
  TABULAR_NUMS,
  TOUCH_TARGET,
} from '../theme/tokens';
import { FONT_SCALE_CAPS, TYPOGRAPHY } from '../theme/typography';
import { AppIcon, EditorialIllustration } from './illustrations';
import { BottomSheetModal, PrimaryButton, StatusBanner } from './ui';
import { VoiceWaveform } from './VoiceWaveform';

interface VoiceRecordingSheetProps {
  state: VoiceRecorderSnapshot;
  subscribeTelemetry: (listener: (t: VoiceTelemetrySnapshot) => void) => () => void;
  getTelemetry: () => VoiceTelemetrySnapshot;
  onCancel: () => void;
  onStopAndSubmit: () => void;
  onRetryRecord: () => void;
  onSwitchToText: () => void;
  onClose: () => void;
  /** Callback báo đã đóng hẳn (hết animation đóng và gỡ Modal) để đồng bộ handoff sang modal tiếp theo */
  onDismissed?: () => void;
}

const VILLAGE_ASPECT_RATIO = 800 / 280;

function getSheetTitle(phase: VoiceRecorderPhase): string {
  switch (phase) {
    case 'requesting_permission':
      return 'Đang xin quyền micro...';
    case 'preparing':
      return 'Đang chuẩn bị micro...';
    case 'recording':
      return 'Đang ghi bữa ăn...';
    case 'stopping':
      return 'Đang hoàn tất bản ghi...';
    case 'processing':
      return 'Đang xử lý bản ghi...';
    case 'error':
      return 'Không thể ghi âm';
    default:
      return 'Đang ghi bữa ăn...';
  }
}

/**
 * Pill đồng hồ ghi âm tách riêng để chỉ re-render theo giây mà không re-render Home hay toàn Sheet.
 * Chỉ chạy khi `phase === 'recording'`.
 */
const VoiceClockPill = React.memo(function VoiceClockPill({
  phase,
  subscribeTelemetry,
  getTelemetry,
}: {
  phase: VoiceRecorderPhase;
  subscribeTelemetry: (listener: (t: VoiceTelemetrySnapshot) => void) => () => void;
  getTelemetry: () => VoiceTelemetrySnapshot;
}) {
  const [displayClock, setDisplayClock] = useState('0:00');
  const lastClockRef = useRef('0:00');

  useEffect(() => {
    if (phase === 'idle' || phase === 'requesting_permission' || phase === 'preparing') {
      lastClockRef.current = '0:00';
      setDisplayClock('0:00');
      return;
    }

    if (phase !== 'recording') {
      return;
    }

    const initialClock = formatVoiceSheetClock(getTelemetry().elapsedMs);
    lastClockRef.current = initialClock;
    setDisplayClock(initialClock);

    return subscribeTelemetry((sample) => {
      const next = formatVoiceSheetClock(sample.elapsedMs);
      if (next !== lastClockRef.current) {
        lastClockRef.current = next;
        setDisplayClock(next);
      }
    });
  }, [phase, subscribeTelemetry, getTelemetry]);

  return (
    <View style={styles.clockPill} accessible accessibilityLabel={`Thời lượng ghi âm ${displayClock}`}>
      <Text
        style={[styles.clockText, TABULAR_NUMS]}
        maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
      >
        {displayClock}
      </Text>
    </View>
  );
});

/**
 * VoiceRecordingSheet chuẩn V2 theo Reference 01 (màn hình thứ 2):
 * - Dùng lại BottomSheetModal, EditorialIllustration (botanical_sprig & voice_village_footer) và AppIcon.
 * - Hàng 3 nút: Trái (Hủy) — Giữa (Micro chỉ báo trạng thái + pulse tôn trọng Reduce Motion) — Phải (Dừng & gửi).
 * - Không transcript giả, không phần trăm giả, không tự lưu bữa ăn.
 */
export const VoiceRecordingSheet = React.memo(function VoiceRecordingSheet({
  state,
  subscribeTelemetry,
  getTelemetry,
  onCancel,
  onStopAndSubmit,
  onRetryRecord,
  onSwitchToText,
  onClose,
  onDismissed,
}: VoiceRecordingSheetProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight();

  const [reduceMotion, setReduceMotion] = useState(false);
  const pulseAnim = useRef(new Animated.Value(0)).current;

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

  // Hiệu ứng pulse nhẹ biểu thị trạng thái đang ghi (KHÔNG phải phép đo âm thanh)
  useEffect(() => {
    if (state.phase !== 'recording' || reduceMotion) {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    loop.start();

    return () => {
      loop.stop();
      pulseAnim.setValue(0);
    };
  }, [state.phase, reduceMotion, pulseAnim]);

  const isRecording = state.phase === 'recording';
  const isPreparing =
    state.phase === 'requesting_permission' || state.phase === 'preparing';
  const isStoppingOrProcessing =
    state.phase === 'stopping' || state.phase === 'processing';
  const isError = state.phase === 'error';

  const showVillageFooter = windowHeight >= 640 && keyboardHeight === 0;
  // Bảo toàn tỷ lệ tự nhiên 800×280px (0% kéo giãn), giảm ~22% diện tích hiển thị theo chiều cao và đặt sát đáy Sheet
  const naturalFooterHeight = Math.round(windowWidth / VILLAGE_ASPECT_RATIO);
  const visibleFooterHeight = Math.round(naturalFooterHeight * 0.78);
  const contentBottomSpace = showVillageFooter
    ? Math.max(52, Math.min(76, Math.round(visibleFooterHeight * 0.68)))
    : SPACE.sm;

  const handleSwitchToTextPress = () => {
    if (state.busy) return;
    if (isRecording) {
      Alert.alert(
        'Bỏ đoạn ghi âm hiện tại?',
        'Đoạn ghi âm đang thu sẽ bị hủy để chuyển sang nhập bằng văn bản.',
        [
          { text: 'Tiếp tục ghi', style: 'cancel' },
          {
            text: 'Bỏ & nhập chữ',
            style: 'destructive',
            onPress: onSwitchToText,
          },
        ],
      );
      return;
    }
    onSwitchToText();
  };

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.24],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.42, 0.14, 0],
  });

  const topRightDecoration = useMemo(
    () => (
      <EditorialIllustration
        id="botanical_sprig"
        width={72}
        height={72}
        style={styles.botanicalSprig}
      />
    ),
    [],
  );

  const bottomDecoration = useMemo(
    () =>
      showVillageFooter ? (
        <View
          style={[styles.villageFooterWrap, { height: visibleFooterHeight }]}
          pointerEvents="none"
        >
          <EditorialIllustration
            id="voice_village_footer"
            width={windowWidth}
            height={naturalFooterHeight}
            resizeMode="contain"
            style={styles.villageFooterImage}
          />
        </View>
      ) : null,
    [showVillageFooter, visibleFooterHeight, windowWidth, naturalFooterHeight],
  );

  return (
    <BottomSheetModal
      visible={state.sheetVisible}
      onClose={onClose}
      onDismissed={onDismissed}
      busy={state.busy}
      dismissable={!state.busy}
      showCloseButton={false}
      maxHeight="76%"
      topRightDecoration={topRightDecoration}
      bottomDecoration={bottomDecoration}
      contentStyle={[styles.content, { paddingBottom: contentBottomSpace }]}
    >
      {/* Tiêu đề trạng thái thực + đồng hồ ghi âm */}
      <View style={styles.topBlock}>
        <Text
          style={[TYPOGRAPHY.sheetTitle, styles.titleText]}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
        >
          {getSheetTitle(state.phase)}
        </Text>

        {!isError ? (
          <VoiceClockPill
            phase={state.phase}
            subscribeTelemetry={subscribeTelemetry}
            getTelemetry={getTelemetry}
          />
        ) : null}
      </View>

      {/* Waveform thực (ẩn gọn khi ở trạng thái lỗi để nhường chỗ cho thông báo lỗi) */}
      {!isError ? (
        <VoiceWaveform
          phase={state.phase}
          subscribeTelemetry={subscribeTelemetry}
          getTelemetry={getTelemetry}
        />
      ) : null}

      {/* Hàng 3 thành phần cân đối theo Reference 01: Trái (Hủy) — Giữa (Mic chỉ báo trạng thái) — Phải (Dừng & gửi) */}
      <View style={styles.controlsRow}>
        <Pressable
          style={({ pressed }) => [
            styles.sideControlCol,
            pressed && !state.busy && styles.sideBtnPressed,
            state.busy && styles.btnDisabled,
          ]}
          disabled={state.busy}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Hủy ghi âm"
          accessibilityState={{ disabled: state.busy }}
        >
          <View style={styles.sideBtn}>
            <AppIcon name="close" size={20} color={COLORS.inkSecondary} />
          </View>
          <Text
            style={styles.sideBtnLabel}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            Hủy
          </Text>
        </Pressable>

        {/* Microphone trung tâm chỉ đóng vai trò chỉ báo trạng thái khi đang ghi */}
        <View
          style={styles.micCenterWrap}
          accessible
          accessibilityLabel={
            isRecording
              ? 'Đang thu âm bằng micro'
              : isStoppingOrProcessing
                ? 'Đang xử lý bản ghi âm'
                : isError
                  ? 'Ghi âm chưa hoàn tất'
                  : 'Đang chuẩn bị micro'
          }
        >
          {isRecording && !reduceMotion ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                {
                  transform: [{ scale: pulseScale }],
                  opacity: pulseOpacity,
                },
              ]}
            />
          ) : null}

          <View
            style={[
              styles.micHalo,
              isError && styles.micHaloError,
            ]}
          >
            <View
              style={[
                styles.micCore,
                isStoppingOrProcessing && styles.micCoreProcessing,
                isError && styles.micCoreError,
              ]}
            >
              {isPreparing || isStoppingOrProcessing ? (
                <ActivityIndicator size="small" color={COLORS.inkOnForest} />
              ) : (
                <AppIcon
                  name="mic"
                  size={28}
                  color={isError ? COLORS.danger : COLORS.inkOnForest}
                />
              )}
            </View>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.sideControlCol,
            pressed && isRecording && styles.sideBtnPressed,
            !isRecording && styles.btnDisabled,
          ]}
          disabled={!isRecording}
          onPress={onStopAndSubmit}
          accessibilityRole="button"
          accessibilityLabel="Dừng và gửi bản ghi"
          accessibilityState={{ disabled: !isRecording }}
        >
          <View style={[styles.sideBtn, isRecording && styles.stopBtnReady]}>
            <AppIcon
              name="stop"
              size={18}
              color={isRecording ? COLORS.ink : COLORS.disabledInk}
            />
          </View>
          <Text
            style={[
              styles.sideBtnLabel,
              isRecording ? styles.stopBtnLabelActive : styles.stopBtnLabelDisabled,
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
          >
            Dừng & gửi
          </Text>
        </Pressable>
      </View>

      {/* Dòng hướng dẫn trung thực / trạng thái xử lý / thông báo lỗi có thể phục hồi */}
      <View style={styles.statusBlock}>
        {isError ? (
          <View style={styles.errorBlock}>
            <StatusBanner
              variant="error"
              message={state.errorMessage ?? 'Không thể hoàn tất ghi âm.'}
            />
            <PrimaryButton
              label="Ghi lại"
              onPress={onRetryRecord}
              variant="primary"
              size="md"
              pill
              leftAdornment={
                <AppIcon name="mic" size={18} color={COLORS.inkOnForest} />
              }
            />
          </View>
        ) : isRecording ? (
          <>
            <Text
              style={styles.guidanceText}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
            >
              Hãy nói những món bạn vừa ăn...
            </Text>
            <Text
              style={styles.subHintText}
              maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
            >
              Tối đa 30 giây · Chạm nút dừng để gửi
            </Text>
          </>
        ) : isStoppingOrProcessing ? (
          <Text
            style={styles.guidanceText}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          >
            {state.phase === 'stopping'
              ? 'Đang hoàn tất tệp ghi âm...'
              : 'Đang xử lý bản ghi...'}
          </Text>
        ) : (
          <Text
            style={styles.guidanceText}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          >
            {state.phase === 'requesting_permission'
              ? 'Vui lòng cấp quyền micro để bắt đầu ghi âm.'
              : 'Đang khởi tạo micro...'}
          </Text>
        )}
      </View>

      {/* Lối chuyển sang nhập bằng văn bản */}
      <Pressable
        style={({ pressed }) => [
          styles.textSwitchBtn,
          pressed && !state.busy && styles.textSwitchBtnPressed,
          state.busy && styles.btnDisabled,
        ]}
        disabled={state.busy}
        onPress={handleSwitchToTextPress}
        accessibilityRole="button"
        accessibilityLabel="Hoặc nhập bằng văn bản"
        accessibilityState={{ disabled: state.busy }}
      >
        <AppIcon name="keyboard" size={18} color={COLORS.inkSecondary} />
        <Text
          style={styles.textSwitchLabel}
          numberOfLines={1}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
        >
          Hoặc nhập bằng văn bản
        </Text>
        <AppIcon name="chevron-right" size={16} color={COLORS.inkMuted} />
      </Pressable>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    gap: SPACE.md + 2,
    paddingTop: SPACE.xs,
  },
  botanicalSprig: {
    opacity: 0.88,
  },
  villageFooterWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  villageFooterImage: {
    opacity: 0.9,
  },
  topBlock: {
    alignItems: 'center',
    gap: SPACE.sm,
  },
  titleText: {
    textAlign: 'center',
  },
  clockPill: {
    backgroundColor: COLORS.sageSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
    minWidth: 64,
    alignItems: 'center',
  },
  clockText: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 19,
    color: COLORS.ink,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.lg,
    paddingVertical: SPACE.xs,
  },
  sideControlCol: {
    minWidth: 78,
    minHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sideBtn: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideBtnLabel: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  stopBtnLabelActive: {
    color: COLORS.ink,
  },
  stopBtnLabelDisabled: {
    color: COLORS.disabledInk,
  },
  stopBtnReady: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
    ...SHADOWS.card,
  },
  sideBtnPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
  btnDisabled: {
    opacity: 0.42,
  },
  micCenterWrap: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.sage,
  },
  micHalo: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micHaloError: {
    backgroundColor: COLORS.dangerSoft,
  },
  micCore: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.cta,
  },
  micCoreProcessing: {
    backgroundColor: COLORS.forestMid,
  },
  micCoreError: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDER_WIDTH.focused,
    borderColor: COLORS.dangerBorder,
    shadowOpacity: 0,
    elevation: 0,
  },
  statusBlock: {
    width: '100%',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACE.sm,
  },
  errorBlock: {
    width: '100%',
    gap: SPACE.md,
  },
  guidanceText: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  subHintText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  textSwitchBtn: {
    width: '100%',
    minHeight: TOUCH_TARGET.buttonMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACE.lg,
    paddingVertical: 11,
    gap: SPACE.sm,
    ...SHADOWS.card,
  },
  textSwitchBtnPressed: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  textSwitchLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
});

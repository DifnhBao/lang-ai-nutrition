import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  computeSymmetricWaveformBars,
  createWaveformHistory,
  normalizeMeteringDb,
  pushWaveformSample,
  smoothMeteringLevel,
  WAVEFORM_BAR_COUNT,
} from '../lib/voiceMetering';
import type {
  VoiceRecorderPhase,
  VoiceTelemetrySnapshot,
} from '../lib/voiceRecorderMachine';
import { COLORS, RADII } from '../theme/tokens';
import { FONT_SCALE_CAPS } from '../theme/typography';

interface VoiceWaveformProps {
  phase: VoiceRecorderPhase;
  subscribeTelemetry: (listener: (t: VoiceTelemetrySnapshot) => void) => () => void;
  getTelemetry: () => VoiceTelemetrySnapshot;
}

const MAX_BAR_HEIGHT = 40;
const MIN_SCALE_Y = 0.12; // ~4.8dp thanh nghỉ gọn, bo tròn ít biến dạng với bề rộng 3.5dp
const INTERPOLATION_MS = 85;

function barColorForIndex(index: number, total: number): string {
  const center = (total - 1) / 2;
  const normDist = Math.abs(index - center) / Math.max(1, center);
  if (normDist < 0.28) return COLORS.forest;
  if (normDist < 0.62) return COLORS.forestMid;
  return '#7DA96B';
}

/**
 * Waveform âm thanh ngang phản ứng với metering dBFS thực từ expo-audio (D10):
 * - Giữ nguyên 25 thanh và dữ liệu metering thực ~90ms từ `voiceMetering.ts` (0% Math.random()).
 * - Lưu lịch sử mẫu trong `useRef` để loại bỏ cập nhật React state và layout `height` theo từng mẫu metering thông thường.
 * - Dùng mảng `Animated.Value` cố định + `transform: [{ scaleY }]` và `opacity` nội suy ~85ms
 *   trên native driver (`useNativeDriver: true`, `isInteraction: false`).
 * - Tôn trọng Reduce Motion; dọn sạch animation khi ngừng ghi hoặc unmount; giữ fallback trung thực khi thiếu metering.
 */
export const VoiceWaveform = memo(function VoiceWaveform({
  phase,
  subscribeTelemetry,
  getTelemetry,
}: VoiceWaveformProps) {
  const [meteringAvailable, setMeteringAvailable] = useState<boolean | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Khởi tạo mảng 25 Animated.Value duy nhất một lần, ổn định suốt vòng đời component
  const barAnimsRef = useRef<Animated.Value[] | null>(null);
  if (!barAnimsRef.current) {
    barAnimsRef.current = Array.from(
      { length: WAVEFORM_BAR_COUNT },
      () => new Animated.Value(MIN_SCALE_Y),
    );
  }
  const barAnims = barAnimsRef.current;

  // Nội suy opacity theo mức scaleY (tạo 1 lần, chạy trên native driver)
  const barMeta = useMemo(
    () =>
      barAnims.map((anim, idx) => ({
        key: idx,
        anim,
        color: barColorForIndex(idx, WAVEFORM_BAR_COUNT),
        opacity: anim.interpolate({
          inputRange: [MIN_SCALE_Y, 0.24, 1],
          outputRange: [0.32, 0.84, 1],
          extrapolate: 'clamp',
        }),
      })),
    [barAnims],
  );

  const historyRef = useRef<number[]>(createWaveformHistory(WAVEFORM_BAR_COUNT));
  const smoothedRef = useRef(0);
  const lastSessionIdRef = useRef(getTelemetry().sessionId);
  const lastMeteringAvailRef = useRef<boolean | null>(null);
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const reduceMotionRef = useRef(false);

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
    const resetBarsImmediate = () => {
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
      smoothedRef.current = 0;
      historyRef.current = createWaveformHistory(WAVEFORM_BAR_COUNT);
      for (let i = 0; i < barAnims.length; i++) {
        barAnims[i].setValue(MIN_SCALE_Y);
      }
    };

    const updateMeteringAvailIfChanged = (next: boolean | null) => {
      if (lastMeteringAvailRef.current !== next) {
        lastMeteringAvailRef.current = next;
        setMeteringAvailable(next);
      }
    };

    if (phase !== 'recording') {
      resetBarsImmediate();
      updateMeteringAvailIfChanged(null);
      return;
    }

    // Reset lịch sử sạch khi bắt đầu phiên ghi âm mới
    const initial = getTelemetry();
    lastSessionIdRef.current = initial.sessionId;
    resetBarsImmediate();
    updateMeteringAvailIfChanged(initial.meteringAvailable);

    const unsubscribe = subscribeTelemetry((sample) => {
      if (sample.sessionId !== lastSessionIdRef.current) {
        lastSessionIdRef.current = sample.sessionId;
        resetBarsImmediate();
      }

      updateMeteringAvailIfChanged(sample.meteringAvailable);

      if (sample.meteringAvailable === false) {
        resetBarsImmediate();
        return;
      }

      const normalized = normalizeMeteringDb(sample.meteringDb);
      if (normalized === null) {
        // Không có mẫu metering hợp lệ -> không bịa số ngẫu nhiên
        return;
      }

      const smoothed = smoothMeteringLevel(smoothedRef.current, normalized);
      smoothedRef.current = smoothed;
      const nextHistory = pushWaveformSample(
        historyRef.current,
        smoothed,
        WAVEFORM_BAR_COUNT,
      );
      historyRef.current = nextHistory;

      const barLevels = computeSymmetricWaveformBars(nextHistory, WAVEFORM_BAR_COUNT);

      // Dừng animation cũ trước khi chạy batch mới để tránh chồng/tích lũy animation
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;

      if (reduceMotionRef.current) {
        for (let i = 0; i < barAnims.length; i++) {
          const targetScale = MIN_SCALE_Y + barLevels[i] * (1 - MIN_SCALE_Y);
          barAnims[i].setValue(targetScale);
        }
        return;
      }

      const anim = Animated.parallel(
        barAnims.map((val, i) => {
          const targetScale = MIN_SCALE_Y + barLevels[i] * (1 - MIN_SCALE_Y);
          return Animated.timing(val, {
            toValue: targetScale,
            duration: INTERPOLATION_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
            isInteraction: false,
          });
        }),
        { stopTogether: false },
      );
      activeAnimRef.current = anim;
      anim.start(({ finished }) => {
        if (finished && activeAnimRef.current === anim) {
          activeAnimRef.current = null;
        }
      });
    });

    return () => {
      unsubscribe();
      resetBarsImmediate();
    };
  }, [phase, subscribeTelemetry, getTelemetry, barAnims]);

  const showMeteringUnavailableNotice =
    phase === 'recording' && meteringAvailable === false;

  return (
    <View style={styles.container} pointerEvents="none">
      <View style={styles.barsRow}>
        {barMeta.map((bar) => (
          <Animated.View
            key={bar.key}
            style={[
              styles.bar,
              {
                backgroundColor: bar.color,
                opacity: bar.opacity,
                transform: [{ scaleY: bar.anim }],
              },
            ]}
          />
        ))}
      </View>

      {showMeteringUnavailableNotice ? (
        <Text
          style={styles.fallbackNotice}
          maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
        >
          Đang thu âm bằng micro thiết bị
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MAX_BAR_HEIGHT + 10,
    gap: 6,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: MAX_BAR_HEIGHT,
    gap: 3.5,
  },
  bar: {
    width: 3.5,
    height: MAX_BAR_HEIGHT,
    borderRadius: RADII.pill,
  },
  fallbackNotice: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
});

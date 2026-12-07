import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BORDER_WIDTH,
  COLORS,
  RADII,
  SHADOWS,
  SPACE,
  TOUCH_TARGET,
} from '../theme/tokens';
import { FONT_SCALE_CAPS } from '../theme/typography';
import { AppIcon } from './illustrations';
import { VoiceHoldButton } from './VoiceHoldButton';

interface CaptureBarProps {
  loading: boolean;
  /** true khi phiên ghi âm / xử lý giọng nói đang mở -> chặn khởi tạo recorder thứ 2 */
  voiceActive?: boolean;
  /** Tăng số này để mở thẳng chế độ nhập chữ (giữ nguyên draft) từ VoiceRecordingSheet */
  openTextSignal?: number;
  focusSignal?: number;
  onSubmitText: (text: string) => Promise<boolean>;
  onStartVoice: () => void;
  onOpenCamera: () => void;
}

/**
 * Thanh nhập liệu đa phương thức chuẩn V2 neo ngay trên Bottom Navigation (Quyết định D03):
 * - Giữ nguyên vỏ pill Forest Green đã nghiệm thu ở Phase 3:
 *   [Mic | Ghi bữa ăn — Nói hoặc nhập món ăn...] [Camera 44×44] [Keyboard 44×44]
 * - Chạm vùng Mic / Ghi bữa ăn -> mở VoiceRecordingSheet (1 bộ điều khiển ghi âm duy nhất tại HomeScreen).
 * - Chế độ nhập chữ: bảo toàn draft khi đóng, mở Camera, chuyển sang giọng nói hoặc gửi lỗi;
 *   chỉ xóa draft khi gửi trả về thành công (`true`). Không cộng lặp padding bàn phím.
 */
export function CaptureBar({
  loading,
  voiceActive = false,
  openTextSignal = 0,
  focusSignal = 0,
  onSubmitText,
  onStartVoice,
  onOpenCamera,
}: CaptureBarProps) {
  const [text, setText] = useState('');
  const [isTextMode, setIsTextMode] = useState(false);

  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const lastOpenTextSignalRef = useRef(openTextSignal);

  const trimmedText = text.trim();
  const hasText = trimmedText.length > 0;
  const isLocked = loading || voiceActive;
  const requestFocusRef = useRef(false);
  const seenFocusSignal = useRef(0);
  useEffect(() => {
    if (focusSignal === seenFocusSignal.current) return;
    seenFocusSignal.current = focusSignal;
    if (focusSignal > 0 && !isLocked) {
      requestFocusRef.current = true;
      setIsTextMode(true);
      inputRef.current?.focus();
    }
  }, [focusSignal, isLocked]);

  const canSendText = hasText && !isLocked;

  // Khi người dùng bấm "Hoặc nhập bằng văn bản" trong VoiceRecordingSheet -> mở ô gõ giữ nguyên draft
  useEffect(() => {
    if (openTextSignal !== lastOpenTextSignalRef.current && !isLocked) {
      lastOpenTextSignalRef.current = openTextSignal;
      requestFocusRef.current = true;
      setIsTextMode(true);
    }
  }, [openTextSignal, isLocked]);

  useEffect(() => {
    if (isLocked) requestFocusRef.current = false;
    if (!isTextMode || !requestFocusRef.current) return;
    const timer = setTimeout(() => {
      requestFocusRef.current = false;
      inputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isTextMode, isLocked]);

  const handleOpenTextMode = () => {
    if (isLocked) return;
    requestFocusRef.current = true;
    setIsTextMode(true);
  };

  const handleCloseTextMode = () => {
    Keyboard.dismiss();
    // Bảo toàn draft trong state `text` để không mất nội dung khi người dùng quay lại
    setIsTextMode(false);
  };

  const handleStartVoicePress = () => {
    if (isLocked) return;
    Keyboard.dismiss();
    setIsTextMode(false);
    onStartVoice();
  };

  const handleOpenCameraPress = () => {
    if (isLocked) return;
    Keyboard.dismiss();
    onOpenCamera();
  };

  const handleSend = async () => {
    if (!trimmedText || isLocked) return;
    Keyboard.dismiss();
    const ok = await onSubmitText(trimmedText);
    if (ok) {
      setText('');
      setIsTextMode(false);
    }
  };

  const pillSubtitle = voiceActive
    ? 'Đang ghi bữa ăn...'
    : loading
      ? 'Đang phân tích bữa ăn...'
      : hasText
        ? `Nháp: ${trimmedText}`
        : 'Nói hoặc nhập món ăn...';

  return (
    <View style={styles.container}>
      {isTextMode && !voiceActive ? (
        <View style={styles.textComposer}>
          <Pressable
            style={({ pressed }) => [
              styles.textIconBtn,
              pressed && styles.textIconBtnPressed,
            ]}
            onPress={handleCloseTextMode}
            accessibilityRole="button"
            accessibilityLabel="Thu gọn ô nhập chữ, giữ lại bản nháp"
          >
            <AppIcon name="close" size={18} color={COLORS.inkSecondary} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.textIconBtn,
              pressed && !isLocked && styles.textIconBtnPressed,
              isLocked && styles.btnDisabled,
            ]}
            disabled={isLocked}
            onPress={handleOpenCameraPress}
            accessibilityRole="button"
            accessibilityLabel="Chụp nhãn dinh dưỡng hoặc hóa đơn"
          >
            <AppIcon name="camera" size={20} color={COLORS.inkSecondary} />
          </Pressable>

          <TextInput
            ref={inputRef}
            style={styles.input}
            placeholder="Hôm nay bạn ăn gì?"
            placeholderTextColor={COLORS.inkSubtle}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={400}
            editable={!isLocked}
            returnKeyType="send"
            blurOnSubmit
            onSubmitEditing={() => void handleSend()}
            maxFontSizeMultiplier={FONT_SCALE_CAPS.body}
          />

          {hasText ? (
            <Pressable
              style={({ pressed }) => [
                styles.sendCircle,
                !canSendText && styles.sendCircleDisabled,
                pressed && canSendText && styles.sendCirclePressed,
              ]}
              disabled={!canSendText}
              onPress={() => void handleSend()}
              accessibilityRole="button"
              accessibilityLabel="Gửi phân tích bữa ăn"
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.inkOnForest} />
              ) : (
                <Text style={styles.sendArrow} allowFontScaling={false}>
                  ↑
                </Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={({ pressed }) => [
                styles.backToVoiceBtn,
                pressed && !isLocked && styles.textIconBtnPressed,
                isLocked && styles.btnDisabled,
              ]}
              disabled={isLocked}
              onPress={handleStartVoicePress}
              accessibilityRole="button"
              accessibilityLabel="Chuyển sang ghi âm bằng giọng nói"
            >
              <AppIcon name="mic" size={20} color={COLORS.forest} />
            </Pressable>
          )}
        </View>
      ) : (
        <View
          style={[
            styles.pill,
            isLocked && styles.pillLoading,
          ]}
        >
          <VoiceHoldButton
            variant="pill"
            disabled={isLocked}
            onPress={handleStartVoicePress}
            accessibilityLabel="Ghi bữa ăn bằng giọng nói"
            style={styles.voiceIdleSlot}
          >
            <View style={styles.idleTriggerRow}>
              <View style={styles.micBadge}>
                {loading ? (
                  <ActivityIndicator size="small" color={COLORS.inkOnForest} />
                ) : (
                  <AppIcon name="mic" size={20} color={COLORS.inkOnForest} />
                )}
              </View>

              <View style={styles.idleCopyCol}>
                <Text
                  style={styles.idleTitle}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.control}
                >
                  Ghi bữa ăn
                </Text>
                <Text
                  style={styles.idleSubtitle}
                  numberOfLines={1}
                  maxFontSizeMultiplier={FONT_SCALE_CAPS.tight}
                >
                  {pillSubtitle}
                </Text>
              </View>
            </View>
          </VoiceHoldButton>

          <View style={styles.pillRightActions}>
            <Pressable
              style={({ pressed }) => [
                styles.pillActionBtn,
                pressed && !isLocked && styles.pillActionBtnPressed,
                isLocked && styles.btnDisabled,
              ]}
              disabled={isLocked}
              onPress={handleOpenCameraPress}
              accessibilityRole="button"
              accessibilityLabel="Chụp nhãn dinh dưỡng hoặc hóa đơn"
            >
              <AppIcon name="camera" size={20} color={COLORS.inkOnForest} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.pillActionBtn,
                pressed && !isLocked && styles.pillActionBtnPressed,
                isLocked && styles.btnDisabled,
              ]}
              disabled={isLocked}
              onPress={handleOpenTextMode}
              accessibilityRole="button"
              accessibilityLabel={
                hasText
                  ? 'Tiếp tục nhập văn bản đang soạn'
                  : 'Nhập món ăn bằng văn bản'
              }
            >
              <AppIcon name="keyboard" size={20} color={COLORS.inkOnForest} />
              {hasText ? <View style={styles.draftDot} pointerEvents="none" /> : null}
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.sm + 2,
    backgroundColor: COLORS.canvas,
  },
  // Forest Green Pill (Default — Phase 3 approved)
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH_TARGET.captureBar,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.forest,
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 4,
    ...SHADOWS.cta,
  },
  pillLoading: {
    backgroundColor: COLORS.forestMid,
  },
  voiceIdleSlot: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  idleTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 4,
  },
  micBadge: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  idleCopyCol: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  idleTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19,
    color: COLORS.inkOnForest,
  },
  idleSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 15,
    color: COLORS.inkOnForestMuted,
  },
  pillRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  pillActionBtn: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pillActionBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  draftDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.lime,
  },
  // Text Input Composer Mode
  textComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 26,
    borderWidth: BORDER_WIDTH.focused,
    borderColor: COLORS.forest,
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 4,
    ...SHADOWS.elevated,
  },
  textIconBtn: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textIconBtnPressed: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.ink,
    minHeight: TOUCH_TARGET.min,
    maxHeight: 96,
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: 4,
  },
  sendCircle: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: {
    backgroundColor: COLORS.disabledBg,
  },
  sendCirclePressed: {
    backgroundColor: COLORS.forestPressed,
    transform: [{ scale: 0.96 }],
  },
  sendArrow: {
    color: COLORS.inkOnForest,
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 22,
  },
  backToVoiceBtn: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.sageSoft,
    borderWidth: BORDER_WIDTH.hairline,
    borderColor: COLORS.sageBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.48,
  },
});

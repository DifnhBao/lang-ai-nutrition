import React from 'react';
import {
  ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useKeyboardHeight } from '../lib/useKeyboardHeight';
import { COLORS, RADII, SHADOWS, SPACE, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { AppIcon } from './illustrations';

interface PhotoReviewModalProps {
  title: string;
  description?: React.ReactNode;
  imageUri?: string | null;
  loadingLabel?: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function PhotoReviewModal({
  title, description, imageUri, loadingLabel, busy, onClose, children,
}: PhotoReviewModalProps) {
  const keyboardHeight = useKeyboardHeight();
  const requestClose = () => {
    // Android có thể chuyển Back từ cửa sổ Modal trước khi JS nhận sự kiện IME.
    if (Platform.OS === 'android' && (Keyboard.isVisible() || TextInput.State.currentlyFocusedInput())) {
      Keyboard.dismiss();
      return;
    }
    if (!busy) onClose();
  };

  return (
    <Modal transparent statusBarTranslucent animationType="none" onRequestClose={requestClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, Platform.OS === 'android' && keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}
      >
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.thumbnail}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={styles.photo} resizeMode="cover" fadeDuration={0} />
              ) : <AppIcon name="camera" size={22} color={COLORS.forest} />}
            </View>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={TYPOGRAPHY.sheetTitle}>{title}</Text>
              {description}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng thẻ xác nhận ảnh"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed, busy && styles.disabled]}
            >
              <AppIcon name="close" size={18} />
            </Pressable>
          </View>

          {loadingLabel ? (
            <View style={styles.loading} accessibilityLiveRegion="polite">
              <ActivityIndicator color={COLORS.forest} />
              <Text style={TYPOGRAPHY.body}>{loadingLabel}</Text>
            </View>
          ) : children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.backdrop },
  sheet: {
    ...SHADOWS.sheet,
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    maxHeight: '95%',
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    paddingBottom: Platform.OS === 'android' ? SPACE.xl : SPACE.xxxl,
    gap: SPACE.sm,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md, paddingBottom: SPACE.xs },
  heading: { flex: 1, gap: SPACE.xs },
  thumbnail: { width: 44, height: 44, borderRadius: RADII.control, backgroundColor: COLORS.sandSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  close: { width: TOUCH_TARGET.min, height: TOUCH_TARGET.min, borderRadius: RADII.pill, backgroundColor: COLORS.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  loading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', padding: SPACE.lg, gap: SPACE.md },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
});

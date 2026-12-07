import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  captureAndCompressFromCamera,
  deleteTempImageFile,
  type PreparedImagePayload,
} from '../lib/media';
import { COLORS, RADII, TABULAR_NUMS } from '../theme/tokens';

export type CameraCaptureMode = 'label' | 'receipt';

export interface CameraCaptureResult extends PreparedImagePayload {
  hint: CameraCaptureMode;
}

interface CameraCaptureModalProps {
  visible: boolean;
  initialMode?: CameraCaptureMode;
  onClose: () => void;
  onCaptured: (result: CameraCaptureResult) => void;
}

/**
 * Modal chụp ảnh nhãn dinh dưỡng & tem cân / hóa đơn theo chuẩn Warm Clean Organic:
 * - Xin quyền camera thân thiện (không dùng thư viện native ngoài expo-camera)
 * - Khung căn tự điều chỉnh theo chế độ (Nhãn dinh dưỡng / Tem & Hóa đơn dài)
 * - Thanh chọn mượt 2 chế độ: Nhãn dinh dưỡng & Tem / Hóa đơn
 * - Bước xem lại ảnh sau khi chụp (Chụp lại / Đọc nhãn hoặc Đọc hóa đơn) để tránh gửi ảnh mờ
 */
export function CameraCaptureModal({
  visible,
  initialMode = 'label',
  onClose,
  onCaptured,
}: CameraCaptureModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [mode, setMode] = useState<CameraCaptureMode>(initialMode);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [preview, setPreview] = useState<PreparedImagePayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewRef = useRef<PreparedImagePayload | null>(null);
  previewRef.current = preview;

  // Khi mở modal, đặt đúng chế độ mặc định và xin quyền nhẹ nếu chưa từng hỏi
  useEffect(() => {
    if (!visible) {
      setCameraReady(false);
      setTorchOn(false);
      setCapturing(false);
      setErrorMsg(null);
      if (previewRef.current) {
        deleteTempImageFile(previewRef.current.uri);
        setPreview(null);
      }
      return;
    }

    setMode(initialMode);
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [visible, initialMode, permission, requestPermission]);

  // Dọn file tạm nếu modal unmount bất ngờ
  useEffect(() => {
    return () => {
      if (previewRef.current) {
        deleteTempImageFile(previewRef.current.uri);
      }
    };
  }, []);

  const handleClose = () => {
    if (capturing) return;
    if (preview) {
      deleteTempImageFile(preview.uri);
      setPreview(null);
    }
    setTorchOn(false);
    onClose();
  };

  const handleTakePicture = async () => {
    if (capturing || !cameraReady || !cameraRef.current) return;
    setCapturing(true);
    setErrorMsg(null);
    try {
      const prepared = await captureAndCompressFromCamera(cameraRef.current);
      setTorchOn(false);
      setPreview(prepared);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không chụp được ảnh. Vui lòng thử lại.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleRetake = () => {
    if (preview) {
      deleteTempImageFile(preview.uri);
      setPreview(null);
    }
    setErrorMsg(null);
  };

  const handleConfirmPhoto = () => {
    if (!preview) return;
    const payload: CameraCaptureResult = {
      ...preview,
      hint: mode,
    };
    // Chuyển quyền quản lý vòng đời file tạm sang màn hình gọi (không xóa ở đây)
    previewRef.current = null;
    setPreview(null);
    setTorchOn(false);
    onCaptured(payload);
  };

  const handleRequestPermission = async () => {
    setErrorMsg(null);
    const res = await requestPermission();
    if (!res.granted && !res.canAskAgain) {
      setErrorMsg('Hãy mở Cài đặt máy để bật quyền Camera cho LẠNG.');
    }
  };

  if (!visible) return null;

  const isGranted = Boolean(permission?.granted);
  const isReceiptMode = mode === 'receipt';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent={false}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.root}>
        {/* Thanh trên cùng: Đóng + Đèn pin */}
        <View style={styles.topBar}>
          <Pressable
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            onPress={handleClose}
            accessibilityLabel="Đóng máy ảnh"
          >
            <Text style={styles.closeText}>✕</Text>
          </Pressable>

          <Text style={styles.topTitle}>
            {preview
              ? 'Xem lại ảnh'
              : isReceiptMode
                ? 'Chụp hóa đơn'
                : 'Chụp nhãn'}
          </Text>

          {isGranted && !preview ? (
            <Pressable
              style={({ pressed }) => [
                styles.torchBtn,
                torchOn && styles.torchBtnActive,
                pressed && styles.pressed,
              ]}
              onPress={() => setTorchOn((v) => !v)}
              accessibilityLabel={torchOn ? 'Tắt đèn' : 'Bật đèn'}
            >
              <Text style={[styles.torchText, torchOn && styles.torchTextActive]}>
                {torchOn ? 'Đèn bật' : 'Đèn tắt'}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.topSpacer} />
          )}
        </View>

        {/* Thanh chọn mượt 2 chế độ: Nhãn dinh dưỡng | Tem / Hóa đơn */}
        {!preview ? (
          <View style={styles.modeBarWrap}>
            <View style={styles.modeBar}>
              <Pressable
                style={[styles.modePill, !isReceiptMode && styles.modePillActive]}
                onPress={() => {
                  setMode('label');
                  setErrorMsg(null);
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    !isReceiptMode && styles.modeTextActive,
                  ]}
                >
                  Nhãn dinh dưỡng
                </Text>
              </Pressable>

              <Pressable
                style={[styles.modePill, isReceiptMode && styles.modePillActive]}
                onPress={() => {
                  setMode('receipt');
                  setErrorMsg(null);
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    isReceiptMode && styles.modeTextActive,
                  ]}
                >
                  Tem / Hóa đơn
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Khu vực nội dung chính */}
        {!permission ? (
          <View style={styles.centerCardWrap}>
            <ActivityIndicator size="large" color={COLORS.brand} />
          </View>
        ) : !isGranted ? (
          <View style={styles.centerCardWrap}>
            <View style={styles.permissionCard}>
              <View style={styles.camBadge}>
                <View style={styles.camGlyphBody}>
                  <View style={styles.camGlyphLens} />
                </View>
              </View>
              <Text style={styles.permTitle}>Cho phép dùng máy ảnh</Text>
              <Text style={styles.permSub}>
                Chụp bảng dinh dưỡng hoặc tem cân, hóa đơn đi chợ để lưu nhanh vào LẠNG.
              </Text>

              {errorMsg ? (
                <Text style={styles.permError}>{errorMsg}</Text>
              ) : null}

              {permission.canAskAgain ? (
                <Pressable
                  style={({ pressed }) => [styles.permBtn, pressed && styles.pressed]}
                  onPress={() => void handleRequestPermission()}
                >
                  <Text style={styles.permBtnText}>Cho phép Camera</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.permBtn, pressed && styles.pressed]}
                  onPress={() => void Linking.openSettings()}
                >
                  <Text style={styles.permBtnText}>Mở Cài đặt máy</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : preview ? (
          /* Bước xem lại ảnh đã nén trước khi gửi AI */
          <View style={styles.stage}>
            <View style={styles.previewFrame}>
              <Image
                source={{ uri: preview.uri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.reviewFooter}>
              <Text style={[styles.reviewHint, TABULAR_NUMS]}>
                {isReceiptMode
                  ? 'Tên món và khối lượng trên hóa đơn đã rõ nét chưa?'
                  : 'Chữ số trên bảng dinh dưỡng đã rõ nét chưa?'}
              </Text>
              {__DEV__ ? (
                <Text style={[styles.devMetaText, TABULAR_NUMS]}>
                  {preview.width}×{preview.height}px · {preview.sizeKb} KB
                </Text>
              ) : null}

              <View style={styles.reviewActions}>
                <Pressable
                  style={({ pressed }) => [
                    styles.retakeBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={handleRetake}
                >
                  <Text style={styles.retakeBtnText}>Chụp lại</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.confirmBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={handleConfirmPhoto}
                >
                  <Text style={styles.confirmBtnText}>
                    {isReceiptMode ? 'Đọc hóa đơn' : 'Đọc nhãn'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          /* Camera live + khung căn tự co giãn + nút chụp lớn ở vùng ngón cái */
          <View style={styles.stage}>
            <View style={styles.cameraContainer}>
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing="back"
                mode="picture"
                enableTorch={torchOn}
                onCameraReady={() => setCameraReady(true)}
                onMountError={(e) =>
                  setErrorMsg(e.message || 'Không khởi động được máy ảnh.')
                }
              />

              {/* Khung căn gọn (4 góc bằng View thuần RN; rộng & dài hơn cho hóa đơn) */}
              <View
                style={[
                  styles.overlayWrap,
                  isReceiptMode && styles.overlayWrapReceipt,
                ]}
                pointerEvents="none"
              >
                <View
                  style={[
                    styles.guideBox,
                    isReceiptMode && styles.guideBoxReceipt,
                  ]}
                >
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>
                <View style={styles.guidePill}>
                  <Text style={styles.guideText}>
                    {isReceiptMode
                      ? 'Căn rõ tên món và khối lượng'
                      : 'Căn bảng dinh dưỡng vào khung'}
                  </Text>
                </View>
              </View>
            </View>

            {errorMsg ? (
              <View style={styles.cameraErrorBar}>
                <Text style={styles.cameraErrorText}>{errorMsg}</Text>
              </View>
            ) : null}

            <View style={styles.shutterZone}>
              <Pressable
                style={({ pressed }) => [
                  styles.shutterOuter,
                  (!cameraReady || capturing) && styles.shutterDisabled,
                  pressed && cameraReady && !capturing && styles.shutterPressed,
                ]}
                disabled={!cameraReady || capturing}
                onPress={() => void handleTakePicture()}
                accessibilityLabel={
                  isReceiptMode
                    ? 'Chụp ảnh tem cân hoặc hóa đơn'
                    : 'Chụp ảnh nhãn dinh dưỡng'
                }
              >
                <View style={styles.shutterInner}>
                  {capturing ? (
                    <ActivityIndicator size="small" color={COLORS.brandDark} />
                  ) : null}
                </View>
              </Pressable>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const CORNER_SIZE = 26;
const CORNER_THICKNESS = 3.5;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#111613',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  topSpacer: {
    width: 72,
  },
  torchBtn: {
    minWidth: 72,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchBtnActive: {
    backgroundColor: COLORS.amberSoft,
  },
  torchText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  torchTextActive: {
    color: COLORS.amberDark,
  },
  modeBarWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 6,
  },
  modeBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  modePill: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  modePillActive: {
    backgroundColor: COLORS.brand,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.75)',
  },
  modeTextActive: {
    color: '#FFFFFF',
  },
  stage: {
    flex: 1,
  },
  cameraContainer: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: RADII.hero,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  overlayWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 28,
  },
  overlayWrapReceipt: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  guideBox: {
    width: '100%',
    maxWidth: 310,
    aspectRatio: 0.78,
    position: 'relative',
  },
  guideBoxReceipt: {
    maxWidth: 348,
    aspectRatio: 0.62,
    flexShrink: 1,
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: '#FFFFFF',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderTopLeftRadius: 12,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderTopRightRadius: 12,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderLeftWidth: CORNER_THICKNESS,
    borderBottomLeftRadius: 12,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_THICKNESS,
    borderRightWidth: CORNER_THICKNESS,
    borderBottomRightRadius: 12,
  },
  guidePill: {
    backgroundColor: 'rgba(17,24,39,0.72)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  guideText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cameraErrorBar: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cameraErrorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  shutterZone: {
    paddingTop: 18,
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisabled: {
    opacity: 0.45,
  },
  shutterPressed: {
    transform: [{ scale: 0.94 }],
  },
  previewFrame: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: RADII.hero,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  reviewFooter: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    gap: 12,
  },
  reviewHint: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.82)',
    fontSize: 13,
    fontWeight: '600',
  },
  devMetaText: {
    textAlign: 'center',
    color: COLORS.brandBorder,
    fontSize: 12,
    fontWeight: '700',
    marginTop: -6,
  },
  reviewActions: {
    flexDirection: 'row',
    gap: 10,
  },
  retakeBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: RADII.control,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retakeBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  confirmBtn: {
    flex: 1.4,
    minHeight: 50,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  centerCardWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  permissionCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.hero,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  camBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camGlyphBody: {
    width: 26,
    height: 20,
    borderRadius: 5,
    borderWidth: 2.2,
    borderColor: COLORS.brandDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camGlyphLens: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.brandDark,
  },
  permTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
    textAlign: 'center',
  },
  permSub: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  permError: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
    textAlign: 'center',
  },
  permBtn: {
    marginTop: 4,
    width: '100%',
    minHeight: 48,
    borderRadius: RADII.control,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.8,
  },
});

import { Camera, type CameraCapturedPicture, type CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_IMAGE_LONG_EDGE_PX = 1024;
export const IMAGE_JPEG_QUALITY = 0.7;
export const MAX_RECOMMENDED_IMAGE_KB = 400;

export interface CameraPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  message?: string;
}

export interface PreparedImagePayload {
  uri: string;
  base64: string;
  mime: 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
  sizeKb: number;
}

/**
 * Kiểm tra và xin quyền Camera thân thiện.
 */
export async function ensureCameraPermission(): Promise<CameraPermissionResult> {
  const existing = await Camera.getCameraPermissionsAsync();
  if (existing.granted) {
    return { granted: true, canAskAgain: existing.canAskAgain };
  }

  const requested = await Camera.requestCameraPermissionsAsync();
  if (requested.granted) {
    return { granted: true, canAskAgain: requested.canAskAgain };
  }

  return {
    granted: false,
    canAskAgain: requested.canAskAgain,
    message:
      'LẠNG cần quyền camera để chụp nhãn dinh dưỡng. Hãy bật quyền Camera trong Cài đặt máy.',
  };
}

/**
 * Xóa sạch tệp ảnh tạm trên máy (tuyệt đối không tải lên Storage).
 */
export function deleteTempImageFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Bỏ qua nếu hệ điều hành đã tự dọn cache
  }
}

/**
 * Xóa nhiều tệp ảnh tạm cùng lúc (an toàn với null/undefined/trùng lặp).
 */
export function deleteTempImageFiles(uris: ReadonlyArray<string | null | undefined>): void {
  const seen = new Set<string>();
  for (const uri of uris) {
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    deleteTempImageFile(uri);
  }
}

/**
 * Resize ảnh về cạnh dài tối đa 1024px, nén JPEG chất lượng 0.7 và đọc base64
 * bằng API mới của expo-image-manipulator & expo-file-system (Expo SDK 58).
 * Tự động xóa ảnh gốc full-res sau khi nén xong để tiết kiệm bộ nhớ cache.
 */
export async function compressImageForParse(rawUri: string): Promise<PreparedImagePayload> {
  if (!rawUri) {
    throw new Error('Không tìm thấy tệp ảnh vừa chụp.');
  }

  // Nạp ảnh với giới hạn decode để tránh tốn RAM trên ảnh camera độ phân giải cao
  const initialCtx = ImageManipulator.manipulate(rawUri, {
    maxWidth: MAX_IMAGE_LONG_EDGE_PX,
    maxHeight: MAX_IMAGE_LONG_EDGE_PX,
  });
  let imageRef = await initialCtx.renderAsync();

  // Đảm bảo cạnh dài chắc chắn <= 1024px (phòng trường hợp decoder chỉ downsample theo bội số 2)
  if (
    imageRef.width > MAX_IMAGE_LONG_EDGE_PX ||
    imageRef.height > MAX_IMAGE_LONG_EDGE_PX
  ) {
    const resizeTarget =
      imageRef.width >= imageRef.height
        ? { width: MAX_IMAGE_LONG_EDGE_PX }
        : { height: MAX_IMAGE_LONG_EDGE_PX };
    const resizeCtx = ImageManipulator.manipulate(imageRef);
    resizeCtx.resize(resizeTarget);
    imageRef = await resizeCtx.renderAsync();
  }

  const saved = await imageRef.saveAsync({
    format: SaveFormat.JPEG,
    compress: IMAGE_JPEG_QUALITY,
    base64: true,
  });

  // Dọn ngay tệp ảnh gốc độ phân giải cao nếu khác tệp đã nén
  if (saved.uri !== rawUri) {
    deleteTempImageFile(rawUri);
  }

  const savedFile = new File(saved.uri);
  const base64 = saved.base64 ?? (await savedFile.base64());
  if (!base64) {
    deleteTempImageFile(saved.uri);
    throw new Error('Không đọc được dữ liệu ảnh sau khi nén.');
  }

  const sizeBytes =
    savedFile.exists && savedFile.size > 0
      ? savedFile.size
      : Math.round((base64.length * 3) / 4);
  const sizeKb = Math.round((sizeBytes / 1024) * 10) / 10;

  if (__DEV__) {
    const longEdge = Math.max(saved.width, saved.height);
    console.log(
      `[LẠNG media] Đã nén ảnh nhãn: ${saved.width}x${saved.height}px (${sizeKb} KB) | ` +
        `longEdge<=1024: ${longEdge <= MAX_IMAGE_LONG_EDGE_PX}, <400KB: ${sizeKb < MAX_RECOMMENDED_IMAGE_KB}`,
    );
  }

  return {
    uri: saved.uri,
    base64,
    mime: 'image/jpeg',
    width: saved.width,
    height: saved.height,
    sizeBytes,
    sizeKb,
  };
}

/**
 * Chụp ảnh từ CameraView và đi thẳng qua đường ống nén ≤ 1024px JPEG 0.7.
 */
export async function captureAndCompressFromCamera(
  camera: CameraView,
): Promise<PreparedImagePayload> {
  const photo: CameraCapturedPicture = await camera.takePictureAsync({
    quality: 0.85,
    base64: false,
    exif: false,
    skipProcessing: false,
  });

  if (!photo?.uri) {
    throw new Error('Không chụp được ảnh. Vui lòng thử lại.');
  }

  try {
    return await compressImageForParse(photo.uri);
  } catch (err) {
    deleteTempImageFile(photo.uri);
    throw err;
  }
}

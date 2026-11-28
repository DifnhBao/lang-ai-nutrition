import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Theo dõi chiều cao bàn phím theo thời gian thực (hoạt động ổn định trên Android edge-to-edge
 * như Samsung S23 FE mà không cần đổi softwareKeyboardLayoutMode hay build lại APK).
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates?.height ?? 0;
      setHeight(h > 0 ? h : 0);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}

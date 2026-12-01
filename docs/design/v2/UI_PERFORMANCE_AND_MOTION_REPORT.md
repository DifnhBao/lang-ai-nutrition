# LẠNG UI/UX Redesign V2 — UI Performance & Motion Report

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (chưa merge `main`, chưa push remote)  
> **Trạng thái checkpoint:** **CLOSED — Owner Accepted** (Chủ dự án đã kiểm chứng trực tiếp trên Samsung Galaxy S23 FE, xác nhận trải nghiệm mượt mà hơn và đạt mức mong muốn ở giai đoạn hiện tại; không tiếp tục tối ưu hiệu năng khi chưa phát sinh nhu cầu thực tế).  
> **Thiết bị mục tiêu:** Samsung Galaxy S23 FE (Android edge-to-edge)  
> **Phạm vi:** **UI Scope Lock** — Chỉ tối ưu trực tiếp cho độ mượt giao diện, khả năng phản hồi và chất lượng chuyển động; **không** redesign giao diện đã nghiệm thu ở Phase 3 & Phase 4, **không** sửa nghiệp vụ/AI/DB/API, **không** thêm native dependency (không yêu cầu build lại APK).  
> **Tài liệu liên quan:** [VISUAL_SPEC.md](VISUAL_SPEC.md) · [PHASE_3_WALKTHROUGH.md](PHASE_3_WALKTHROUGH.md) · [PHASE_4_WALKTHROUGH.md](PHASE_4_WALKTHROUGH.md) · [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md)

---

## 1. Bối Cảnh & Triệu Chứng Lag Ghi Nhận

Sau khi chủ dự án kiểm chứng trực tiếp bản Phase 4 Final Visual Refinement trên Samsung Galaxy S23 FE:
- Định hướng thẩm mỹ và cả 2 tinh chỉnh thị giác của `VoiceRecordingSheet` (phong cảnh đáy `voice-village-footer.png` và nhãn `"Hủy"` / `"Dừng & gửi"`) đều **đạt**.
- Tuy nhiên, trải nghiệm sử dụng thực tế cho cảm giác **hơi lag, giật cục và chưa đủ mượt** so với chất lượng giao diện mong muốn (được chủ dự án gửi kèm video quay màn hình thực tế làm bằng chứng tham khảo).

Các điểm khựng thị giác dễ thấy trong trải nghiệm:
1. Chuyển động đóng/mở `VoiceRecordingSheet` (và các sheet dùng `BottomSheetModal`) kéo toàn bộ nền tối từ dưới lên thay vì nền tối mờ dần độc lập trong khi thân sheet trượt mượt lên.
2. Các thanh `VoiceWaveform` trong lúc ghi âm nhảy bậc rời rạc theo nhịp polling `90ms` (~11 Hz) thay vì chuyển động mượt mà.
3. Khi mở/thu gọn thẻ nhật ký bữa ăn, đổi trạng thái ghi âm hoặc hiện toast/bàn phím trên `HomeScreen`, các khối tĩnh lớn trên Home vẫn bị re-render theo không cần thiết.
4. Ảnh minh họa tĩnh đóng gói cục bộ (`require()`) trên Android bị áp hiệu ứng `fadeDuration` mặc định `300ms` mỗi khi mount mới (như lúc mở rộng thẻ bữa ăn hoặc mở sheet).

> [!NOTE]
> **Ghi chú trung thực về số liệu:** Không sử dụng FPS của tệp video quay màn hình làm FPS thật của ứng dụng, và **không** tuyên bố con số FPS cụ thể (`60 FPS` / `120 FPS`) hay `%` cải thiện trước khi đo trực tiếp trên Samsung Galaxy S23 FE.

---

## 2. Phạm Vi Rà Soát

Rà soát mã nguồn trực tiếp trên các khu vực UI cốt lõi đã triển khai ở Phase 1–4:
- **Home & Nutrition:** `HomeScreen.tsx`, `DaySummary.tsx`, `CalorieRing.tsx`, `QuickRepeatList.tsx`, `CaptureBar.tsx`.
- **Voice Recording & Modal Motion:** `VoiceRecordingSheet.tsx`, `VoiceWaveform.tsx`, `BottomSheetModal.tsx` (kiểm tra toàn bộ nơi gọi trong `apps/mobile/src/` — chỉ có 2 nơi dùng: `VoiceRecordingSheet.tsx` và màn hình nội bộ `__DEV__` `DesignSystemPreviewScreen.tsx`).
- **Local Image Wrappers:** `FoodIllustration.tsx`, `EditorialIllustration.tsx`, `BrandWordmark.tsx`, `AppIcon.tsx`, `CategoryIllustration.tsx`.

---

## 3. Phân Tách Nguyên Nhân Đã Xác Minh vs. Giả Thuyết Chưa Kiểm Chứng

### 3.1 Nguyên nhân đã xác minh trực tiếp trong mã nguồn
| # | Thành phần | Hiện tượng trong mã nguồn cũ | Tác động UI đã xác minh |
|---|---|---|---|
| **V1** | `VoiceWaveform.tsx` | Gọi `setHistory(...)` (React state) mỗi ~`90ms` để cập nhật `height` (thuộc tính layout) trực tiếp trên 25 `<View>`. | Gây chuyển động nhảy bậc ~11 Hz, tạo chu kỳ React reconciliation + tính lại layout Yoga lặp liên tục trong suốt phiên ghi âm. |
| **V2** | `BottomSheetModal.tsx` | Dùng `<Modal animationType="slide">` gốc trên Android cho toàn container (bao gồm lớp backdrop tối). | Nền tối bị kéo trượt từ cạnh dưới cùng thân sheet tạo cảm giác thô, không tách được đường cong chuyển động của backdrop và sheet, và chưa có cơ chế chờ đóng xong trước khi mở modal kế tiếp. |
| **V3** | `HomeScreen.tsx`, `DaySummary.tsx`, `CalorieRing.tsx`, `QuickRepeatList.tsx`, `VoiceRecordingSheet.tsx` | Thiếu `React.memo`, truyền inline JSX cho `middleSlot` (`QuickRepeatList`) và nhiều inline arrow callbacks; `buildMealCardPresentation` chạy lại cho toàn bộ danh sách bữa ăn mỗi khi chỉ 1 thẻ được mở rộng; `topRightDecoration`/`bottomDecoration` tạo JSX mới khi đổi pha ghi âm. | Khi `keyboardHeight`, `statusToast`, `voiceState`, hoặc trạng thái mở 1 thẻ bữa ăn thay đổi, React phải re-render lại cả các khối không đổi (như `CalorieRing` có nhiều node cung và các thẻ bữa ăn khác). |
| **V4** | 5 wrapper ảnh tĩnh (`FoodIllustration`, `EditorialIllustration`, `BrandWordmark`, `AppIcon`, `CategoryIllustration`) | `<Image source={require(...)} />` không đặt `fadeDuration={0}` và chưa bọc `React.memo`; `FoodIllustration` gọi `resolveFoodIllustration`/`resolvePotIllustration` trên mỗi render. | Trên Android, ảnh cục bộ bị trễ hiệu ứng fade-in `300ms` khi vừa mount (lúc mở sheet hoặc mở rộng chi tiết bữa ăn), tạo cảm giác xuất hiện chậm. |

### 3.2 Giả thuyết chưa kiểm chứng (cần đo trên Samsung Galaxy S23 FE)
| # | Yếu tố | Trạng thái | Ghi chú kiểm chứng |
|---|---|---|---|
| **H1** | Chi phí chạy ở chế độ **`__DEV__` (Expo Dev Client)** so với bản dựng **Preview / Release** | Chưa đo | Bản Dev có thêm kiểm tra React, Hermes dev overhead và cầu nối Metro; cảm giác lag ở Dev thường rõ hơn Release. |
| **H2** | Chi phí **quay màn hình (screen recording)** trên thiết bị trong lúc ghi video | Chưa đo | Bộ mã hóa video màn hình trên điện thoại có thể làm tăng nhẹ tải GPU/compositor. |
| **H3** | **Alpha compositing overdraw** của ảnh PNG trong suốt lớn (`voice-village-footer.png` `357KB`, `hero-rice-terrace.png` `186KB`) | Chưa đo | Chưa thay đổi kích thước hay nén ảnh ở đợt này để giữ nguyên chất lượng mỹ thuật đã duyệt; chỉ xem xét nếu Device QA cho thấy UI FPS vẫn thấp. |
| **H4** | Thời điểm giải phóng **native Android `Dialog`** khi handoff `VoiceRecordingSheet` → `ConfirmationCard` | Chưa đo | Tầng React/JS đã được tuần tự hóa, nhưng thời gian tháo cửa sổ `Dialog` của Android OS vẫn cần kiểm chứng trực tiếp trên S23 FE. |

---

## 4. Bốn Nhóm Tối Ưu Đã Triển Khai

### Nhóm 1 — `VoiceWaveform` chạy trên Native Driver (`transform: [{ scaleY }]`)
- **File:** [VoiceWaveform.tsx](../../../apps/mobile/src/components/VoiceWaveform.tsx)
- **Thay đổi:**
  - Giữ nguyên **25 thanh** và giữ nguyên toàn bộ thuật toán chuẩn hóa/làm mượt trong `voiceMetering.ts`.
  - Chuyển bộ đệm lịch sử mức âm sang `historyRef` (`useRef`); khởi tạo mảng 25 `Animated.Value` **ổn định một lần duy nhất** bằng `useRef` (không tạo lại `Animated.Value` theo từng mẫu telemetry).
  - Cố định chiều cao layout của mỗi thanh (`height: 40`, `width: 3.5`, bo tròn bằng `borderRadius: 1.75` ổn định để tránh biến dạng khó chịu), điều khiển chiều cao thị giác bằng `transform: [{ scaleY }]` và độ đậm bằng `opacity` nội suy từ chính `Animated.Value` đó.
  - Khi nhận mẫu telemetry thực mỗi `90ms`, dừng animation đang chạy (nếu có) để tránh tích lũy/chồng animation, rồi chạy một `Animated.parallel` duy nhất (`duration: 85ms`, `Easing.out(Easing.quad)`, `useNativeDriver: true`, `isInteraction: false`).
  - Tôn trọng `AccessibilityInfo.isReduceMotionEnabled()` (cập nhật giá trị trực tiếp qua `setValue`, bỏ nội suy chuyển động) và dọn dẹp sạch khi rời pha `'recording'` hoặc unmount.
  - Giữ nguyên trạng thái im lặng và fallback trung thực `"Đang thu âm bằng micro thiết bị"` khi thiếu metering (chỉ gọi `setMeteringAvailable` khi giá trị boolean thực sự đổi).
- **Kỳ vọng kỹ thuật trung thực:** Loại bỏ luồng gọi `setState` và thay đổi layout `height` lặp theo từng mẫu metering thường lệ; hiệu quả mượt thực tế sẽ được kiểm chứng trên S23 FE.

### Nhóm 2 — `BottomSheetModal` Motion & Vòng Đời An Toàn
- **Files:** [bottomSheetLifecycle.ts](../../../apps/mobile/src/components/ui/bottomSheetLifecycle.ts) *(mới)* · [BottomSheetModal.tsx](../../../apps/mobile/src/components/ui/BottomSheetModal.tsx) · [VoiceRecordingSheet.tsx](../../../apps/mobile/src/components/VoiceRecordingSheet.tsx) · [HomeScreen.tsx](../../../apps/mobile/src/screens/HomeScreen.tsx)
- **Thay đổi:**
  - Tách pure helper `bottomSheetLifecycle.ts` (không import `react-native`, test trực tiếp với `node --test`) quản lý rõ 4 pha `dismissed | opening | open | closing`, `mounted`, `token` đơn điệu và `dismissedNotifiedForToken`.
  - Chuyển `<Modal visible={lifecycle.mounted} animationType="none" transparent statusBarTranslucent>`:
    - Lớp nền tối (`backdropTint`) fade độc lập: `220ms` mở / `180ms` đóng (`useNativeDriver: true`, `isInteraction: false`).
    - Thân sheet (`sheet`) trượt `translateY`: `240ms` mở / `190ms` đóng (`Easing.out/in(Easing.cubic)`, `useNativeDriver: true`, `isInteraction: false`).
    - Khi bật **Reduce Motion**: chuyển về fade nhanh `90ms` không trượt dài.
  - Chặn chạm trong lúc đang đóng (`pointerEvents={isClosing ? 'none' : 'auto'}`), khóa gọi lại `onClose` khi đang `closing`, dừng animation & vô hiệu hóa `token` khi unmount để không để lại callback lỗi thời hay backdrop vô hình.
  - Cung cấp callback tự quản lý `onDismissed` (không phụ thuộc `Modal.onDismiss` vốn chỉ chạy trên iOS), chỉ gọi **đúng 1 lần** trong `useEffect` **sau khi React đã commit gỡ `<Modal>`** (`mounted === false`).
  - Tại `HomeScreen.tsx`: theo dõi `voiceSheetMounted` để:
    - Chỉ mở `ConfirmationCard` khi `!isVoiceSessionActive && !voiceSheetMounted && (parsing || pendingParse !== null)` (bảo toàn `pendingParse`, không chồng modal ở tầng React).
    - Khi người dùng chạm `"Hoặc nhập bằng văn bản"`, đợi `VoiceRecordingSheet` đóng xong hoàn toàn (`onDismissed`) mới kích `openTextSignal` để `CaptureBar` focus ô nhập mà không bị modal Android chặn bàn phím.
  - Giữ nguyên toàn bộ hành vi `busy`, `dismissable`, `useKeyboardHeight()`, Back Android, Safe Area đáy, `topRightDecoration` và `bottomDecoration` (`zIndex: 0`).

### Nhóm 3 — Tối Ưu React Rendering Có Chọn Lọc
- **Files:** [CalorieRing.tsx](../../../apps/mobile/src/components/ui/CalorieRing.tsx) · [DaySummary.tsx](../../../apps/mobile/src/components/DaySummary.tsx) · [QuickRepeatList.tsx](../../../apps/mobile/src/components/QuickRepeatList.tsx) · [VoiceRecordingSheet.tsx](../../../apps/mobile/src/components/VoiceRecordingSheet.tsx) · [HomeScreen.tsx](../../../apps/mobile/src/screens/HomeScreen.tsx)
- **Thay đổi:**
  - Bọc `React.memo` (so sánh nông mặc định, không dùng custom comparator dễ gây stale UI) cho `CalorieRing`, `DaySummary`, `QuickRepeatList`, `VoiceRecordingSheet`, `VoiceClockPill`.
  - Tách `MealLogCard` thành component `React.memo` riêng trong `DaySummary.tsx` và bọc `buildMealCardPresentation(meal, resolveMealItemAsset)` trong `useMemo([meal])`, ổn định `toggleMeal` và `toggleEatenMode` bằng `useCallback`.
  - Tại `VoiceRecordingSheet.tsx`: bọc `topRightDecoration` và `bottomDecoration` bằng `useMemo` (đủ dependency); thêm `isInteraction: false` cho vòng lặp pulse trang trí của micro.
  - Tại `HomeScreen.tsx`: tách trực tiếp các hàm ổn định từ `useVoiceRecorder`, dùng `activePotsRef` cho nhánh fallback tránh closure cũ, ổn định các callback bằng `useCallback` đủ dependency và bọc `QuickRepeatList` trong `useMemo` (`quickRepeatSlot`) để `DaySummary` không re-render khi chỉ trạng thái không liên quan (toast, bàn phím, pha ghi âm) thay đổi.

### Nhóm 4 — Tối Ưu Hiển Thị Ảnh Tĩnh Cục Bộ (`require()`)
- **Files:** [FoodIllustration.tsx](../../../apps/mobile/src/components/illustrations/FoodIllustration.tsx) · [EditorialIllustration.tsx](../../../apps/mobile/src/components/illustrations/EditorialIllustration.tsx) · [BrandWordmark.tsx](../../../apps/mobile/src/components/illustrations/BrandWordmark.tsx) · [AppIcon.tsx](../../../apps/mobile/src/components/illustrations/AppIcon.tsx) · [CategoryIllustration.tsx](../../../apps/mobile/src/components/illustrations/CategoryIllustration.tsx)
- **Thay đổi:**
  - Thêm `fadeDuration={0}` cho thẻ `<Image>` trong cả 5 wrapper ảnh tĩnh `require()` (bỏ hiệu ứng fade-in `300ms` mặc định trên Android).
  - Bọc `React.memo` cho cả 5 wrapper; bọc `resolveFoodIllustration` / `resolvePotIllustration` trong `useMemo` đủ dependency ở `FoodIllustration.tsx`.
- **Ghi chú trung thực:** `fadeDuration={0}` chỉ loại bỏ thời gian chuyển mờ mặc định trên Android để ảnh xuất hiện dứt khoát ngay khi sẵn sàng, **không** loại bỏ chi phí giải mã PNG của hệ thống.

---

## 5. Danh Sách Tệp Thay Đổi & Tệp Bảo Toàn

### Tệp được tạo mới / chỉnh sửa
| Tệp | Loại | Vai trò |
|---|---|---|
| `apps/mobile/src/components/VoiceWaveform.tsx` | Chỉnh sửa | Chuyển sang `Animated.Value` + `scaleY` native driver (`85ms`, `isInteraction: false`, Reduce Motion) |
| `apps/mobile/src/components/ui/bottomSheetLifecycle.ts` | Tạo mới | State helper thuần TS quản lý vòng đời đóng/mở sheet và chống callback lỗi thời |
| `apps/mobile/src/components/ui/BottomSheetModal.tsx` | Chỉnh sửa | Motion native driver tách backdrop fade & sheet slide + post-commit `onDismissed` |
| `apps/mobile/src/components/ui/CalorieRing.tsx` | Chỉnh sửa | Bọc `React.memo` |
| `apps/mobile/src/components/DaySummary.tsx` | Chỉnh sửa | Tách `MealLogCard` (`React.memo` + `useMemo`), ổn định `toggleMeal`, bọc `DaySummary` bằng `React.memo` |
| `apps/mobile/src/components/QuickRepeatList.tsx` | Chỉnh sửa | Bọc `React.memo` |
| `apps/mobile/src/components/VoiceRecordingSheet.tsx` | Chỉnh sửa | Nối `onDismissed`, `useMemo` trang trí, `React.memo`, `isInteraction: false` cho pulse |
| `apps/mobile/src/screens/HomeScreen.tsx` | Chỉnh sửa | Ổn định callback & `quickRepeatSlot`, phối hợp `voiceSheetMounted` cho handoff `ConfirmationCard` & `openTextSignal` |
| `apps/mobile/src/components/illustrations/FoodIllustration.tsx` | Chỉnh sửa | `React.memo`, `useMemo` resolver, `fadeDuration={0}` |
| `apps/mobile/src/components/illustrations/EditorialIllustration.tsx` | Chỉnh sửa | `React.memo`, `fadeDuration={0}` |
| `apps/mobile/src/components/illustrations/BrandWordmark.tsx` | Chỉnh sửa | `React.memo`, `fadeDuration={0}` |
| `apps/mobile/src/components/illustrations/AppIcon.tsx` | Chỉnh sửa | `React.memo`, `fadeDuration={0}` |
| `apps/mobile/src/components/illustrations/CategoryIllustration.tsx` | Chỉnh sửa | `React.memo`, `fadeDuration={0}` |
| `apps/mobile/tests/bottomSheetMotion.test.mjs` | Tạo mới | 7 unit test thuần TS kiểm thử vòng đời mở/đóng nhanh, ngắt giữa chừng và `onDismissed` đúng 1 lần |
| `docs/design/v2/VISUAL_SPEC.md` | Chỉnh sửa | Bổ sung mục 13 **UI Performance & Motion Quality** |
| `docs/design/v2/PHASE_4_WALKTHROUGH.md` | Chỉnh sửa | Ghi nhận duyệt 2 tinh chỉnh thị giác, tổng hợp đợt tối ưu & giữ Performance QA ở trạng thái Pending |
| `docs/design/v2/UI_PERFORMANCE_AND_MOTION_REPORT.md` | Tạo mới | Báo cáo tối ưu hiệu năng & chuyển động giao diện |

### Tệp giữ nguyên bất biến (100% không đụng chạm)
- `voiceMetering.ts`, `voiceRecorderMachine.ts`, `useVoiceRecorder.ts`, `audio.ts`, `api.ts`.
- Toàn bộ `packages/shared/**`, `supabase/**`, `apps/mobile/assets/illustrations/**`, `assetRegistry.ts`, `illustrationResolver.ts`.
- [docs/design/v2/problems/KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md) (`LANG-KI-001` đến `LANG-KI-006`).
- Toàn bộ cấu hình native và `package.json` dependencies (không phải build lại APK).

---

## 6. Bằng Chứng Kiểm Thử Tự Động & Metro Bundler

*(Phân biệt rõ: đây là bằng chứng **Static check**, **Pure TS unit test** và **Metro bundler export** — **chưa phải** bằng chứng hiệu năng runtime trên Samsung Galaxy S23 FE.)*

| Hạng mục | Loại kiểm tra | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|---|
| Shared contract sync | Static check | `npm run sync:check` | **PASS** | `6 file(s) in sync across 2 targets.` |
| TypeScript strict (`shared` + `mobile`) | Static check | `npm run typecheck` | **PASS** | `0` lỗi |
| Shared nutrition & units | Pure TS unit tests | `npm run test:shared` | **PASS** | **27/27 tests**, 0 failures |
| Design System V2 | Pure TS unit tests | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| Illustration System | Pure TS unit tests | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** | **7/7 tests**, 0 failures |
| Home Presentation V2 | Pure TS unit tests | `node --test apps/mobile/tests/homeRedesign.test.mjs` | **PASS** | **4/4 tests**, 0 failures |
| Voice Metering & State Machine | Pure TS unit tests | `node --test apps/mobile/tests/voiceRecordingV2.test.mjs` | **PASS** | **8/8 suites**, 0 failures |
| **BottomSheet Motion Lifecycle** | **Pure TS unit tests** | `node --test apps/mobile/tests/bottomSheetMotion.test.mjs` | **PASS** | **7/7 tests** (`initial false/true`, `onDismissed` gọi đúng 1 lần, đóng khi đang mở, mở lại khi đang đóng, `finished=false`, chuỗi mở/đóng nhanh liên tiếp) |
| **Metro Android Export** | Bundler check | `npx expo export --platform android --output-dir <temp> --clear` (dọn thư mục tạm trong `finally`) | **PASS** | `816 modules`, `42 PNG assets`, `index-739715fde9e1640496b3bf3370df4694.hbc` (`2.9MB`), không đổi native project |

---

## 7. Đánh Giá Tác Động Giao Diện & Hồi Quy

- **Giao diện đã nghiệm thu (Home Phase 3 & VoiceRecordingSheet Phase 4):** Giữ nguyên 100% màu sắc, bố cục, khoảng cách, cỡ chữ, hình minh họa, phong cảnh đáy và nhãn nút `"Hủy"` / `"Dừng & gửi"`.
- **Tính năng hiện có:** Không thêm, xóa hay thay đổi luồng nghiệp vụ; không thêm sửa/xóa bữa ăn đã lưu; không thay đổi hợp đồng API hay logic AI.
- **Màn hình khác dùng `BottomSheetModal`:** Chỉ còn `DesignSystemPreviewScreen.tsx` (`__DEV__`), hoàn toàn tương thích ngược vì `onDismissed` là prop tùy chọn.

---

## 8. Các Hạng Mục Ngoài Phạm Vi UI Scope Lock

Theo đúng **UI Scope Lock**, toàn bộ vấn đề nghiệp vụ, AI, backend, API và kiến trúc ngoài UI được giữ nguyên tại [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md) (`LANG-KI-001` đến `LANG-KI-006`, không sửa mã nguồn và không tự đánh dấu đã xử lý):
- `LANG-KI-001`..`006`: AI Food Recognition, hủy `fetch` khi timeout 45s, chính sách metering/backend/DB sẽ được xử lý ở nhánh và phiên làm việc riêng.
- Không phát sinh thêm lỗi ngoài UI mới cần đăng ký thêm ID trong đợt tối ưu này.

---

## 9. Hướng Dẫn Kiểm Chứng & Đo Thực Tế Trên Samsung Galaxy S23 FE

### 9.1 Chuẩn bị & Lưu ý Dev vs. Release
```powershell
cd d:\code\AI\LANG\apps\mobile
npx expo start --dev-client
```
- **Bật Perf Monitor trong Expo Dev Client:** Lắc thiết bị (hoặc bấm `m` trong terminal Metro) → chọn **Show Perf Monitor** để quan sát trực tiếp **JS FPS** và **UI FPS** theo thời gian thực.
- **Lưu ý môi trường:** Expo Dev Client chạy ở chế độ **`__DEV__`** (có overhead kiểm tra phát triển và kết nối Metro). Khi đánh giá độ mượt cuối cùng trước phát hành, cần đối chiếu thêm trên bản dựng **Preview / Release** (`--no-dev` hoặc EAS preview APK) để loại trừ overhead của Dev Client. Tránh bật quay màn hình cùng lúc khi đo chỉ số FPS chuẩn.

### 9.2 Kịch bản kiểm chứng bắt buộc trên S23 FE
1. **Cuộn Home & Mở/Thu gọn Nhật ký bữa ăn:**
   - Cuộn lên xuống `HomeScreen`, chạm mở/thu gọn từng thẻ bữa ăn liên tiếp.
   - Kiểm tra: ảnh minh họa trong danh sách chi tiết hiện dứt khoát (không bị chậm mờ 300ms), thẻ mở/đóng nhạy và không giật nhẹ vùng `CalorieRing` phía trên.
2. **Mở/Đóng `VoiceRecordingSheet` & Rapid Open/Close:**
   - Chạm `CaptureBar` mở `VoiceRecordingSheet`, rồi bấm `"Hủy"` / chạm nền tối / bấm nút **Back Android**.
   - Kiểm tra: nền tối mờ dần độc lập trong khi sheet trượt lên/xuống mượt; thử mở → đóng → mở nhanh liên tiếp 3–4 lần bảo đảm không bao giờ kẹt nền tối vô hình chặn chạm Home.
3. **Độ mượt `VoiceWaveform` khi đang ghi âm:**
   - Nói nhỏ, nói to và giữ im lặng 2 giây trong lúc quan sát `VoiceWaveform` và `Perf Monitor`.
   - Kiểm tra: 25 thanh chuyển động nối mượt liên tục thay vì nhảy nấc 11 Hz, các thanh vẫn giữ bo tròn gọn, im lặng hạ phẳng dịu.
4. **Handoff `VoiceRecordingSheet` → `ConfirmationCard` & `"Hoặc nhập bằng văn bản"`:**
   - Nói 1 bữa ăn thật → bấm `"Dừng & gửi"` → quan sát `VoiceRecordingSheet` đóng trọn vẹn rồi `ConfirmationCard` mới mở ra (không chồng 2 modal, không mất kết quả `/parse`).
   - Từ `VoiceRecordingSheet` bấm `"Hoặc nhập bằng văn bản"` (xác nhận bỏ bản ghi nếu đang ghi) → kiểm tra sheet đóng sạch trước khi `CaptureBar` mở ô nhập và bật bàn phím Android.
5. **Chế độ Reduce Motion (Trợ năng Android):**
   - Bật **Remove animations / Giảm hiệu ứng chuyển động** trong Cài đặt Android của S23 FE → mở/đóng `VoiceRecordingSheet` → xác nhận sheet chuyển sang fade nhanh (~`90ms`), tắt hiệu ứng pulse vòng micro và tắt nội suy waveform.

---

## 10. Trạng Thái Cuối Cùng & Đóng Checkpoint

- **UI Performance & Motion Polish:** **CLOSED — Owner Accepted**.
  - Chủ dự án đã kiểm chứng trực tiếp trên **Samsung Galaxy S23 FE** và xác nhận trải nghiệm sử dụng mượt mà hơn, đạt mức mong muốn ở giai đoạn hiện tại.
  - Không tiếp tục tối ưu thêm animation, rendering, hình ảnh hay kiến trúc khi chưa phát sinh nhu cầu thực tế.
- **Bằng chứng tự động được bảo toàn (không đổi mã nguồn):** `npm run sync:check`, `npm run typecheck`, **61/61** unit tests (`27/27` shared + `34/34` mobile gồm `7/7` `bottomSheetMotion` tests) và Metro Android export (`816 modules`, `42 PNG`, `2.9MB`).
- **Phân biệt trung thực giữa nghiệm thu trải nghiệm và benchmark:** Việc đóng checkpoint dựa trên **nghiệm thu trải nghiệm thực tế chủ quan** của chủ dự án trên S23 FE — **không** tự xác nhận đạt 60/120 FPS, không ghi nhận tỷ lệ `%` cải thiện hiệu năng, và không đánh dấu hoàn tất các ca Device QA chưa được thực hiện.
- **PENDING (Bảo toàn cho các phase liên quan & Phase 9):** Đo benchmark số liệu FPS chính thức (Dev vs. Release), các ca biên chuyển động chưa kiểm chứng đầy đủ (rapid open/close, Reduce Motion, handoff modal) và toàn bộ mục Device QA tương tác/regression còn lại của Phase 1, Phase 3 và Phase 4 trên Samsung Galaxy S23 FE.

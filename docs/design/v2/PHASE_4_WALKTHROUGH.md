# LẠNG UI/UX Redesign V2 — Phase 4 Walkthrough (`Voice Recording Redesign`)

> **Nhánh làm việc:** `feature/ui-ux-redesign-v2` (chưa merge `main`, chưa push remote)  
> **Trạng thái Phase 4:** **CLOSED — Owner Accepted** (Đóng chính thức về mặt thiết kế, triển khai kỹ thuật, 2 tinh chỉnh thị giác và trải nghiệm mượt mà sau đợt UI Performance & Motion Polish trên Samsung Galaxy S23 FE).  
> **Trạng thái UI Performance & Motion Polish:** **CLOSED — Owner Accepted** (Chủ dự án đã kiểm chứng trực tiếp trên Samsung Galaxy S23 FE và xác nhận trải nghiệm mượt mà hơn, đạt mức mong muốn ở giai đoạn hiện tại; không tối ưu thêm khi chưa phát sinh nhu cầu thực tế).  
> **Phạm vi thực hiện:** Đóng chính thức Phase 3 trong [PHASE_3_WALKTHROUGH.md](PHASE_3_WALKTHROUGH.md) và triển khai **Phase 4 — Voice Recording Redesign** (D10–D14).  
> **Chuẩn thị giác đối chiếu:** [reference-01-core-experience.png](reference-01-core-experience.png) (màn hình thứ hai — `Voice Recording Sheet`).  
> **Khóa phạm vi đã tuân thủ:** Không redesign lại Home, `ConfirmationCard`, `PotsScreen` hay `ProfileScreen`; không triển khai M6; không sản xuất thêm 40 asset Batch 2–4B; không thêm streaming STT; không sửa DB/API/AI pipeline/logic dinh dưỡng; không thêm native dependency (không yêu cầu build lại APK).

---

## 1. Kiến Trúc Recorder Trước & Sau Phase 4 (D11 & D14)

### Trước Phase 4
- `VoiceHoldButton.tsx` (nằm lồng bên trong `CaptureBar.tsx`) tự khởi tạo và sở hữu `AudioRecorder`, `setInterval`, `startedAtRef`, `busyRef` và giao diện ghi âm nội tuyến ngay trong thanh `CaptureBar`.
- Chưa bật `isMeteringEnabled` và chưa có waveform phản ứng theo âm lượng microphone.
- Chưa xử lý `AppState` khi ứng dụng chuyển xuống nền, chưa tách trạng thái `requesting_permission` / `preparing` / `stopping` / `processing`, chưa có hàng đợi chờ teardown recorder cũ trước khi khởi tạo phiên mới.

### Sau Phase 4 — Một Nguồn Quản Lý Ghi Âm Duy Nhất
- **Một bộ điều khiển duy nhất (`voiceRecorderMachine.ts` + `useVoiceRecorder.ts` tại `HomeScreen`):**
  - Toàn bộ ứng dụng chỉ còn **1 nguồn quản lý trạng thái ghi âm và 1 `AudioRecorder` hoạt động tại một thời điểm**.
  - `VoiceHoldButton.tsx` đã được lược bỏ toàn bộ logic `AudioRecorder` trùng lặp, chỉ còn là nút trigger thuần giao diện.
- **Tách bạch 2 kênh dữ liệu để tránh re-render toàn Home:**
  1. **Coarse State (`subscribeState`):** chỉ phát cập nhật khi chuyển pha vòng đời (`idle` → `requesting_permission` → `preparing` → `recording` → `stopping` → `processing` → `idle` / `error`).
  2. **High-Frequency Telemetry (`subscribeTelemetry`):** phát `elapsedMs`, `meteringDb`, `meteringAvailable` ở nhịp ~`90ms` (~11 Hz) trực tiếp tới `VoiceWaveform` và `VoiceClockPill` — **không làm re-render `HomeScreen`, `DaySummary` hay `QuickRepeatList` theo từng mẫu âm thanh**.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> requesting_permission: startSession()
    requesting_permission --> error: Permission denied / permanent
    requesting_permission --> idle: cancelSession() / closeSheet()
    requesting_permission --> preparing: Permission granted
    preparing --> error: Prepare failed / App background
    preparing --> idle: cancelSession()
    preparing --> recording: recorder.record({ forDuration: 30 })
    recording --> idle: cancelSession() (xóa file tạm)
    recording --> error: App background (dừng & xóa file tạm)
    recording --> stopping: Manual stop / 30s timer / Native isFinished
    stopping --> error: <500ms / recorder error (xóa file tạm)
    stopping --> processing: Có tệp tạm hợp lệ
    processing --> idle: /parse OK -> đóng Sheet & mở ConfirmationCard
    processing --> error: Lỗi mạng/AI hoặc timeout 45s (xóa file tạm, mở khóa)
    error --> requesting_permission: Bấm "Ghi lại"
    error --> idle: Đóng / Chuyển sang nhập văn bản
```

---

## 2. Nguồn Metering Thực Tế & Cách Xây Dựng Waveform (D10)

- **Đã xác minh trực tiếp trong mã nguồn native `expo-audio@58.0.12` (`AudioRecorder.kt` dòng 40, 67–86, 350–360):**
  - `AudioRecorder` trên Android đọc `options.isMeteringEnabled` **ngay trong constructor** (`new AudioModule.AudioRecorder(options)`). Vì vậy đã bật `isMeteringEnabled: true` trực tiếp trong `VOICE_RECORDING_OPTIONS` ([audio.ts](../../../apps/mobile/src/lib/audio.ts)).
  - Khi đang ghi, `recorder.getStatus().metering` trả về giá trị **dBFS** tính từ `MediaRecorder.maxAmplitude`: `-160.0` khi im lặng (`amplitude == 0`), công thức `20 * log10(amplitude / 32767.0)` trong dải `[-160.0, 0.0]`.
- **Chuẩn hóa & Làm mượt ([voiceMetering.ts](../../../apps/mobile/src/lib/voiceMetering.ts)):**
  - Phân biệt rõ **metering không khả dụng** (`undefined`, `null`, `NaN`, `Infinity` → `null`) với **im lặng** (`-160` hoặc `<= -55 dBFS` → `0`) và **đỉnh cực đại** (`0 dBFS` → `1`, không dùng kiểm tra truthy/falsy làm mất giá trị `0`).
  - Các ngưỡng `-55 dBFS` (sàn nhiễu) và `-6 dBFS` (đỉnh giọng nói) là cấu hình ban đầu, có thể tinh chỉnh sau Device QA trên Samsung Galaxy S23 FE.
  - Làm mượt bất đối xứng (`attackAlpha = 0.48`, `decayAlpha = 0.26`), dùng **1 vòng polling duy nhất `90ms`** (bọc `try/catch` quanh `getStatus()`), sinh **25 thanh đối xứng** từ lịch sử mẫu thực (taper nhẹ hai mép, **0% `Math.random()`**).
  - **Reset lịch sử** mỗi khi bắt đầu phiên ghi mới; khi im lặng hiển thị hàng thanh phẳng thấp nhẹ nhàng; khi thiết bị không trả metering sau 4 mẫu liên tiếp thì hiển thị trạng thái tĩnh kèm chú thích `"Đang thu âm bằng micro thiết bị"`.

---

## 3. Xử Lý Race Condition, AppState, Cleanup & Modal Handoff

1. **Chống race condition theo phiên (`voiceRecorderMachine.ts`):**
   - Mỗi phiên mang `sessionId` đơn điệu tăng; mọi bước `await` (`teardownPromise`, `ensurePermission`, `prepareAudioMode`, `prepareToRecordAsync`, `stop`, `processRecording`) đều kiểm tra `isCurrent(sessionId)`.
   - `cancelSession()` tăng `currentSessionId`, đóng Sheet ngay lập tức và đưa `teardownRecorder(session, true)` vào hàng đợi `teardownPromise` để phiên mới (nếu mở liền ngay sau) **phải chờ recorder cũ giải phóng xong** trước khi tạo recorder mới.
   - **Single-flight stop (`session.finalized` + `session.nativeFinished` + `session.stopCalled`):** bảo đảm dừng thủ công, double-tap nút Dừng, JS timer 30 giây và sự kiện native `recordingStatusUpdate` (`isFinished: true`) chỉ hoàn tất và gửi **tối đa 1 lần**, đồng thời **không gọi lại `recorder.stop()`** nếu native đã tự hoàn tất bản ghi.
   - Callback native và response API trả về muộn từ phiên cũ bị bỏ qua hoàn toàn, không thể tác động phiên mới hay mở nhầm `ConfirmationCard`.
2. **AppState & Quyền Micro:**
   - Bỏ qua thay đổi `AppState` khi đang ở `phase === 'requesting_permission'` để không hủy nhầm phiên khi Android hiển thị hộp thoại xin quyền micro.
   - Phân biệt từ chối tạm thời (`canAskAgain: true`) và từ chối vĩnh viễn (`canAskAgain: false`).
   - Khi app thực sự xuống `'background'` trong lúc `preparing` hoặc `recording`: dừng recorder, xóa tệp tạm, chuyển sang `'error'` (`background_aborted`) và **không tự khởi động lại** khi trở về foreground.
3. **Quản lý tệp tạm & Nút `"Ghi lại"`:**
   - Không ghi nội dung âm thanh hoặc base64 vào log.
   - Bảo vệ tệp đang đọc (`fileReadInFlight` / `onFileReadFinished()` trong `finally`): nếu hủy, timeout hoặc unmount xảy ra khi `readAudioAsBase64` chưa xong, yêu cầu xóa được xếp hàng và thực thi ngay sau khi đọc xong.
   - Khi lỗi ghi âm, quá ngắn (`< 500ms`), lỗi upload/AI hoặc timeout `45s`: xóa tệp tạm an toàn (idempotent), mở khóa `busy = false`, hiển thị nút **"Ghi lại"** (bắt đầu phiên ghi mới, không tự động gửi lại request AI thất bại).
   - Khi `/parse` thành công: giữ tham chiếu `pendingAudioUriRef` tới khi `ConfirmationCard` đóng/lưu (bảo toàn contract hiện có).
4. **Trình tự chuyển modal an toàn:**
   - `ConfirmationCard` chỉ hiển thị khi `!isVoiceSessionActive && (parsing || pendingParse !== null)` → đóng `VoiceRecordingSheet` trước rồi mở `ConfirmationCard`, **không chồng 2 modal loading** và **không tự động lưu bữa ăn**.

---

## 4. Danh Sách File Thay Đổi & Component Tái Sử Dụng

### Component tái sử dụng
- **Design System V2 (`components/ui`):** `BottomSheetModal` (sửa thứ tự lớp `bottomDecoration` nằm dưới nội dung/footer), `PrimaryButton`, `StatusBanner`, `COLORS`, `RADII`, `SPACE`, `SHADOWS`, `TYPOGRAPHY`, `TABULAR_NUMS`, `FONT_SCALE_CAPS`.
- **Illustration System V1 (`components/illustrations`):** `EditorialIllustration` (`botanical_sprig`, `voice_village_footer` `800×280px` giữ nguyên tỷ lệ tự nhiên, `pointerEvents="none"`), `AppIcon` (`mic`, `stop`, `close`, `keyboard`, `chevron-right`).

### Danh sách file thay đổi ở Phase 4

| File | Trạng thái | Vai trò |
|---|---|---|
| `docs/design/v2/PHASE_3_WALKTHROUGH.md` | Chỉnh sửa | Đóng chính thức Phase 3 kỹ thuật & thẩm mỹ, giữ nguyên Pending tương tác/regression và ghi chú active tab cho Phase 9 |
| `apps/mobile/src/lib/voiceMetering.ts` | Tạo mới | Chuẩn hóa dBFS thực, làm mượt EMA và dựng 25 thanh waveform đối xứng (thuần TS) |
| `apps/mobile/src/lib/voiceRecorderMachine.ts` | Tạo mới | State machine vòng đời ghi âm 7 pha, single-flight stop, chống race condition, timeout 45s & bảo vệ file đang đọc |
| `apps/mobile/src/lib/audio.ts` | Chỉnh sửa | Bật `isMeteringEnabled: true` trong `VOICE_RECORDING_OPTIONS`, trả `canAskAgain`, thêm `formatVoiceSheetClock` |
| `apps/mobile/src/lib/useVoiceRecorder.ts` | Tạo mới | Hook React duy nhất sở hữu 1 controller + 1 `AudioRecorder`, kết nối `AppState` & telemetry channel |
| `apps/mobile/src/components/ui/BottomSheetModal.tsx` | Chỉnh sửa | Đưa `bottomDecoration` xuống lớp nền `zIndex: 0` phía sau nội dung & footer (`zIndex: 1`), giữ nguyên semantics |
| `apps/mobile/src/components/VoiceWaveform.tsx` | Tạo mới | Waveform 25 thanh nhận metering thực từ telemetry channel, không re-render Home, fallback trung thực khi thiếu metering |
| `apps/mobile/src/components/VoiceRecordingSheet.tsx` | Tạo mới | Bottom Sheet ghi âm theo Reference 01: đồng hồ thực, waveform thực, hàng 3 nút (`✕` — Mic chỉ báo trạng thái + pulse tôn trọng Reduce Motion — `■`), chuyển nhập chữ có xác nhận bỏ bản ghi, `botanical_sprig` & `voice_village_footer` |
| `apps/mobile/src/components/VoiceHoldButton.tsx` | Chỉnh sửa | Lược bỏ logic `AudioRecorder` trùng lặp, chuyển thành nút trigger thuần giao diện |
| `apps/mobile/src/components/CaptureBar.tsx` | Chỉnh sửa | Giữ nguyên vỏ pill Forest Green Phase 3, nối `onStartVoice`, khóa mở recorder thứ 2 (`voiceActive`) và hỗ trợ `openTextSignal` giữ nguyên draft |
| `apps/mobile/src/screens/HomeScreen.tsx` | Chỉnh sửa | Gắn `useVoiceRecorder` duy nhất + `VoiceRecordingSheet`, handoff sạch sang `ConfirmationCard` hiện có |
| `apps/mobile/tests/voiceRecordingV2.test.mjs` | Tạo mới | 8 suite unit test thuần TS (DI + deferred Promise) phủ các ca metering & race condition |
| `docs/design/v2/PHASE_4_WALKTHROUGH.md` | Tạo mới | Báo cáo bàn giao kỹ thuật & checklist nghiệm thu Phase 4 trên Samsung Galaxy S23 FE |

---

## 5. Đối Chiếu Reference 01 Với Triển Khai Thực Tế

| Thành phần | Mockup Reference 01 | Triển khai thực tế Phase 4 | Ghi chú |
|---|---|---|---|
| Backdrop & Sheet Warm Ivory + Grabber | Có | **Khớp** (`BottomSheetModal`) | Grabber chỉ mang tính trang trí (không tạo drag gesture giả) |
| Tiêu đề & Pill đồng hồ | `"Đang ghi bữa ăn..."` + `0:08` | **Khớp** | Tiêu đề đổi trung thực theo pha; đồng hồ chỉ chạy khi `phase === 'recording'` |
| Waveform ngang | Sóng màu xanh đối xứng | **Khớp** (`VoiceWaveform` 25 thanh từ dBFS thực) | Có fallback tĩnh trung thực nếu thiết bị không trả metering |
| Hàng 3 nút (`✕` — Mic — `■`) | Có | **Khớp** | Mic trung tâm chỉ là chỉ báo trạng thái + pulse (tôn trọng Reduce Motion), không trùng hành động với nút `■` bên phải |
| Dòng transcript trực tiếp | Hiện câu mẫu `"Mình vừa ăn..."` | Hiện hướng dẫn **`"Hãy nói những món bạn vừa ăn..."`** / **`"Đang xử lý bản ghi..."`** | **Khác biệt có chủ đích (D12):** Backend 1-call không có streaming STT; tuyệt đối không tạo transcript giả |
| Nút `"Hoặc nhập bằng văn bản ›"` | Có | **Khớp** | Hỏi xác nhận bỏ bản ghi nếu đang ghi; bảo toàn draft đã gõ trên `CaptureBar` |
| Cành lá góc phải & Phong cảnh làng quê đáy | Có | **Khớp** (`botanical_sprig` & `voice_village_footer` `800×280px`) | Bảo toàn tỷ lệ tự nhiên, `pointerEvents="none"`, tự ẩn khi màn hình thấp (`< 640dp`) hoặc bàn phím mở |

---

## 6. Bằng Chứng Kiểm Thử Tự Động & Metro Bundler

*(Phân biệt rõ: đây là bằng chứng **unit test thuần TypeScript**, kiểm tra static type và đóng gói Metro — **KHÔNG** thay thế Device QA thực tế trên Samsung Galaxy S23 FE.)*

| Hạng mục kiểm tra | Loại kiểm tra | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|---|
| Đồng bộ shared contracts | Static check | `npm run sync:check` | **PASS** | `6 file(s) in sync across 2 targets.` |
| TypeScript strict (`shared` + `mobile`) | Static check | `npm run typecheck` | **PASS** | `0` lỗi |
| Logic dinh dưỡng & đơn vị | Pure TS unit tests | `npm run test:shared` | **PASS** | **27/27 tests**, 0 failures |
| Design System V2 | Pure TS unit tests | `node --test apps/mobile/tests/designSystemV2.test.mjs` | **PASS** | **8/8 tests**, 0 failures |
| Asset Registry & Resolver | Pure TS unit tests | `node --test apps/mobile/tests/illustrationSystem.test.mjs` | **PASS** | **7/7 tests**, 0 failures |
| Home Presentation V2 | Pure TS unit tests | `node --test apps/mobile/tests/homeRedesign.test.mjs` | **PASS** | **4/4 tests**, 0 failures |
| **Voice Metering & State Machine** | **Pure TS unit tests (DI + deferred Promise)** | `node --test apps/mobile/tests/voiceRecordingV2.test.mjs` | **PASS** | **8/8 suites** (metering `undefined`/`null`/`NaN`/`-160`/`0`, permission & AppState blur, start/cancel race, double-tap & native auto-stop single-flight, stale callback/cleanup isolation, file read in-flight, timeout 45s recovery, late API response, background abort) |
| **Metro Android Export** | Bundler check | `npx expo export --platform android --output-dir <temp> --clear` (dọn thư mục tạm sau khi chạy) | **PASS** | `815 modules`, đóng gói đủ **42 file PNG**, `index-5aafa749fae36b371f72df40fb152fee.hbc` (`2.875.652` bytes), không thay đổi native project |

---

## 6.1 Phase 4 Final Visual Refinement & UI Scope Lock

Sau khi chủ dự án kiểm chứng trực tiếp `VoiceRecordingSheet` trên Samsung Galaxy S23 FE và chấp nhận định hướng thiết kế tổng thể, các cập nhật sau đã được thực hiện trong phạm vi UI thuần:

1. **Nguyên tắc UI Scope Lock & Known Issues Register:**
   - Bổ sung nguyên tắc **UI Scope Lock** vào [VISUAL_SPEC.md](VISUAL_SPEC.md) áp dụng xuyên suốt từ Phase 4 trở đi trên nhánh `feature/ui-ux-redesign-v2`.
   - Liên kết sổ theo dõi vấn đề kỹ thuật/nghiệp vụ tại [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md) (bảo toàn nguyên vẹn 100% nội dung hiện có, **không** điều tra hay sửa `LANG-KI-001` đến `LANG-KI-006`).
2. **Tinh chỉnh 1 — Phong cảnh đáy `VoiceRecordingSheet` (`voice-village-footer.png`):**
   - Giảm chiều cao vùng hiển thị khoảng **22%** (`visibleFooterHeight = Math.round(naturalFooterHeight * 0.78)`), neo sát đáy Sheet (`justifyContent: 'flex-end'`, `overflow: 'hidden'`) trong khi ảnh vẫn render đúng tỷ lệ tự nhiên `800×280px` (**0% kéo giãn**).
   - Điều chỉnh khoảng đệm đáy nội dung tương ứng để dòng hướng dẫn và nút `"Hoặc nhập bằng văn bản"` hoàn toàn thoáng, dễ đọc, không bị tán tre chạm sát chữ và không tạo khoảng trắng thừa.
3. **Tinh chỉnh 2 — Nhãn nút điều khiển (`Hủy` & `Dừng & gửi`):**
   - Bổ sung nhãn nhỏ **`"Hủy"`** dưới nút `✕` (trái) và **`"Dừng & gửi"`** dưới nút `■` (phải) trong hai cột đối xứng (`minWidth: 78`, `minHeight: 68`) để Microphone trung tâm giữ đúng trục giữa Sheet và vẫn chỉ là chỉ báo trạng thái.
4. **Bảo toàn 100% mã nguồn ngoài phạm vi tinh chỉnh thị giác:** Không thay đổi `voiceRecorderMachine.ts`, `voiceMetering.ts`, `useVoiceRecorder.ts`, `audio.ts`, `api.ts`, `HomeScreen.tsx`, `CaptureBar.tsx`, `ConfirmationCard.tsx`, DB hay native dependencies.

---

## 6.2 UI Performance & Motion Polish (Tối ưu độ mượt giao diện)

Sau khi chủ dự án kiểm chứng trực tiếp trên Samsung Galaxy S23 FE và **xác nhận đạt cả 2 tinh chỉnh thị giác** ở mục 6.1 (phong cảnh đáy `VoiceRecordingSheet` và nhãn `"Hủy"` / `"Dừng & gửi"`), chủ dự án phản hồi giao diện V2 vẫn còn cảm giác hơi lag và thiếu mượt trong sử dụng thực tế (kèm video tham khảo).

Bốn nhóm tối ưu UI/motion thuần trong phạm vi **UI Scope Lock** đã được triển khai (chi tiết đầy đủ tại [UI_PERFORMANCE_AND_MOTION_REPORT.md](UI_PERFORMANCE_AND_MOTION_REPORT.md)):

1. **`VoiceWaveform` (Native Driver `scaleY`):** Loại bỏ luồng cập nhật `React state` + layout `height` lặp mỗi `90ms`; dùng `historyRef` + 25 `Animated.Value` khởi tạo ổn định, nội suy `85ms` bằng `transform: [{ scaleY }]` và `opacity` trên `useNativeDriver: true` (`isInteraction: false`), dừng animation cũ trước khi chạy mẫu mới, tôn trọng `Reduce Motion`, giữ nguyên `voiceMetering.ts`.
2. **`BottomSheetModal` Motion & Handoff an toàn:** Bổ sung pure helper [bottomSheetLifecycle.ts](../../../apps/mobile/src/components/ui/bottomSheetLifecycle.ts) quản lý vòng đời `dismissed | opening | open | closing` theo `token` đơn điệu; chuyển `<Modal animationType="none">` + backdrop fade (`220ms`/`180ms`) + sheet `translateY` (`240ms`/`190ms`) trên `useNativeDriver: true` (`isInteraction: false`), hỗ trợ `Reduce Motion` (`90ms`), chỉ báo `onDismissed` đúng 1 lần sau khi commit gỡ `<Modal>` để `HomeScreen` phối hợp handoff tuần tự sang `ConfirmationCard` và chuyển sang nhập chữ (`CaptureBar`).
3. **Tối ưu re-render có chọn lọc:** Bọc `React.memo` cho `CalorieRing`, `DaySummary`, `MealLogCard` (tách riêng + `useMemo` cho `buildMealCardPresentation`), `QuickRepeatList`, `VoiceRecordingSheet`, `VoiceClockPill`; ổn định các callback và `middleSlot` trong `HomeScreen.tsx`; `useMemo` cho `topRightDecoration` và `bottomDecoration` trong `VoiceRecordingSheet.tsx`.
4. **Tối ưu hiển thị ảnh cục bộ (`require()`):** Thêm `fadeDuration={0}` và `React.memo` cho 5 wrapper ảnh tĩnh (`FoodIllustration`, `EditorialIllustration`, `BrandWordmark`, `AppIcon`, `CategoryIllustration`), cùng `useMemo` cho resolver trong `FoodIllustration`.

---

## 7. Giới Hạn Kỹ Thuật & Ma Trận Trạng Thái Verified / Pending

### Giới hạn kỹ thuật ghi nhận trung thực
1. **Độ nhạy metering thực tế trên Samsung Galaxy S23 FE chưa được kiểm chứng đầy đủ theo các mức âm lượng:** Ngưỡng `METERING_MIN_DB = -55` và `METERING_MAX_DB = -6` giữ nguyên theo cấu hình ban đầu; không tuyên bố đã xử lý các vấn đề ngoài UI (xem [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md)).
2. **Timeout phía client (`45s`) không hủy kết nối `fetch` phía dưới trong `api.ts`:** Ghi nhận tại `LANG-KI-002` trong [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md) (trạng thái `DEFERRED`, xử lý ở nhánh riêng).
3. **Drag handle trên `BottomSheetModal` là trang trí:** Không có cử chỉ kéo vuốt đóng Sheet; người dùng đóng bằng nút `Hủy`, chạm backdrop hoặc nút Back Android.
4. **Handoff giữa 2 `<Modal>` trên Android:** Chuỗi `onDismissed` trong `BottomSheetModal` + `voiceSheetMounted` ở `HomeScreen` loại bỏ overlap ở tầng React/JS, nhưng thời điểm giải phóng `Dialog` native trên Android vẫn cần kiểm chứng thực tế trên Samsung Galaxy S23 FE.

### Ma trận Verified / Pending
- **VERIFIED (Static Checks + Pure TS Unit Tests + Metro Export — sau UI Performance & Motion Polish):**
  - `npm run sync:check`: **PASS** (`6 file(s) in sync across 2 targets`).
  - `npm run typecheck`: **PASS** (`0` lỗi ở cả `packages/shared` và `apps/mobile`).
  - `npm run test:shared`: **PASS** (**27/27 tests**).
  - Mobile pure TS unit tests (`designSystemV2`, `illustrationSystem`, `homeRedesign`, `voiceRecordingV2`, `bottomSheetMotion`): **PASS** (**34/34 tests**, gồm **7/7 test mới** cho vòng đời đóng/mở nhanh `bottomSheetLifecycle.ts`).
  - Metro Android Export (`npx expo export --platform android --output-dir <temp> --clear`, đã dọn thư mục tạm): **PASS** (`816 modules`, `42 PNG assets`, `index-739715fde9e1640496b3bf3370df4694.hbc` `2.9MB`, không thêm native dependency).
- **VERIFIED — Visual QA & Nghiệm thu trải nghiệm thực tế trên Samsung Galaxy S23 FE (Chủ dự án đã xác nhận — CLOSED — Owner Accepted):**
  - [x] Thiết kế tổng thể `VoiceRecordingSheet` (Warm Ivory & Forest Green, Bottom Sheet bo tròn, grabber trang trí, nền Home tối mờ, tiêu đề, pill đồng hồ Soft Sage, waveform ngang, microphone trung tâm + halo xanh dịu, cành lá góc trên phải, nút `"Hoặc nhập bằng văn bản"`): **Đạt**.
  - [x] Phase 4 Final Visual Refinement — Tinh chỉnh 1 (phong cảnh đáy `voice-village-footer.png` giảm ~22% chiều cao hiển thị, đặt sát đáy, giữ tỷ lệ tự nhiên, không chạm chữ/nút) & Tinh chỉnh 2 (nhãn `"Hủy"` và `"Dừng & gửi"` cân đối với microphone trung tâm): **Đạt**.
  - [x] UI Performance & Motion Polish — Nghiệm thu trải nghiệm sử dụng chủ quan trên Samsung Galaxy S23 FE: **Đạt** (mượt mà hơn và đạt mức mong muốn ở giai đoạn hiện tại; **lưu ý phân biệt rõ với benchmark số liệu**: chưa đo chính thức 60/120 FPS hay tỷ lệ `%` cải thiện).
- **PENDING — Benchmark số liệu & các ca kiểm thử Device QA chưa thực hiện (Giữ nguyên cho các phase liên quan & Phase 9):**
  - [ ] Đo benchmark số liệu JS/UI FPS chính thức (Perf Monitor / bản dựng Preview–Release) và các ca biên chuyển động chưa kiểm chứng đầy đủ (rapid open/close liên tiếp, handoff `VoiceRecordingSheet` → `ConfirmationCard` / `"Hoặc nhập bằng văn bản"`, chế độ Reduce Motion trên Android).
- **PENDING — Device QA tương tác & regression Phase 4 trên Samsung Galaxy S23 FE (Giữ nguyên — chưa có bằng chứng kiểm thử đầy đủ):**
  - [ ] Phản ứng thực của **native metering** khi nói nhỏ / nói to / im lặng và độ mượt thực tế.
  - [ ] Toàn bộ luồng tương tác: xin quyền micro (dialog không hủy phiên), từ chối quyền, hủy ghi âm, tự dừng ở `0:30`, chuyển sang nhập văn bản (xác nhận bỏ bản ghi & bảo toàn draft), đưa app xuống nền, mất mạng/timeout khi gửi (phục hồi bằng nút `"Ghi lại"`), nút Back Android, chạm backdrop, Reduce Motion và regression modal dùng chung.
- **PENDING — Bảo toàn nguyên vẹn từ Phase 1 & Phase 3 (và sổ theo dõi [KNOWN_ISSUES.md](problems/KNOWN_ISSUES.md)):**
  - Các hạng mục tương tác/regression Phase 3 chưa có bằng chứng trên S23 FE (chế độ xem macro chi tiết, `Ăn lại nhanh` double-tap, chế độ nhập chữ + bàn phím Android, Camera M5, NetInfo offline, `ExpandChevron` trên `PotsScreen` / `PotCard`, ghi chú nền active tab hơi vuông cho Phase 9).
  - Các mục Pending của Phase 1 (`BottomSheetModal` bàn phím/Back/busy trên các màn hình Phase 5–7, regression toàn app ở Phase 9).

---

## 8. Checklist Nghiệm Thu Nhanh Trên Samsung Galaxy S23 FE

```powershell
cd d:\code\AI\LANG\apps\mobile
npx expo start --dev-client
```

1. **Mở & Đối chiếu giao diện (chụp screenshot 1 — đang ghi âm):**
   - Chạm vùng Mic / `"Ghi bữa ăn"` trên `CaptureBar` Forest Green → `VoiceRecordingSheet` mở mượt, tiêu đề `"Đang ghi bữa ăn..."`, đồng hồ `0:00` chỉ chạy khi micro thực sự bắt đầu thu.
   - Nói thử (to, nhỏ, rồi im lặng 2 giây) → kiểm tra 25 thanh waveform phản ứng theo giọng nói thật và phẳng dịu khi im lặng.
   - Kiểm tra cành lá góc trên phải và dải phong cảnh làng quê đáy Sheet giữ tỷ lệ tự nhiên, không che nút `"Hoặc nhập bằng văn bản"`.
2. **Hủy & Ghi lại:**
   - Bấm nút `✕` bên trái (hoặc chạm nền tối / bấm Back Android) → Sheet đóng sạch, không gửi AI.
   - Ghi thật nhanh `< 0,5s` rồi bấm `■` → báo đoạn ghi quá ngắn + hiện nút **"Ghi lại"** (bấm **"Ghi lại"** mở ghi mới mượt mà).
3. **Dừng & Gửi sang `ConfirmationCard` (chụp screenshot 2 — trạng thái xử lý hoặc kết quả trên `ConfirmationCard`):**
   - Nói một bữa ăn thực tế (vd *"trưa nay ăn 2 bát cơm với 2 lạng ức gà luộc"*) → bấm nút `■` bên phải → hiện `"Đang xử lý bản ghi..."` (khóa đóng nhầm trong lúc chờ) → Sheet tự đóng và mở `ConfirmationCard` với bản chép lời + món đã bóc tách (chưa tự lưu).
4. **Chuyển sang nhập văn bản & Bảo toàn draft:**
   - Gõ sẵn vài chữ nháp ở `CaptureBar`, thu gọn lại → mở ghi âm → trong lúc đang ghi chạm `"Hoặc nhập bằng văn bản"` → xác nhận hộp thoại hỏi bỏ bản ghi → bấm **"Bỏ & nhập chữ"** → mở ô nhập văn bản với đoạn nháp vẫn còn nguyên.
5. **Ngoại tuyến & Đưa app xuống nền:**
   - Trong lúc đang ghi, bấm Home đưa app xuống nền rồi mở lại → xác nhận ghi âm đã dừng an toàn với thông báo rõ ràng, không tự ghi lại.
   - Bật chế độ máy bay, ghi 2 giây rồi bấm `■` → xác nhận báo lỗi và mở khóa Sheet để bấm **"Ghi lại"**, chuyển nhập chữ hoặc đóng bình thường.

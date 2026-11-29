# LẠNG — Chuẩn Giao diện UX/UI (v1 Design System)

> Tài liệu chuẩn giao diện cho toàn bộ các mốc phát triển từ **M2 → M7** trên Samsung S23 FE (Android).
> Mọi màn hình mới (**M3 Giọng nói**, **M4 Nồi**, **M5 Ảnh nhãn**, **M6 Tủ đồ**, **M7 Outbox**) phải tuân thủ hệ thống này và dùng lại token từ `apps/mobile/src/theme/tokens.ts`.

## 1. 5 Nguyên tắc Bất biến về UX/UI
1. **Nhìn là hiểu trong 1.5 giây:** mỗi màn hình chỉ có 1 điểm nhấn chính (Hero Metric hoặc hành động chính); mắt đi theo trục `Số chính → Chi tiết màu sắc → Hành động`.
2. **Ít chữ — Không viết đoạn văn giải thích:** cấm đoạn mô tả dài 2–3 dòng trong thẻ hoặc màn hình chính. Mỗi nhãn tối đa 2–4 từ.
3. **Hiển thị phân tầng (Progressive Disclosure):** mặc định hiển thị gọn 1–2 dòng mỗi mục; chạm vào mới mở rộng (Accordion) hoặc mở Bottom Sheet chỉnh sâu.
4. **Vùng ngón cái (Thumb-First):** thanh nhập liệu (`CaptureBar`), nút micro nhấn giữ (M3), nút chụp ảnh (M5/M6) và nút xác nhận chính luôn neo ở 1/3 dưới màn hình.
5. **Tiếng Việt đời thường, 0 thuật ngữ nội bộ:** không lộ `BMR`, `TDEE`, `Mifflin-St Jeor`, `VN FCT`, `USDA`, `M3/M5`, tên model AI lên giao diện chính.

## 2. Design Tokens (`apps/mobile/src/theme/tokens.ts`)
- **Bảng màu *Warm Clean Organic*:**
  - Nền chính (`canvas`): `#F5F6F3` · Thẻ (`surface`): `#FFFFFF` · Viền mảnh (`border`): `#E8ECE6`
  - Chữ chính (`ink`): `#111827` · Chữ phụ (`inkMuted`): `#6B7280` · Chữ mờ (`inkSubtle`): `#9CA3AF`
  - Thương hiệu (`brand`): `#16A34A` · Đậm (`brandDark`): `#15803D` · Nhạt (`brandSoft`): `#ECFDF5`
- **Màu Macro cố định toàn app:**
  - **Đạm (P):** `#2563EB` / nền `#EFF6FF`
  - **Tinh bột (C):** `#D97706` / nền `#FEF3C7`
  - **Béo (F):** `#E11D48` / nền `#FFF1F2`
- **Trạng thái nhẹ nhàng (Tonal):**
  - `AI ước tính` / cảnh báo nhẹ: `#D97706` / nền `#FFFBEB` (không dùng đỏ gắt gây áp lực)
  - Vượt nhẹ kcal: `#EA580C` · Xóa / lỗi: `#DC2626` / nền `#FEF2F2`
- **Typography & Lưới:**
  - Mọi số kcal, gram, macro bắt buộc dùng `TABULAR_NUMS` (`fontVariant: ['tabular-nums']`).
  - Lưới 8pt, bo góc `hero: 24`, `card: 16`, `control: 12`, `pill: 999`; vùng chạm tối thiểu `44 × 44px`.

## 3. Quy ước Kỹ thuật Mobile (Không build lại APK)
- **Thuần React Native (`View` / `Text` / `StyleSheet`):** không cài thêm thư viện chứa native code (`react-native-screens`, `react-native-svg`, icon font native...). Biểu tượng dùng hình học vẽ bằng `View` thuần hoặc ký tự tối giản.
- **Bàn phím Android edge-to-edge:** mọi màn hình/Bottom Sheet có ô nhập chữ đều dùng hook `useKeyboardHeight()` (`apps/mobile/src/lib/useKeyboardHeight.ts`); tự ẩn Bottom Tab Bar khi `keyboardHeight > 0`.
- **Điều hướng:** thuần React state + Bottom Tab Bar trong `apps/mobile/App.tsx`.
  - M2: `Hôm nay` | `Hồ sơ`
  - M4: `Hôm nay` | `Nồi` | `Hồ sơ`
  - M6: `Hôm nay` | `Nồi` | `Tủ đồ` | `Hồ sơ`

## 4. Quy ước Mở rộng cho M3–M7
- **M3 (Giọng nói):** gắn nút Micro **bấm 1 lần để nói, bấm lần nữa (■) để dừng & gửi** ngay trong khung `CaptureBar` neo đáy (kèm đồng hồ đếm & nút Hủy).
- **M4 (Nồi):** thẻ Nồi theo chuẩn gọn 2 dòng (`Tên nồi · còn ~2/3` | `Tổng kcal`), chạm mở Bottom Sheet chọn nhanh tỷ lệ (`1/2`, `1/3`, `1/4`, hoặc gram chín); dòng *Dầu ăn gợi ý* trên `ConfirmationCard` có nút xóa/sửa 1 chạm.
- **M5–M6 (Ảnh nhãn & Tủ đồ):** nút Camera gọn trong `CaptureBar`; `LabelConfirmCard` làm nổi bật 2 lựa chọn ngắn (`Trên 100g` | `Trên 1 khẩu phần`); `PantryScreen` dạng danh sách gọn chọn nhanh nguyên liệu để tạo Nồi.
- **M7 (Outbox):** banner 1 dòng trên đầu `HomeScreen` khi có mục `needs_review` (`Có 2 bữa chờ xác nhận ›`), chạm mở thẳng `ConfirmationCard`.

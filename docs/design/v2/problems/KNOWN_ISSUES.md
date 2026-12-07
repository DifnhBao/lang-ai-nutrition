# LẠNG — Known Issues & Technical Backlog

> **Phiên bản:** 1.0 · **Ngày lập:** 30/11/2026  
> **Nhánh phát hiện:** `feature/ui-ux-redesign-v2`  
> **Phạm vi tổng hợp:** Phase 0–4, đến thời điểm triển khai Phase 4 và nhận hai screenshot S23 FE ngày 30/11/2026.  
> **Mục đích:** Ghi nhận để xử lý ở nhánh/session riêng; không cấp quyền sửa nghiệp vụ hay kỹ thuật ngoài phạm vi UI/UX.

## 1. Quy tắc quản lý

- Chỉ sửa thiết kế, trình bày, tài nguyên, tương tác UI và phần tích hợp tối thiểu cần thiết để bảo toàn hành vi hiện có trên nhánh redesign.
- Lỗi logic, AI, dữ liệu, API, DB, native, tối ưu kiến trúc và yêu cầu nghiệp vụ mới: ghi nhận vào file này, không điều tra sâu, không tự sửa, không tự thêm alias, không chạy thử gây thay đổi dữ liệu.
- Nếu redesign trực tiếp tạo regression khiến chức năng cũ hỏng: báo cáo, ưu tiên khôi phục hành vi cũ với thay đổi tối thiểu; nếu cần sửa nghiệp vụ/backend hoặc vượt phạm vi thì dừng phần bị ảnh hưởng và xin quyết định riêng. Không dùng quy tắc scope lock để che giấu regression.
- Mỗi vấn đề có ID ổn định, nguồn bằng chứng, trạng thái và mức ưu tiên đề xuất. Không tự đánh dấu đã sửa chỉ vì test tự động PASS.
- Không ghi thông tin xác thực, audio, base64, dữ liệu người dùng không cần thiết hoặc log nhạy cảm.
- Các ca Device QA chưa chạy không phải lỗi đã xác nhận. Theo dõi riêng tại mục 5 và walkthrough của từng phase.

### Trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| OPEN | Đã quan sát lỗi; chưa xử lý |
| DEFERRED | Giới hạn hoặc nợ kỹ thuật đã biết; hoãn xử lý |
| FEATURE GAP | Tính năng chưa có; không mặc định là bug |
| NEEDS VERIFICATION | Cần xác minh trước khi kết luận có lỗi |
| RESOLVED | Có bằng chứng khắc phục và kiểm thử phù hợp |

Mức ưu tiên P1/P2/P3 là đề xuất sơ bộ để chủ dự án phân loại sau, không phải cam kết lịch xử lý. P1: ảnh hưởng đáng kể tính đúng đắn hoặc độ tin cậy; P2: ảnh hưởng chức năng/khả năng phục hồi; P3: cải tiến hoặc mở rộng khả năng.

## 2. Sổ vấn đề đang mở / hoãn

| ID | Nhóm | Vấn đề | Ưu tiên đề xuất | Trạng thái | Phát hiện |
|---|---|---|---|---|---|
| LANG-KI-001 | AI / Food Matching | Mì tôm bị nhận diện thành tôm thẻ tươi | P1 | OPEN | Phase 4 |
| LANG-KI-002 | API / Async | Timeout 45s không hủy fetch đang chạy | P2 | DEFERRED | Phase 4 |
| LANG-KI-003 | Nghiệp vụ | Chưa hỗ trợ sửa/xóa bữa đã lưu | P2 | FEATURE GAP | Phase 3 audit |
| LANG-KI-004 | Dữ liệu / Idempotency | Chống ghi trùng Ăn lại nhanh chỉ ở phía client | P2 | DEFERRED | Phase 3 |
| LANG-KI-005 | AI / Dữ liệu | Xúc xích dùng giá trị AI ước tính; ứng viên thay thế không phù hợp trong ca quan sát | P2 | NEEDS VERIFICATION | Phase 4 |
| LANG-KI-006 | Nghiệp vụ / STT | Chưa hỗ trợ transcript trực tiếp khi ghi âm | P3 | FEATURE GAP | Phase 4 |
| LANG-KI-007 | AI / Bóc tách nguyên liệu | Bỏ sót nguyên liệu được nhắc rõ trong món đã chế biến | P2 | OPEN — Deferred Technical Improvement | Nghiệm thu M7 + UI/UX V2 |
| LANG-KI-008 | Nghiệp vụ / Pot Portion Validation | Khẩu phần vượt lượng Nồi còn lại | P2 | OPEN — Deferred Technical Improvement | Khảo sát Phase 6 |

## 3. Chi tiết và tiêu chí xử lý riêng

### LANG-KI-001 — Mì tôm bị nhận diện thành tôm thẻ tươi

- **Bằng chứng:** Screenshot ConfirmationCard trên Samsung Galaxy S23 FE, 30/11/2026, khoảng 15:22; báo cáo kiểm thử Phase 4.
- **Đầu vào / transcript hiển thị:** “Nay ăn một gói mì tôm, hai quả trứng với lại một cái xúc xích.”
- **Kết quả thực tế:** Tôm thẻ tươi 75 g, 64 kcal; trứng gà luộc 120 g, 186 kcal; xúc xích 50 g, 130 kcal. Tổng hiển thị 380 kcal, đạm 35 g, tinh bột 4 g, béo 24 g.
- **Kỳ vọng:** Nhận diện mì tôm là mì ăn liền, không phải tôm tươi. Nếu thiếu dữ liệu phù hợp, dùng cơ chế ước tính/cảnh báo hoặc yêu cầu xác nhận theo nghiệp vụ phù hợp; không ánh xạ sang thực phẩm khác một cách không có căn cứ.
- **Ảnh hưởng:** Sai loại thực phẩm và có thể sai đáng kể tổng kcal/macro nếu người dùng xác nhận lưu.
- **Nguyên nhân:** Chưa xác định. Transcript hiển thị đúng cụm “mì tôm” trong ca này, nhưng chưa đủ chứng cứ để kết luận lỗi nằm ở AI parsing, alias, candidate retrieval, ranking, DB mapping hay UI binding. Chưa xác định có từ trước redesign hay không.
- **Đề xuất cho nhánh riêng:** Tái hiện bằng văn bản/giọng nói không commit bữa ăn; kiểm tra các tầng từ parse đến mapping; bổ sung regression cho mì tôm, mì gói, mì ăn liền, tôm tươi và các tên món phức hợp.
- **Tiêu chí đóng:** Kết quả không nhầm mì với tôm, dữ liệu dinh dưỡng được lấy/ước tính có căn cứ, các ca thực phẩm khác không bị regression.
- **Trạng thái:** OPEN. Không sửa trên nhánh UI.

### LANG-KI-002 — Timeout client không hủy request đang chạy

- **Nguồn:** `docs/design/v2/PHASE_4_WALKTHROUGH.md`, mục 3 và 7.
- **Hiện trạng theo báo cáo:** Sau 45 giây, controller vô hiệu hóa phiên, mở khóa giao diện và bỏ qua response muộn; `fetch` trong `api.ts` không được hủy bởi timeout này.
- **Rủi ro:** Request có thể tiếp tục chiếm tài nguyên hoặc được xử lý phía server sau khi UI đã báo lỗi; một lần ghi mới có thể phát sinh request mới khi request trước chưa kết thúc. Chưa có bằng chứng thực tế về request trùng hay chi phí phát sinh.
- **Đề xuất cho nhánh riêng:** Rà soát timeout/cancellation từ client đến server, khả năng abort, idempotency và cách xử lý response muộn. Hủy fetch phía client không mặc nhiên bảo đảm server dừng xử lý.
- **Tiêu chí đóng:** Hành vi timeout/cancellation được xác định và kiểm thử; UI phục hồi; kết quả muộn không ảnh hưởng phiên mới; không phát sinh tác dụng phụ ngoài thiết kế.
- **Trạng thái:** DEFERRED. Không sửa API/controller ngoài phạm vi UI trong đợt redesign.

### LANG-KI-003 — Chưa hỗ trợ sửa hoặc xóa bữa ăn đã lưu

- **Nguồn:** Phase 3 Implementation Plan và `PHASE_3_WALKTHROUGH.md`, mục 1.3.
- **Hiện trạng theo audit:** Nhật ký hỗ trợ Accordion xem chi tiết; sửa/xóa món chỉ diễn ra trong ConfirmationCard trước khi lưu. Chưa có API/RPC sửa hoặc xóa bữa đã commit theo khảo sát.
- **Ảnh hưởng:** Người dùng chưa có luồng sửa sai sau lưu trong phạm vi chức năng được khảo sát.
- **Phân loại:** Khoảng trống tính năng, không khẳng định là lỗi so với yêu cầu sản phẩm hiện hành.
- **Đề xuất cho nhánh riêng:** Xác định yêu cầu sửa/xóa, quyền truy cập, đồng bộ tổng dinh dưỡng và tác động đến bữa lấy từ Nồi; thiết kế mutation và kiểm thử sau khi được phê duyệt.
- **Tiêu chí đóng:** Nếu được duyệt là tính năng, sửa/xóa cập nhật dữ liệu nhất quán và xử lý đúng tác động tới Nồi; có kiểm thử nghiệp vụ.
- **Trạng thái:** FEATURE GAP. Không thêm nút giả trong UI.

### LANG-KI-004 — Chống ghi trùng Ăn lại nhanh chỉ ở client

- **Nguồn:** `PHASE_3_WALKTHROUGH.md`, mục 1.3 (QuickRepeatList).
- **Hiện trạng theo báo cáo:** `quickLogLockRef` và disabled state chặn double-tap ở client; mỗi lần gọi `commit_meal` tạo `p_client_id` mới.
- **Rủi ro:** Khóa UI không bảo đảm chống trùng end-to-end khi retry, request có kết quả không rõ hoặc nhiều client. Chưa quan sát bữa bị ghi trùng.
- **Đề xuất cho nhánh riêng:** Rà soát idempotency key theo một thao tác logic, retry và ràng buộc server/DB; phân biệt ghi lại có chủ đích với gửi trùng.
- **Tiêu chí đóng:** Gửi lại cùng thao tác không tạo bữa trùng; thao tác mới có chủ đích vẫn hoạt động; có test bất đồng bộ phù hợp.
- **Trạng thái:** DEFERRED. Giữ khóa UI hiện có.

### LANG-KI-005 — AI ước tính và gợi ý thay thế xúc xích

- **Bằng chứng:** Cùng screenshot với LANG-KI-001.
- **Hiện trạng:** Xúc xích được đánh dấu AI ước tính, 50 g, 130 kcal. Khi mở phần sửa, UI hiển thị các ứng viên bánh mì trắng Việt Nam, thịt ba chỉ chín và ức gà luộc.
- **Vấn đề cần xác minh:** Các ứng viên nhìn thấy không tương đương rõ ràng với xúc xích. Chưa biết chúng là gợi ý theo tìm kiếm tên, dinh dưỡng, mặc định hay một cơ chế khác. Không đủ dữ liệu để khẳng định giá trị 130 kcal hoặc việc AI ước tính là sai.
- **Đề xuất cho nhánh riêng:** Đối chiếu dữ liệu thực phẩm, nguồn ước tính, mục tiêu của candidate ranking và các trường hợp thiếu thực phẩm trong DB.
- **Tiêu chí đóng:** Hành vi đề xuất và mức độ tin cậy phù hợp với nghiệp vụ; không khiến người dùng hiểu ứng viên không tương đương là khớp chính xác.
- **Trạng thái:** NEEDS VERIFICATION. Phase 5 chỉ redesign cách trình bày dữ liệu và trạng thái AI ước tính hiện có.

### LANG-KI-006 — Chưa hỗ trợ streaming transcript

- **Nguồn:** `PHASE_4_WALKTHROUGH.md`, mục 5, quyết định D12.
- **Hiện trạng theo báo cáo:** Backend xử lý một lần sau khi dừng ghi âm; không có streaming STT trong khi đang ghi. Transcript xuất hiện tại ConfirmationCard sau xử lý, như screenshot ngày 30/11.
- **Phân loại:** Khác biệt có chủ đích so với mockup, không phải lỗi. UI hiển thị hướng dẫn trong lúc ghi thay vì tạo transcript giả.
- **Đề xuất cho nhánh riêng:** Chỉ xem xét streaming STT nếu chủ dự án muốn mở rộng sản phẩm; đánh giá độ trễ, chi phí, quyền riêng tư và kiến trúc.
- **Tiêu chí đóng:** Nếu được duyệt, transcript thực được hiển thị đúng theo tiến trình; không làm hỏng luồng ghi âm hiện tại.
- **Trạng thái:** FEATURE GAP. Không triển khai trong redesign.

### LANG-KI-007 — Bỏ sót nguyên liệu được nhắc rõ trong món đã chế biến

- **Ca thực tế:** A1 trên Samsung Galaxy S23 FE tại checkpoint tích hợp `ce9a760`. Câu nói và transcript ghi nhận “Ăn cơm với cá nục kho cà chua”.
- **Quan sát:** Confirmation hiển thị cơm trắng 180 g, 234 kcal và cá nục chín 150 g, 234 kcal. Tổng 468 kcal. Cà chua không xuất hiện thành dòng riêng.
- **Kỳ vọng:** Giữ được cà chua đã nêu trong câu. Khi thiếu định lượng, xử lý độ không chắc chắn hoặc hỏi người dùng xác nhận theo luồng hiện có. Khối lượng cụ thể của cà chua chưa được biết.
- **Bằng chứng:** 40 fixture qua `/parse` giả lập và 27 test liên quan đạt trong phiên điều tra riêng. M7 `d084fc2` và bản tích hợp `ce9a760` giữ mọi item đã có trong phản hồi, kể cả dòng phân rã hoặc chưa khớp DB. Cả hai cho cùng hai dòng quan sát khi fixture chỉ có cơm và một item cho cả cụm món cá.
- **Nguyên nhân tiềm ẩn:** AI có thể gộp cụm tên món vào một item. Phân rã có thể không chạy nếu `is_composite_dish` thiếu hoặc bằng `false`, hoặc điểm khớp của món khiến backend giữ một dòng. Matching theo từng `raw_name` có thể ánh xạ cả cụm sang cá nục chín mà không sinh dòng cà chua. Thiếu JSON phản hồi gốc nên chưa xác minh nguyên nhân của lượt gọi thật. Chưa có bằng chứng hồi quy do tích hợp.
- **Ảnh hưởng:** Kết quả có thể thiếu một phần dinh dưỡng của bữa ăn nếu người dùng xác nhận draft. Mức chênh lệch của ca thực tế chưa định lượng.
- **Hướng cải tiến:** Bảo toàn nguyên liệu được nhắc rõ, phân biệt nguyên liệu đơn với món nhiều nguyên liệu và kiểm tra ca thiếu định lượng. Bổ sung eval cho nhiều kiểu món Việt. Kiểm tra món ghép đã khớp để tránh tính trùng, và tránh tự thêm nguyên liệu hay gia vị thiếu căn cứ.
- **Trạng thái:** **OPEN — Deferred Technical Improvement.** Chủ dự án chấp nhận bản tích hợp với hạn chế này. [Hồ sơ nghiệm thu](../M7_UI_V2_INTEGRATION_REPORT.md#nghiệm-thu-trên-samsung-galaxy-s23-fe)

### LANG-KI-008 — Khẩu phần vượt lượng Nồi còn lại

- **Nhóm:** Nghiệp vụ / Pot Portion Validation.
- **Bằng chứng:** Quan sát qua mã nguồn và [báo cáo Phase 6](../PHASE_6_WALKTHROUGH.md#ma-trận-bảo-toàn-chức-năng).
- **Hiện trạng:** Khẩu phần được chọn có thể vượt `remainingFraction`. Theo khảo sát, `calcPotPortionNutrition` và `commit_meal` hiện chưa ngăn đầy đủ trường hợp này.
- **Ảnh hưởng:** Tỷ lệ đã ăn có thể vượt 100%, làm sai lệch việc theo dõi phần Nồi còn lại.
- **Giới hạn bằng chứng:** Chưa có bằng chứng đây là regression do Phase 6 hoặc ca này đã được kiểm thử trực tiếp trên điện thoại.
- **Hướng xử lý:** Xác định quy tắc nghiệp vụ cho khẩu phần vượt phần còn lại, kiểm tra dữ liệu đầu vào, xử lý thao tác đồng thời và bổ sung regression test trước khi thay đổi.
- **Ưu tiên đề xuất:** P2.
- **Trạng thái:** **OPEN — Deferred Technical Improvement.**

## 4. Các vấn đề đã giải thích / đã xử lý (không mở lại mặc định)

| ID | Hiện tượng | Kết luận hiện tại |
|---|---|---|
| LANG-HIST-001 | Tổng ngày 2.175 kcal nhưng cộng số hiển thị hai bữa thành 2.176 kcal; macro lệch ±1 g | Phase 3 Final Refinement giải thích do làm tròn độc lập từ số thập phân gốc. Theo báo cáo, không phải lỗi công thức. Chưa đối chiếu độc lập từng bản ghi DB; không ép tổng khớp bằng số đã làm tròn. |
| LANG-HIST-002 | Món thịt ba chỉ kho trứng vịt hiển thị bát trống | Lỗi mapping hình minh họa đã sửa trong Phase 3; screenshot sau refinement cho thấy hình nồi đúng. Đây là lỗi trình bày, không phải lỗi nhận diện dinh dưỡng. |
| LANG-HIST-003 | Hình nguyên liệu sống có thể bị dùng cho món chín, hoặc món phức hợp nhận hình nguyên liệu đơn | Resolver hiển thị đã được gia cố và test theo báo cáo Phase 3. Không suy rộng thành lỗi AI Food Matching đã được xử lý. |
| LANG-HIST-004 | Bánh răng nổi màu xám che một phần giao diện | Báo cáo Phase 3 xác định không phải nút Home do app render; nguồn chính xác của overlay bên ngoài chưa xác minh. Không sửa UI vì overlay này. |

## 5. Device QA và giới hạn chưa xác minh — không phải bug đã xác nhận

Duy trì checklist gốc trong các walkthrough. Các mục dưới đây là nhắc việc, không thay thế báo cáo QA.

| Nguồn | Hạng mục còn cần kiểm chứng |
|---|---|
| Phase 1 | BottomSheetModal: bàn phím, Back, busy lock; regression chung; kiểm tra trực quan các tinh chỉnh cuối chưa có bằng chứng |
| Phase 3 | Macro chi tiết; Ăn lại nhanh/double-tap; draft và bàn phím; Camera M5; offline/NetInfo; điều hướng; ExpandChevron ở Nồi |
| Phase 4 | Native metering khi nói nhỏ/to/im lặng, độ mượt và độ nhạy thực; permission dialog/denial; tự dừng 30s; Hủy/Back/backdrop; chuyển nhập văn bản và draft; background/unmount; mất mạng/timeout; cleanup và response muộn; Reduce Motion; regression modal dùng chung |

Hai screenshot Phase 4 chứng minh VoiceRecordingSheet và đồng hồ/waveform được hiển thị, cùng kết quả ConfirmationCard ở ca quan sát. Chúng không chứng minh waveform phản ứng theo âm thanh thực, toàn bộ lifecycle hoặc mọi ca regression đã đạt.

Các mục thuộc UI tiếp tục được kiểm tra trong phase tương ứng. Nếu kiểm thử phát hiện lỗi kỹ thuật/nghiệp vụ, tạo ID mới tại mục 2–3. Không tự thực hiện điều tra/sửa ngoài phạm vi.

## 6. Các hạng mục thuộc UI — không chuyển nhầm sang backlog kỹ thuật

- Phase 4: nhãn Hủy/Dừng & gửi, kích thước và vị trí phong cảnh đáy, hình thức waveform nếu có cơ sở kiểm chứng; giữ nguyên metering và recorder lifecycle.
- Phase 3/9: nền active tab hơi vuông; kiểm tra bố cục responsive và accessibility.
- Phase 2C/2D.2: 40 minh họa còn lại và mở rộng registry/resolver trình bày. Độ phủ 5 Exact / 3 Representative / 72 Safe Fallback trên 80 dòng dữ liệu theo Phase 3 là giới hạn asset hiện tại, không phải lỗi DB hay AI.
- Phase 5–9: redesign ConfirmationCard, Nồi, Cá nhân, màn hình hỗ trợ và Visual QA theo kế hoạch. Không thêm chức năng chưa có chỉ để giống mockup.

## 7. Mẫu ghi nhận vấn đề mới

```markdown
### LANG-KI-NNN — [Tên vấn đề]
- Phase / ngày phát hiện:
- Nhóm: AI / Nghiệp vụ / Dữ liệu / API / Native / Technical debt / Khác
- Bằng chứng (screenshot, walkthrough, bước tái hiện không nhạy cảm):
- Kết quả thực tế:
- Kết quả kỳ vọng:
- Ảnh hưởng:
- Nguyên nhân: Chưa xác định / Đã xác minh kèm bằng chứng
- Có phải regression do redesign không: Có / Không / Chưa rõ
- Ưu tiên đề xuất: P1 / P2 / P3
- Trạng thái: OPEN / DEFERRED / FEATURE GAP / NEEDS VERIFICATION
- Đề xuất xử lý riêng (không thực thi trên nhánh UI):
- Tiêu chí đóng:
```

## 8. Nguồn và giới hạn tổng hợp

- Nội dung trao đổi, báo cáo Antigravity Phase 0–4 và screenshot người dùng cung cấp trong quá trình redesign.
- `docs/design/v2/PHASE_1_WALKTHROUGH.md` (nội dung đã được cung cấp trong trao đổi).
- `docs/design/v2/PHASE_3_WALKTHROUGH.md`, đặc biệt mục 1.3, 4.1, 5–6.
- `docs/design/v2/PHASE_4_WALKTHROUGH.md`, đặc biệt mục 2–3, 5, 7–8.
- Không truy cập workspace Antigravity cục bộ hoặc chạy lại source/tests trong đợt lập ghi chú này. Các kết luận từ audit được ghi theo báo cáo, không phải xác minh độc lập. Danh sách chỉ bao gồm các vấn đề có căn cứ trong thông tin hiện có, không tuyên bố bao quát toàn bộ lỗi của app.

## 9. Nhật ký cập nhật

| Ngày | Phiên bản | Nội dung |
|---|---|---|
| 30/11/2026 | 1.0 | Khởi tạo backlog riêng từ Phase 0–4; tách 6 mục mở/hoãn/cần xác minh, 4 ghi nhận lịch sử, Device QA và công việc UI. |
| 07/12/2026 | 1.1 | Ghi nhận LANG-KI-007 theo nghiệm thu tích hợp M7 + UI/UX V2. |
| 07/12/2026 | 1.2 | Ghi nhận LANG-KI-008 theo khảo sát mã nguồn Phase 6. |

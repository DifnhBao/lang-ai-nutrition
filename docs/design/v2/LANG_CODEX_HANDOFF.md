# LẠNG — Bàn giao Antigravity → Codex (Revision 2)

> **07/12/2026.** Đã tích hợp Product v1.0 M1–M7 vào UI/UX V2 ở workspace LANG. Chủ dự án đã nghiệm thu bản `ce9a760` trên Galaxy S23 FE với Known Issue LANG-KI-007 về bóc tách nguyên liệu. [Hồ sơ nghiệm thu tích hợp](M7_UI_V2_INTEGRATION_REPORT.md)

> **Cập nhật tiến độ 06/12/2026.** Phase 5 — **CLOSED — Owner Accepted**. Chủ dự án đã xác nhận V01–V03 và nghiệm thu giao diện trên Samsung Galaxy S23 FE. [Hồ sơ nghiệm thu Phase 5](PHASE_5_WALKTHROUGH.md#12-nghiệm-thu-và-đóng-phase-5) ghi kết quả bản cuối. Các mốc trong Revision 2 bên dưới mô tả thời điểm bàn giao.

**Ngày lập/cập nhật:** 07/12/2026 | **Phạm vi:** hoàn thiện UI/UX Redesign V2, sau đó tích hợp với baseline kỹ thuật v1 đã hoàn thành.
**Repository:** https://github.com/DifnhBao/lang-ai-nutrition.git

## 1. Nhiệm vụ của Codex và nguồn thông tin chuẩn

Bạn là coding agent tiếp quản công việc đang dang dở của Antigravity. Không khởi tạo lại dự án, không viết lại app, không lập lại audit toàn hệ thống. Đọc AGENTS.md và các tài liệu hiện hữu, đối chiếu với mã nguồn, Git và trạng thái thực tế trên máy trước khi thực thi. Bản bàn giao này bổ sung lịch sử quyết định của chủ dự án, không thay thế code hoặc contract thực tế. Khi tài liệu cũ và code khác nhau, báo cáo khác biệt có ảnh hưởng đến phạm vi; không tự suy diễn chức năng hoặc quyền hạn.

Mục tiêu cuối cùng: một bản LẠNG hoàn chỉnh vừa giữ toàn bộ tính năng kỹ thuật v1 M1–M7, vừa có UI/UX V2 đồng nhất, chạy tốt trên Samsung Galaxy S23 FE. Chủ dự án xác nhận phần kỹ thuật đã hoàn thiện, hiện không cần sửa hay nâng cấp thêm. Tập trung hiệu quả, không kéo dài quy trình, không làm lại các phase đã nghiệm thu; chỉ yêu cầu quyết định khi có xung đột thực sự hoặc cần quyền tích hợp/phát hành.

## 2. Workspace, Git và an toàn dữ liệu

| Workspace Windows | Nhánh | Vai trò |
|---|---|---|
| D:\code\AI\LANG | feature/ui-ux-redesign-v2 | Workspace local chính để Codex tiếp tục UI/UX |
| D:\code\AI\LANG-main | main | Baseline kỹ thuật v1; chỉ đọc để đối chiếu, không sửa |

Hai thư mục là Git Worktree của cùng repository theo thiết lập trước đây. Chúng có working tree riêng nhưng chia sẻ Git refs/history. Không xóa thư mục, không clone đè, không checkout main trong LANG, không ép checkout một nhánh đang được worktree khác sử dụng. Không reset, clean, restore, stash, rebase, force-push hoặc ghi đè thay đổi người dùng. Không tự merge/cherry-pick/commit/push nếu chưa được chủ dự án cho phép. Khi chạy trên Codex cloud, đường dẫn Windows không tồn tại; phải dùng đúng repo/branch và chỉ bắt đầu khi Phase 5 đã được lưu đầy đủ từ local.

### Snapshot GitHub kiểm tra ngày 06/12/2026

- `main`: `d084fc2b268b807f69e8e54fdad259b99393bcbe` — feat(m7): complete step 7B eval pipeline, v1 benchmark summary, and README.
- `feature/ui-ux-redesign-v2`: `8ede3af5bf1548b0d80de9fbb19954268819f37e` — feat(mobile): complete Phase 2D.2 extended illustration integration (checkpoint theo lịch sử làm việc).
- Merge base: `ac860bd938af4eb9d1d2e716f343eeafcd336486` — M5.
- Feature có 2 commit riêng và thiếu 4 commit main tính từ merge base. Không phải bằng chứng commit nhầm.
- Main sau M5: `25079b9` M6.6A Pantry RPC/receipt parse/eval; `d186d89` M6.6B receipt OCR UI/PantryScreen/18 thực phẩm; `d95d87b` M7.7A SQLite outbox/reminders/opt-in eval; `d084fc2` M7.7B eval/benchmark/README.
- GitHub không có `docs/design/v2/PHASE_5_WALKTHROUGH.md` trên feature tại thời điểm kiểm tra (404); danh sách thư mục design/v2 cũng không có file này. Vì vậy KHÔNG giả định Phase 5 đã push. Thành quả Phase 5 có thể đang là tracked/untracked changes trong LANG local. Không dùng remote để ghi đè local.
- Liên kết so sánh: https://github.com/DifnhBao/lang-ai-nutrition/compare/main...feature/ui-ux-redesign-v2
- Main README: https://github.com/DifnhBao/lang-ai-nutrition/blob/main/README.md
- Roadmap kỹ thuật: https://github.com/DifnhBao/lang-ai-nutrition/blob/main/docs/ROADMAP.md

### Kiểm tra lần đầu (chỉ đọc, có thể fetch để cập nhật remote-tracking refs)

```powershell
Set-Location D:\code\AI\LANG
Get-Location
git rev-parse --show-toplevel
git remote -v
git branch --show-current
git status --short --branch
git worktree list
git log -5 --oneline
git diff --stat
git diff --cached --stat
git ls-files --others --exclude-standard
git -C D:\code\AI\LANG-main status --short --branch
git -C D:\code\AI\LANG-main log -3 --oneline
git fetch origin
git rev-list --left-right --count origin/main...origin/feature/ui-ux-redesign-v2
git log --left-right --oneline origin/main...origin/feature/ui-ux-redesign-v2
```

Đối chiếu đủ 8 file Phase 5 liệt kê ở mục 5, cả tracked lẫn untracked. Kiểm tra V01–V03 đã được thực hiện hay chưa; prompt tinh chỉnh đã soạn nhưng chưa có bằng chứng chạy xong. Nếu đã có thay đổi, tiếp quản và bảo toàn; không áp lại một cách máy móc. Nếu thiếu các file Phase 5, dừng sửa code và báo cáo phương án khôi phục từ local/backup; không dựng lại ngay từ checkpoint remote. Không in giá trị `.env`, token, key, dữ liệu cá nhân hoặc upload lên GitHub.

## 3. Bối cảnh sản phẩm và khóa kỹ thuật

LẠNG — AI ghi dinh dưỡng bữa ăn Việt theo Chợ → Nồi → Bát. Tầm nhìn phục vụ người Việt theo dõi dinh dưỡng với mục tiêu tăng/giữ/giảm cân và ăn uống lành mạnh. Nhóm lõi ưu tiên v1 là người tập gym tự đi chợ, nấu theo mẻ; không giới hạn toàn bộ sản phẩm vào tăng cân. Expo React Native/TypeScript, Supabase Postgres/RLS/Edge Functions Deno, Gemini multimodal, Zod contracts, Python ingest/eval. UI hiển thị tiếng Việt. Thương hiệu viết **LẠNG**, không phải LẶNG. North Star: ghi bữa ăn nhanh, giảm số lần chỉnh sửa.

Main README và docs/ROADMAP.md xác nhận v1 M1–M7 đã hoàn thành (theo hồ sơ dự án); chủ dự án xác nhận đóng băng kỹ thuật. Những tính năng phải bảo toàn khi tích hợp gồm:
- Text/voice/photo parse; AI soạn sẵn, người dùng xác nhận, không tự lưu.
- Meal, cook, eat_from_pot, purchase/receipt, label OCR, món riêng, quick repeat.
- Nutrition deterministic, edible_ratio, cooked_yield_factor, nguồn và confidence; ngoại lệ label và ai_estimate có cờ rõ ràng.
- Hybrid search tiếng Việt, alias học từ hóa đơn, Pantry Boost, DB kỹ thuật hiện có 98 thực phẩm (khác baseline 80 của UI).
- PantryScreen, ReceiptConfirmCard, LabelConfirmCard, CameraCaptureModal; receipt OCR và tự học alias.
- SQLite outbox offline, needs_review, idempotency, worker, PendingDraftsBanner, meal reminders, opt-in eval upload; không tự lưu, không upload media nếu chưa opt-in.
- Shared contract canonical ở packages/shared/src; generated copies ở apps/mobile/src/shared và supabase/functions/_shared/contracts không sửa tay.

UI Scope Lock: không cải tiến backend, DB, migrations, API/RPC, AI prompt, matching/ranking, nutrition, schema, business validation, audio nghiệp vụ, Python eval, dependencies native, hoặc xử lý KNOWN_ISSUES.md nếu không được giao riêng. Khi tích hợp main, giữ nguyên các thay đổi kỹ thuật đã có, không xem việc đưa code main sang nhánh tích hợp là cơ hội refactor. Không deploy Supabase, chạy db push, seed DB, upload eval, gửi dữ liệu thật hoặc đổi secrets trong quá trình QA tự động. Không dùng service-role key ở app. Không làm mất tính năng vì mockup không thể hiện nó.

## 4. Design System và lịch sử nghiệm thu

Các dòng về Phase 5A–5D ghi lại tiến độ tại thời điểm bàn giao. Checkpoint Phase 5 đã đóng và được chủ dự án nghiệm thu là `02ac1f4`.

Phong cách **Vietnamese Organic × Premium Lifestyle — Warm Editorial Watercolor**. Nền sáng ấm, khoảng trắng, phân cấp rõ, ít chữ thừa, thumb-first. Palette: Warm Ivory #F7F5EE, Forest Green #214E39, Soft Sage #DCE8D2, Fresh Lime #C6E58A, Natural Sand #E9CBA7, Deep Ink #263D2E. Dùng tokens.ts/typography.ts/formatters.ts hiện có, màu semantic P/C/F hiện hành; không thay toàn cục nếu không cần.

| Hạng mục | Trạng thái tại bàn giao |
|---|---|
| Phase 0 Audit & Design Analysis | Đã hoàn thành |
| Phase 1 Design System V2 | Đã nghiệm thu phạm vi đã kiểm tra |
| Phase 2A Inventory; 2B 8 style anchors | Hoàn thành |
| Phase 2C 50 hình minh họa P1 | Đã nghiệm thu |
| Phase 2D.1 Core Asset Integration | Đã nghiệm thu |
| Phase 3 Home | Đã nghiệm thu |
| Phase 4 Voice Recording | Đã nghiệm thu |
| UI Performance & Motion Polish | Độ mượt thực tế đã được chủ dự án chấp nhận; benchmark chuyên sâu còn Pending nếu chưa đo |
| Phase 2D.2 Extended Asset Integration | Đã nghiệm thu, commit/push 8ede3af |
| Phase 5A Audit & plan | Hoàn thành theo báo cáo Antigravity |
| Phase 5B–5C Implementation & automated QA | Hoàn thành theo báo cáo; 71/71 test, Metro PASS; cần đối chiếu local |
| Phase 5C Device QA | Chủ dự án xác nhận các test đạt yêu cầu; ảnh chụp giao diện đã được chấp nhận |
| Phase 5C Final refinement V01–V03 | Chờ kiểm tra trạng thái và thực hiện phần còn thiếu |
| Phase 5D Closure | Chờ retest V01–V03 và chủ dự án xác nhận; chưa đóng/commit theo bằng chứng hiện có |
| Phase 6 Pots | Chưa bắt đầu theo lịch sử bàn giao |
| Phase 7 Profile | Chưa bắt đầu |
| Phase 8 Pantry | Chưa bắt đầu; cần cập nhật phạm vi UI theo M6 đã có thật |
| Phase 9 Final QA & integration acceptance | Chưa bắt đầu |

Tổng 10/15 hạng mục lớn đã đóng theo cách đếm trước đây (66,7%, không phải khối lượng). Không quay lại các phase đã đóng chỉ vì thay coding agent.

### Tài liệu phải đọc theo nhiệm vụ (xác định đường dẫn thực tế)

- AGENTS.md; docs/PRD.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/UI_UX_SYSTEM.md. Nếu trên nhánh cũ đường dẫn khác, tìm đúng file.
- docs/design/v2/VISUAL_SPEC.md, ASSET_MANIFEST.md, PHASE_0_AUDIT_AND_IMPLEMENTATION_PLAN.md.
- PHASE_1_WALKTHROUGH.md, PHASE_2B_REPORT_AND_2C_PLAN.md, PHASE_2D1_WALKTHROUGH.md, PHASE_2D2_WALKTHROUGH.md, PHASE_3_WALKTHROUGH.md, PHASE_4_WALKTHROUGH.md, UI_PERFORMANCE_AND_MOTION_REPORT.md, problems/KNOWN_ISSUES.md (chỉ đọc).
- PHASE_5_WALKTHROUGH.md nếu có ở local; implementation_plan.md của Antigravity có thể nằm ngoài repo và không cần thiết nếu đã có code/walkthrough; không giả định Codex truy cập được brain/session Antigravity.
- Ba mockup thật trong docs/design/v2: `reference-01-core-experience.png` (Home/Voice/Confirmation), `reference-02-pots-pantry.png` (Pots/Pantry), `reference-03-profile-supporting.png` (Profile). Đọc trực tiếp ảnh khi triển khai tương ứng; Visual Spec chốt D02–D04 và các khác biệt có chủ đích.
- apps/mobile/assets/illustrations/ATTRIBUTION.md và docs/design/v2/VNLOGOS_MIT_LICENSE.md.

### Illustration System khóa sau Phase 2D.2

58 ảnh màu nước (8 P0 + 50 P1), 24 PNG UI/Brand nội bộ, 82 PNG runtime, 54 AvailableIllustrationId, 82 static require(), ~4.25 MB. 40 ảnh bổ sung 256×256 RGBA 32-bit lossless khi encode PNG (resize không bảo toàn mọi pixel nguồn). Baseline 80 thực phẩm: 40 Exact / 33 Representative / 7 Intentional Safe Fallback, không suy rộng sang 98 thực phẩm của main. D10 giữ lossless; D11 ưu tiên trung thực sống/chín; D12 IDs fallback_protein_group, fallback_carb_group, fallback_pot_clay. 7 intentional fallback gồm tôm thẻ tươi, cá basa chín, cá hồi áp chảo, cá nục chín, cá diêu hồng chín, cá chim chín, đậu phụ chiên. Cánh gà nướng dùng ảnh gà chín Representative; tôm luộc Exact. Composite Dish Guard và phân biệt dấu tiếng Việt phải giữ. Không tạo thêm ảnh, không tải từ mạng, không thêm P2/M6 (24 tài nguyên hoãn), không dùng vnlogos Pro. Giữ SHA-256 58 ảnh nguồn + 82 runtime. Nếu mapping 18 thực phẩm main mới thiếu ảnh, fallback an toàn; chỉ mở rộng UI mapping khi có yêu cầu thực tế và đúng phạm vi được duyệt.

### Motion / hiệu năng

Dùng BottomSheetModal V2, React.memo có chọn lọc, stable image source, fadeDuration={0} cho local Android, Native Driver transform/opacity, Reduce Motion, không preload hàng loạt, không thêm native dependencies. Touch target ≥44×44dp, hỗ trợ 360–430dp, font scaling, keyboard và safe area. Không tuyên bố 60 FPS/RAM nếu chưa đo. Không mở lại performance optimization Home/Voice khi chưa có lỗi thực tế.

## 5. Phase 5 — Hồ sơ lịch sử của giai đoạn tiếp quản

### Các file Antigravity đã báo cáo triển khai (kiểm tra local)

- Sửa `apps/mobile/src/components/ConfirmationCard.tsx`, `apps/mobile/src/screens/HomeScreen.tsx`, `apps/mobile/src/screens/DesignSystemPreviewScreen.tsx`.
- Tạo `apps/mobile/src/lib/confirmationPresentation.ts`, `apps/mobile/src/components/ConfirmationItemRow.tsx`, `apps/mobile/src/components/ConfirmationNutritionSummary.tsx`, `apps/mobile/tests/confirmationV2.test.mjs`, `docs/design/v2/PHASE_5_WALKTHROUGH.md`.
- Baseline trước Phase 5: 8ede3af. Báo cáo Antigravity: 27 shared + 34 mobile baseline + 10 mới = 71/71 PASS, sync:check/typecheck PASS, Metro Android export PASS (859 modules, 82 PNG assets), 58+82 SHA-256 nguyên vẹn. Đây là kết quả lịch sử, không phải test vừa chạy lại bằng Codex.
- DEV Prototype Mục 10 dùng chính ConfirmationCard production với 10 fixture cục bộ (không gọi API/DB): bữa thường, danh sách dài, AI estimate, dầu, phân rã, ăn từ Nồi, nấu Nồi, skeleton, empty, save error/busy. Chủ dự án xác nhận kiểm thử đạt yêu cầu; không tự đánh dấu các bài đo chuyên sâu chưa có bằng chứng.

### D15–D18 đã chốt, không đề xuất lại

- D15: Footer có CTA chính theo intent và Chỉnh chi tiết/Thu gọn chi tiết, mở/đóng tất cả hoặc từng dòng, giữ auto-expand ai_estimate/low_confidence; ẩn nút phụ khi bàn phím mở.
- D16: Tổng kcal lấy totals.kcal hiện hành. Các thanh macro thể hiện tỷ trọng năng lượng 4–4–9 trên tổng năng lượng quy đổi từ macro, có nhãn Tỷ trọng năng lượng; không là mục tiêu ngày, không thay đổi dinh dưỡng; xử lý 0/invalid.
- D17: lỗi lưu đúng phiên (confirmSaveError/saveError) hiện trong sticky footer của sheet; giữ draft, retry chủ động, không tự retry, không thay RPC/idempotency.
- D18: Quick stepper ±50g thông thường, ±5g dầu, tỷ lệ Nồi ±5 điểm % hoặc gram chín ±50g theo logic thật; giữ min/max hiện hành, chip phân số, decimal-pad. Responsive, không bấm nhầm mở dòng, ≥44dp.
- Bottom sheet 88%, transcript thật, hình 48–52dp, thẻ tổng dinh dưỡng, CTA Forest Green. Giữ botanical_sprig, stepper pill, header, sticky footer và inline details đã được chủ dự án chấp nhận.
- Bảo toàn meal/cook/eat_from_pot, candidate, state, gram, dầu, questions, low confidence, AI estimate, phân rã, +Món riêng, xóa, validation, busy lock, duplicate submit guard, modal lifecycle Voice/Text/Camera, keyboard focus, snapshot khi đóng. Không tạo tính năng chưa có trong baseline cũ. Khi tích hợp main, nút **Đưa vào bộ eval** đã là tính năng thật M7, phải giữ (khác audit Phase 5A cũ).

### Công việc đầu tiên được phép thực hiện: V01–V03 (chỉ phần chưa xong)

**V01 – Macro từng món bị cắt chữ.** Ảnh thật S23 FE cho thấy `Đạm 10g · TB 102g · Bé...` ở Cơm trắng. Tận dụng toàn chiều ngang food row (có thể dưới stepper), wrap nếu cần, không giảm font/touch target hoặc tăng chiều cao quá mức. Giữ đủ 3 giá trị thật; không tính lại macro.

**V02 – Số lượng thực phẩm.** Nhãn nhỏ `Thực phẩm — 4 món` trước danh sách, dùng dữ liệu thực và cập nhật khi xóa/chuyển phiên; cook có thể dùng `Nguyên liệu`. Định nghĩa số lượng dựa trên nhóm hiển thị thực tế, không đếm trùng nhóm phân rã và con; không hardcode hoặc hiển thị khi skeleton/empty. Không thêm card lớn.

**V03 – Ảnh sống/chín đồng nhất.** Antigravity đã tái hiện `display_name="Ức gà luộc"` + `state=raw` nhưng resolver vẫn trả ảnh gà chín vì từ khóa luộc. Sửa tối thiểu ở lớp presentation Confirmation, ưu tiên state rõ ràng khi có nhóm/cặp ảnh đáng tin cậy; nếu không có ảnh phù hợp dùng fallback an toàn. Không sửa display_name, state, nutrition, payload, confirmation.ts, registry/resolver toàn cục, source data. Không xóa modifier bằng regex rộng làm hỏng món ghép/đóng gói/Nồi. Giữ D11 và Composite Dish Guard. Kiểm thử ức gà phi lê, ức gà luộc raw, ba chỉ chín→raw, rau muống luộc→raw, cá hồi áp chảo, cơm trắng/gạo tẻ, Nồi, món ghép, AI estimate, sản phẩm đóng gói. Nếu không thể xử lý trong phạm vi trình bày, báo blocker cụ thể. Chuyển test ghi nhận lỗi cũ thành regression test cho hành vi mới của Confirmation; giữ test resolver toàn cục.

Sau chỉnh: chạy test mục 8, cập nhật PHASE_5_WALKTHROUGH.md đúng bằng chứng, trình báo cáo ngắn và hướng dẫn retest chỉ V01–V03 + regression liên quan. Dừng ở `Final Refinement Complete, Pending Owner Final Acceptance`. Không tự đóng Phase 5, commit, push hay bắt đầu tích hợp khi chưa được xác nhận. Nếu V01–V03 đã hoàn thành, không sửa lại, chỉ xác minh và trình retest/closure.

## 6. Hồ sơ phương án hợp nhất kỹ thuật và UI/UX (đề xuất, chưa cấp quyền merge)

Nên tích hợp baseline main M7 **sau khi Phase 5 được nghiệm thu và tạo checkpoint, trước khi triển khai Pots/Profile/Pantry**. Vì main đã hoàn thành, không còn lợi ích khi tiếp tục xây toàn bộ UI trên baseline M5 rồi xử lý xung đột dồn cuối. Đặc biệt Phase 8 không còn chỉ là readiness: M6 đã có PantryScreen và receipt flow thật.

Chỉ lập báo cáo so sánh ngắn trong lần tiếp quản; không merge ngay. Sau checkpoint Phase 5, xin phép tạo nhánh/worktree tích hợp tạm hoặc merge main vào feature có kiểm soát với checkpoint bảo toàn cả hai đầu. Ưu tiên merge commit trên nhánh tích hợp tạm để không viết lại lịch sử hoặc sửa trực tiếp main; không tạo thư mục thứ ba cho đến khi được phép. Xác minh refs thực tế trước mỗi thao tác. Chủ dự án quyết định nhánh làm việc cuối và thời điểm merge main.

GitHub compare đã xác nhận 3 file thay đổi chung trên hai nhánh kể từ M5: `apps/mobile/App.tsx`, `apps/mobile/src/components/CaptureBar.tsx`, `apps/mobile/src/screens/HomeScreen.tsx`. Sau Phase 5 local, `ConfirmationCard.tsx` cũng là điểm giao nhau rõ ràng. Các rủi ro khác là phụ thuộc giữa các màn, outbox và shared contracts. Không mặc định đó là toàn bộ merge conflicts; phải xác định bằng Git thực tế.

Khi tích hợp (sau phê duyệt):
- Đọc diff hai phía từ merge base, bảo toàn UI V2 và mọi hành vi M6/M7, không chọn ours/theirs hàng loạt. Giữ App tabs gồm Tủ đồ thật, keyboard/voice lifecycle, camera receipt/label, pending drafts, offline review, opt-in eval, notifications, profile settings.
- Giữ nguyên packages/shared, generated sync, supabase, tools, dataset 98 thực phẩm và báo cáo benchmark theo main; không dùng 80 dòng cũ ghi đè. Điều chỉnh test/UI mapping nếu cần theo baseline mới, không giảm test để PASS; giữ 80-case lịch sử và kiểm tra 18 mục mới phù hợp dữ liệu thực tế (fallback an toàn).
- Kiểm tra `git diff` với main trong các vùng kỹ thuật khóa; chứng minh không làm mất code nghiệp vụ hoặc dữ liệu. Không triển khai backend hoặc thay đổi cấu hình Supabase.
- Chạy toàn bộ test thực tế của cả hai phía, typecheck, Metro, kiểm thử S23 FE luồng Home/Voice/Confirmation/label/receipt/Pantry/outbox/profile/opt-in/reminders theo phạm vi có thể kiểm chứng, fixture trước; phân biệt test thực với mô phỏng. Không tự gửi dữ liệu thật.
- Sau đó mới tiếp tục UI ở nhánh đã tích hợp và được chủ dự án phê duyệt. Không phát hành/merge main tự động; cần nghiệm thu cuối.

## 7. Backlog UI/UX còn lại

Tiếp tục từ bản đã nghiệm thu `ce9a760` trên feature. Thứ tự còn lại là Phase 6 Nồi của tôi, Phase 7 Cá nhân, Phase 8 Tủ đồ và Phase 9 Final Visual QA & Release Readiness.

### Phase 6 — Nồi của tôi (Ref 02, Visual Spec §4.4)
Đọc PotsScreen/PotCard và các luồng thật; giữ dữ liệu/tính toán Nồi, hành động Ăn từ nồi này, Cân chín, Đã hết, tạo/chỉnh và các trạng thái thực tế có trong code. Thẻ Nồi ảnh 58–60dp, tên + phương pháp nấu, phần còn lại và kcal/phần nếu có planned_servings, thanh tiến độ 8dp + pill %, action gọn. Không bịa khẩu phần, thời gian hay nút. Dùng ảnh 5 món Nồi + fallback_pot_clay; kiểm tra danh sách dài, empty, loading, error, các modal và keyboard. Không thay đổi RPC.

### Phase 7 — Cá nhân (Ref 03, D04, Visual Spec §4.5)
Avatar mặc định 56dp, tên/email thật; thẻ chỉ số cơ thể (cân nặng/chiều cao/BMI, thiếu dữ liệu hiển thị —, không nhãn chẩn đoán); mục tiêu kcal/ngày & 3 macro từ dữ liệu thật, không mô phỏng tăng 3.5kg; khẩu phần quen thuộc bát cơm/dầu, vận động, hướng mục tiêu, kiểm tra kết nối, đăng xuất. Bảo toàn cài đặt nhắc bữa ăn và các chức năng M7 nếu có. Không sửa logic profile/nutrition hay tạo tính năng mới.

### Phase 8 — Tủ đồ/Pantry (Ref 02/03, cập nhật theo M6)
Tài liệu cũ nói Pantry Readiness vì nhánh UI chưa có M6. Baseline đã hợp nhất có PantryScreen và ReceiptConfirmCard thật. Phase 8 sẽ áp dụng V2 cho giao diện hiện có: danh sách nguyên liệu và các trạng thái/luồng receipt → xác nhận → Tủ đồ → Nồi theo code hiện có, ảnh nguyên liệu 44–48dp, fallback đúng, giữ mọi thao tác hiện có. Rà soát Camera/LabelConfirmCard/ReceiptConfirmCard/PendingDraftsBanner về tính nhất quán V2; nếu cần chỉnh UI hỗ trợ, đề xuất thay đổi tối thiểu và phạm vi cụ thể. Không phát minh tồn kho định lượng, hạn dùng hoặc trừ tồn kho (PRD v1 không cho). Không thêm logo/tài nguyên P2/M6 tự động. Không thay đổi học alias, RPC hoặc OCR.

### Phase 9 — Final Visual QA & Release Readiness
So sánh với 3 mockup và Visual Spec, kiểm thử mọi luồng thật còn liên quan; đánh giá UI consistency, safe area, keyboard/back, font scaling, long list, loading/error/empty/busy, offline review, motion. Kiểm tra ảnh SHA, tests, Metro, scope, tài liệu/attribution, không regress M1–M7. Kiểm tra production/preview build theo điều kiện có sẵn; nếu cần build EAS/deploy xin phép trước. Không tuyên bố hết Pending QA hoặc đo FPS khi chưa có bằng chứng. Chuẩn bị release checklist và phương án PR/merge vào main, chỉ merge/push theo phê duyệt. Không xóa worktree cũ cho đến khi nghiệm thu và backup đầy đủ.

### Cách làm các phase tiếp theo
Đọc mockup + code liên quan, lập kế hoạch ngắn và tự thực hiện trong phạm vi đã giao, không audit dài dòng. Mỗi phase báo cáo thay đổi, test, giới hạn, hướng dẫn kiểm thử nhanh trên điện thoại; chủ dự án nghiệm thu trước checkpoint. Không cần vòng phê duyệt riêng cho từng chi tiết nhỏ nếu không thay đổi nghiệp vụ/phạm vi, nhưng vẫn giữ quyền phê duyệt cho tích hợp Git và phát hành. Có thể gộp planning/implementation/automated QA trong một lượt khi đã được giao phase; không tự đánh dấu Owner Accepted.

## 8. Kiểm thử và môi trường

- Đọc package.json ở root và apps/mobile để dùng đúng scripts/lockfiles; AGENTS.md dùng npm, **không giả định npm workspaces**. Không tự nâng Expo hoặc native packages. Nếu thiếu dependencies, cài theo lockfile tương ứng (`npm ci` nơi có lockfile phù hợp), không cài expo phiên bản mới tùy tiện. Kiểm tra `.env` có tồn tại mà không in giá trị; không ghi đè config đã có. Worktree không tự sao chép file ignored. Không commit `.env`, media eval hoặc node_modules.
- Từ root: `npm run sync:check`, `npm run typecheck`, `npm run test:shared`. Chạy các mobile test thực tế: designSystemV2, illustrationSystem, homeRedesign, voiceRecordingV2, bottomSheetMotion, confirmationV2 (`apps/mobile/tests/*.test.mjs` theo runner dự án); sau hợp nhất thêm toàn bộ test mới M6/M7. Không dùng lệnh sync ghi file tùy tiện khi sync:check lỗi; xác định nguyên nhân trước.
- Từ apps/mobile: `npx expo export --platform android --clear` (kiểm tra output/exit status, đủ asset; output không commit). Không chạy deploy/backend.
- So sánh SHA-256 của 58 nguồn và 82 runtime trước/sau. Kiểm tra git status/diff, bảo toàn mọi thay đổi ngoài phạm vi. Báo cáo lệnh, số test, lỗi và giới hạn trung thực, không skip test.
- Chạy dev client ở đúng thư mục `D:\code\AI\LANG\apps\mobile`: `npx expo start --dev-client --clear`. Dừng Metro của LANG-main trước hoặc dùng cổng riêng và kết nối đúng bundler. Chưa cần build APK nếu native config tương thích. Nếu Supabase chưa cấu hình, kiểm tra `.env` và Expo env loading, không sửa code nghiệp vụ. Hai workspace dùng chung Supabase nếu cùng URL: tránh ghi test vào DB thật nếu chưa được chủ dự án cho phép.
- QA local Prototype: Cá nhân → Kiểm tra kết nối → Prototype UI V2 → Mục 10 (Confirmation); Mục 9 là Phase 2D.2. Dùng fixture không API/DB. S23 FE là thiết bị nghiệm thu chính, chủ dự án trực tiếp xác nhận.

## 9. Báo cáo đầu tiên Codex cần trả

Sau khi xác minh local và thực hiện đúng phần V01–V03 còn thiếu, trả ngắn gọn:
1. Workspace/branch/HEAD, status local, refs remote; Phase 5 có được bảo toàn không, V01–V03 trước/sau.
2. File thay đổi; tests/Metro/SHA-256; blocker nếu có; không đánh dấu test chưa thực hiện là PASS.
3. 3 thao tác retest trên S23 FE.
4. Đề xuất checkpoint Phase 5 sau nghiệm thu, không tự commit/push.
5. Tóm tắt khác biệt M5 ↔ M7 và kế hoạch hợp nhất an toàn (chưa thực thi merge).

**Trạng thái cuối mong muốn của lượt đầu:** Phase 5 — Final Refinement Complete, Pending Owner Final Acceptance (hoặc báo blocker có bằng chứng nếu thiếu dữ liệu). Chủ dự án sẽ xác nhận retest, cho phép đóng/commit/push, sau đó phê duyệt tích hợp và chuyển Phase 6–9. Không bắt đầu lại dự án hoặc triển khai tất cả phase một lần chưa qua các mốc nghiệm thu.


## 10. Bổ sung từ lịch sử quyết định sản phẩm Gemini (Revision 2 — 06/12/2026)

Nguồn lịch sử: bản xuất `Khơi Nguồn Ý Tưởng AI.md` (128 tin nhắn, hơn 7.200 dòng), gồm brainstorm, các nhật ký quyết định, thiết kế kỹ thuật và báo cáo M1–M7. Chỉ các kết luận đã chốt hoặc báo cáo triển khai mới được dùng làm bối cảnh; các đề xuất sơ khai (NutriViet AI, PWA/FastAPI, barcode, adaptive TDEE...) không phải yêu cầu hiện hành. Không cần nhập toàn bộ transcript vào Codex; dùng PRD/ARCHITECTURE/ROADMAP/AGENTS, code thực tế, hồ sơ thiết kế và bản bàn giao này. Nếu có xung đột giữa lịch sử và trạng thái triển khai, xác minh từ repository và phạm vi hiện hành; không tự thực hiện các ý tưởng đã hoãn.

### 10.1 Tầm nhìn và trải nghiệm đã chốt

- LẠNG: 1 lạng = 100g, gắn với văn hóa đi chợ Việt và chuẩn định lượng dinh dưỡng trên 100g. Định vị: “Nói một câu, xong một bữa — tính đúng theo cách người Việt đi chợ và nấu ăn.”
- Mục tiêu sản phẩm không giới hạn vào bulking: tăng/giữ/giảm cân, ăn uống lành mạnh. Nhóm lõi v1 là người tập gym tự đi chợ nấu ăn. Mục tiêu linh hoạt, Mifflin-St Jeor và ghi đè thủ công theo contract hiện hành. Không tự bổ sung adaptive TDEE.
- North Star: thời gian ghi bữa ăn mục tiêu dưới 10 giây và tỷ lệ bữa/món được xác nhận không cần sửa. Đây là định hướng sản phẩm, không phải kết quả benchmark đã đạt hay SLA bắt buộc.
- Một điểm nhập liệu, nhiều loại đầu vào và intent; AI bóc tách → tra DB/tính trước → thẻ xác nhận → người dùng lưu. Hóa đơn/tem cân nhập nguyên liệu lẻ vào Tủ đồ, không ghi thành bữa ăn hoặc tự tạo Nồi. Nồi là mẻ nấu thực sự; ăn từ Nồi theo phần/suất, hoặc gram nếu đã cân tổng chín.
- Tủ đồ v1 là danh sách nguyên liệu đã khớp, phục vụ ưu tiên tìm kiếm và chọn nhanh; KHÔNG quản lý tồn kho định lượng/trừ kho. Sống/chín được suy theo ngữ cảnh và người dùng có thể chỉnh. Không tự đoán gram từ ảnh thiếu căn cứ. Bảo toàn cảnh báo AI ước tính, nguồn, độ tin cậy, câu hỏi và xác nhận số đọc từ nhãn; không tự lưu.
- UI phải thuận tiện thao tác thường ngày, dễ dùng một tay, không tăng số bước chỉ để đẹp. Dùng dữ liệu thật; mockup không phải đặc tả cho tính năng mới.

### 10.2 Phân biệt phiên bản sản phẩm và UI

- Kỹ thuật v1 (M1–M7): đã hoàn thành theo xác nhận chủ dự án và hồ sơ M7. Baseline kỹ thuật hiện có 98 thực phẩm, không ép mở rộng lên 200–300 trong UI work.
- UI/UX Redesign V2: là thay đổi giao diện trên nền v1, KHÔNG phải sản phẩm v2.
- v1.5 hoãn: ảnh đồ chợ không tem, web quản lý/báo cáo, tự hiệu chỉnh mục tiêu theo cân nặng. Web không phải deliverable của Phase 9.
- v2 hoãn: nhận diện món đã nấu từ ảnh, chụp kèm nói, tồn kho/trừ kho, gợi ý món bù macro từ Tủ đồ. Không mở rộng phạm vi sang các tính năng khác từng brainstorm (barcode database tự xây, social, chatbot coach, wearable, tính tiền đi chợ, offline sync hai chiều, tự train model, đa ngôn ngữ).
- Chủ dự án đã quyết định dừng cải tiến kỹ thuật sau v1 để hoàn tất redesign. Sau Phase 9 mới xem xét sản phẩm tiếp theo nếu được giao riêng. Không tự gắn tag v1.1.0 hay công bố release.

### 10.3 Bốn ràng buộc kỹ thuật K1–K4 cần bảo toàn lúc hợp nhất

- K1: Không npm workspace/symlink theo kiến trúc đã chốt. Canonical TS/Zod ở `packages/shared/src`, script `scripts/sync-shared.mjs` sinh hai bản sao cho mobile và Deno. Không sửa generated contracts bằng tay.
- K2: Android Expo/EAS development build, native modules v1 đã cài từ M1; ưu tiên giữ APK đang chạy nếu tương thích. Không tự cài native module mới hoặc đổi Expo SDK.
- K3: Hybrid Search = pg_trgm + pgvector/HNSW cosine + Reciprocal Rank Fusion; giữ đồng nhất embedding model/dimension giữa ingest và truy vấn. Python chỉ phục vụ công cụ dữ liệu/eval, backend hiện hành là Supabase Edge Functions, không phải FastAPI.
- K4: SQLite One-Way Outbox + idempotency; không sync hai chiều. Giữ pending/review, khóa submit, offline enqueue, xử lý retry và chống trùng đúng contract M7. Không tự thay đổi cơ chế worker khi redesign.
- Privacy: mặc định không giữ media gốc trên server; opt-in eval theo lựa chọn rõ ràng của người dùng, giữ private media/RLS. Không tự tải media, secrets hoặc dữ liệu thử nghiệm cá nhân lên GitHub. Transcript lịch sử có trao đổi về sự cố secret trong Git, nên không đưa bản thô vào repo/agent context không cần thiết; không in hoặc sao chép giá trị bí mật. Không tự đổi model/API/provider hay thông số môi trường dựa trên đề xuất lịch sử.

### 10.4 Bằng chứng lịch sử M7 để bảo toàn (không phải test mới Codex)

Theo báo cáo cuối M7 trong transcript (khoảng dòng 6540–6588): `sync:check` 7 file đồng bộ qua 2 đích, `test:shared` 36/36, typecheck 0 lỗi, `deno check` parse/match PASS, Python unittest 19/19. Nhánh UI Phase 5 trước merge báo cáo 27 shared + 44 mobile = 71 tests PASS. Sau hợp nhất, xác định toàn bộ suite thực tế và bảo toàn test hai phía, không áp đặt 71 làm tổng cuối hoặc cộng cơ học số test.

Benchmark v1 lịch sử: 54 truy vấn trên 98 thực phẩm; trgm_only Top-1 96,3%, Recall@3 96,3%; hybrid Top-1 94,4%, Recall@3 98,2%, không kết quả rỗng; cả hai MRR 0,9630. Bộ parse text 8 mẫu: Intent/State Acc 100%, Item F1 0,8780, Gram MAE 4,95%. Chỉ 1 mẫu ảnh nhãn thật; bộ audio/label/receipt có fixture khung nhưng chưa đủ media cục bộ. Telemetry 76 lượt gọi AI, 11 bữa ghi, 10/11 không cần sửa (8/9 riêng bữa AI). Không suy rộng các chỉ số thành độ chính xác toàn hệ thống; không chạy lại benchmark tốn API chỉ để đóng UI phase. Đọc README và `tools/eval/reports/v1_summary.md` trên main để lấy số liệu chuẩn khi cần. Tag `v1.0.0` được nhắc là đã chốt trong lịch sử, nhưng cần xác minh ref/tag thực tế, không tạo lại hoặc ghi đè tag.

### 10.5 Tình trạng trước phiên Codex đầu tiên

Chủ dự án xác nhận chưa chạy prompt Codex và chưa thực hiện thao tác mới sau khi nhận hồ sơ bàn giao. Kiểm tra trạng thái local thay vì giả định V01–V03 đã xong. Project Codex local `LANG_UI` trỏ tới `D:\code\AI\LANG`, không cần thêm LANG-main. Có thể đối chiếu main bằng Git refs; nếu quyền đọc worktree bên kia bị hạn chế, dùng `git show`/`git diff` từ LANG hoặc báo giới hạn, không mở rộng quyền ghi.

Giữ trình tự: bảo toàn Phase 5 local → hoàn thành V01–V03 → retest/owner acceptance → checkpoint Phase 5 → hợp nhất main M7 theo phê duyệt → regression → cân nhắc gỡ worktree LANG-main sau khi kiểm kê dữ liệu ignored/config local và backup → Phase 6–9 → nghiệm thu cuối. Không gộp thư mục bằng copy đè, không gỡ worktree trước khi xác minh an toàn. Không tự chuyển sang main, không viết lại lịch sử. Hồ sơ này bổ sung chi tiết bối cảnh, KHÔNG mở rộng quyền thực thi lượt đầu.

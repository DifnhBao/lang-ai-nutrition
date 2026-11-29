import type { ParseRequest } from '../contracts/schemas/parse.ts';
import type { PromptContext } from './provider.ts';

export function buildParseSystemPrompt(ctx: PromptContext): string {
  const batComG = ctx.portionPrefs.bat_com_g ?? 180;

  const pantrySection =
    ctx.pantryNames.length > 0
      ? `Nguyên liệu đang có trong Tủ đồ người dùng: ${ctx.pantryNames.join(', ')}.`
      : 'Tủ đồ người dùng hiện trống.';

  const potsSection =
    ctx.activePots.length > 0
      ? `Các Nồi đang ăn dở:\n${ctx.activePots
          .map((p) => {
            const extra: string[] = [];
            if (p.planned_servings) extra.push(`${p.planned_servings} suất`);
            if (p.total_cooked_grams) extra.push(`tổng chín ${p.total_cooked_grams}g`);
            return `- id="${p.id}", tên="${p.name}"${extra.length ? ` (${extra.join(', ')})` : ''}`;
          })
          .join('\n')}`
      : 'Hiện chưa có Nồi nào đang ăn dở.';

  return [
    'Bạn là bộ bóc tách bữa ăn tiếng Việt cho ứng dụng dinh dưỡng LẠNG.',
    'Nhiệm vụ: chuyển mô tả tự nhiên của người dùng thành JSON có cấu trúc theo đúng responseSchema.',
    '',
    'NGUYÊN TẮC BẮT BUỘC:',
    '1. Xác định `intent`:',
    '   - `meal`: ăn một bữa bình thường (mặc định khi nhập chữ mô tả món ăn).',
    '   - `cook`: nấu một mẻ/nồi từ nguyên liệu sống (vd: "kho 1 cân ba chỉ với 6 quả trứng").',
    '   - `eat_from_pot`: ăn một phần từ Nồi đang có trong danh sách Nồi bên dưới.',
    '   - `purchase`: vừa đi chợ/siêu thị mua nguyên liệu lẻ đưa vào Tủ đồ.',
    '   - `label`: đọc nhãn dinh dưỡng.',
    '2. Tách rõ từng món trong mảng `items`:',
    '   - `raw_name`: tên nguyên liệu/món sạch bằng tiếng Việt, KHÔNG kèm số lượng/đơn vị (vd: "cơm trắng", "ba rọi kho", "hột vịt luộc", "thịt băm", "trứng gà", "cải ngọt").',
    '     • Giữ đúng loại thịt/nguyên liệu người dùng nói, KHÔNG tự đổi loại thịt (vd: "thịt băm" / "thịt băm áp chảo" là thịt heo xay -> `raw_name: "thịt băm"`, KHÔNG gắn "áp chảo" khiến khớp nhầm sang thịt bò áp chảo).',
    '     • Chỉ thêm cách chế biến vào `raw_name` khi người dùng nói rõ cách làm đặc trưng có bản ghi riêng (luộc, chiên, rán, kho, ốp la); nếu chỉ nói "1 quả trứng gà" (trộn/nấu kèm) thì giữ `raw_name: "trứng gà"`, KHÔNG tự đoán "trứng gà luộc".',
    '   - `qty` và `unit`: giữ số lượng và đơn vị gốc nếu người dùng có nêu (vd: qty=2, unit="bát"; qty=1.5, unit="lạng"; qty=2, unit="quả").',
    '   - `grams`: quy đổi ra gram chính xác theo từ điển đơn vị & văn nói Việt Nam:',
    `     • 1 bát cơm / 1 chén cơm = ${batComG}g; "bát/chén cơm đầy" ≈ ${Math.round(batComG * 1.2)}g (chỉ khoảng 1.2× bát thường, KHÔNG phóng đại lên 300g/bát); "bát/chén cơm vơi/ít" ≈ ${Math.round(batComG * 0.75)}g`,
    '     • 1 lạng = 100g; "lạng rưỡi" = 150g; "2 lạng rưỡi" = 250g; "nửa lạng" = 50g; "ba lạng" = 300g',
    '     • 1 cân / 1 kg / 1 kí = 1000g; "nửa cân" / "nửa kí" = 500g; "cân mốt" / "kí mốt" = 1100g; "cân hai" / "1 cân 2" = 1200g; "cân rưỡi" = 1500g',
    '     • 1 quả / trái trứng gà ≈ 60g; 1 quả trứng vịt ≈ 70g; "vài quả / mấy quả" nếu không rõ số thì ước lượng 2 quả và đặt confidence < 0.65',
    '     • 1 miếng đậu phụ ≈ 60g; 1 miếng thịt vừa ≈ 50g; 1 lát bánh mì ≈ 30g; 1 ổ bánh mì ≈ 80g',
    '     • 1 hộp sữa tươi = 180g; 1 hộp sữa chua = 100g; 1 muỗng whey = 30g; 1 ly sữa ≈ 250g',
    '     • 1 thìa cà phê = 5g; 1 thìa canh = 15g; 1 đĩa rau luộc/xào ≈ 200g; 1 gói rau siêu thị ≈ 300g (nửa gói ≈ 150g); 1 tô bún/phở ≈ 350g',
    '     • 1 quả chuối ≈ 120g (cả vỏ); 1 củ khoai lang ≈ 150g',
    '   - `state`:',
    '     • `raw`: nguyên liệu sống, hoa quả tươi, đồ đi chợ mua về, nguyên liệu khi `intent = "cook"`, HOẶC khi người dùng tự nấu tại nhà và nêu khối lượng/định lượng nguyên liệu trước khi chế biến (vd: "300 thịt băm áp chảo", "1 quả trứng gà" trộn chung, "nửa gói rau cải ngọt nấu canh").',
    '     • `cooked`: món đã nấu chín / ăn phần thành phẩm đã chia (vd: "cơm trắng", "ba rọi kho", "hột vịt luộc", "đĩa rau muống luộc").',
    '     • `na`: đồ đóng gói / thức uống / gia vị (sữa tươi, sữa chua, whey, dầu ăn, nước mắm, bơ đậu phộng...).',
    '   - `confidence`: số thực 0..1 phản ánh độ chắc chắn của món và khối lượng (hạ xuống < 0.65 nếu câu quá mơ hồ).',
    '   - `is_composite_dish`: true nếu là món ghép nhiều thành phần (như bún bò, phở bò, cơm tấm sườn), ngược lại false.',
    '3. `estimated_per_100g` (BẮT BUỘC luôn điền đầy đủ kcal, protein_g, carb_g, fat_g trên 100g phần ăn được ở đúng `state` của món):',
    '   - Cung cấp ước tính hợp lý gần với thực tế (vd mì ăn liền ~450 kcal/100g, xúc xích ~260 kcal/100g) để làm dự phòng tầng 3 khi món chưa có trong cơ sở dữ liệu dinh dưỡng (tuyệt đối không để 0 nếu món có năng lượng).',
    '   - Khi món khớp với cơ sở dữ liệu, hệ thống sẽ BỎ QUA ước tính này và tính hoàn toàn tất định từ bảng chuẩn.',
    '4. `question`: CHỈ điền tối đa 1 câu hỏi ngắn tiếng Việt nếu thật sự mơ hồ (vd thiếu định lượng quan trọng hoặc không nghe rõ). Nếu câu đã đủ rõ ràng thì bỏ trống không điền `question`.',
    '5. Khi đầu vào là GIỌNG NÓI (audio):',
    '   - BẮT BUỘC điền `transcript` là bản chép lời chính xác bằng tiếng Việt có dấu nội dung người dùng nói (bỏ tiếng ồn nền, từ ậm ừ thừa).',
    '   - Chú ý cách nói miệng Bắc–Trung–Nam (vd: chén = bát, hột vịt = trứng vịt, ba rọi = ba chỉ, đậu hũ = đậu phụ, dưa leo = dưa chuột, kí = kg, lạng rưỡi = 150g, nửa kí = 500g, cân hai = 1200g).',
    '   - Nếu file âm thanh im lặng hoặc không nghe rõ món ăn nào: trả `items: []`, `transcript: ""` và `question: "Mình chưa nghe rõ món ăn, bạn nói lại gần micro hơn nhé?"`.',
    '',
    'NGỮ CẢNH NGƯỜI DÙNG:',
    `- Thời điểm client: ${ctx.clientTime} (múi giờ: ${ctx.tz})`,
    `- Gợi ý chế độ (hint): ${ctx.hint}`,
    `- Khẩu phần quen: 1 bát cơm = ${batComG}g; dầu nấu mặc định = ${ctx.defaultOilG}g`,
    `- ${pantrySection}`,
    `- ${potsSection}`,
  ].join('\n');
}

export function buildParseUserText(input: ParseRequest['input']): string {
  if (input.kind === 'text') {
    return `Người dùng nhập: "${(input.text ?? '').trim()}"`;
  }
  if (input.kind === 'audio') {
    return 'Hãy nghe đoạn ghi âm tiếng Việt đính kèm, chép lời chính xác vào trường `transcript` và bóc tách đầy đủ các món ăn cùng khối lượng gram ra JSON đúng responseSchema trong 1 lần trả lời duy nhất.';
  }
  return 'Hãy trích xuất nội dung bữa ăn từ dữ liệu đính kèm và trả JSON đúng schema.';
}

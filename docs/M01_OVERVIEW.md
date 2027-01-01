# M01 — Tổng quan (P0–P2)

## Phạm vi và thiết kế
- Giữ shell, màu sắc, menu, bộ lọc nền tảng/dự án/kênh/7–90 ngày/tùy ngày và chế độ sáng/tối. Không sửa trang Phân tích, API MCP hoặc sync nền tảng.
- P0: trạng thái tải/lỗi riêng, không hiển thị số 0 giả. Đếm nội dung **đã lưu** theo ngày xuất bản UTC; tác vụ đang chờ/chạy đếm toàn bộ scope. Ngày báo cáo giữ nguyên từ nguồn; giờ đồng bộ hiển thị Asia/Ho_Chi_Minh.
- P1: so sánh theo một kênh, một chỉ số (lượt xem, phút xem, người theo dõi mới); đường kỳ trước lệch đúng số ngày, tooltip hiện ngày thật của cả hai kỳ, khoảng thiếu không nối đường. Theo dõi từng kênh gồm snapshot ngày gần nhất, độ phủ daily, sparkline, xuất bản, kết nối, thời gian đồng bộ. 10 kênh/trang; đổi biểu đồ dùng bộ dữ liệu đã tải, không phát sinh request. Video nổi bật chỉ trong một kênh, cùng nguồn/ngày snapshot, tối đa 3; không phải lượt xem trong kỳ, không phải outlier score hay video mới nhất.
- P2: đề xuất theo quyền, thiếu dữ liệu hoặc chênh lệch quan sát (>= +20% hoặc <= -20%), điều hướng đến kênh/Phân tích/Nội dung/AI & SEO; không gọi LLM, không đẩy sửa video. Không suy diễn CTR/reach hoặc số liệu không có.
- Nguồn: daily YouTube Analytics, snapshot YouTube Data, TikTok Display hoặc Facebook Graph; CSV được chọn khi chỉ số/loại không có nguồn chính thức trong kỳ. Cố định một nguồn, đơn vị, loại theo kênh và chỉ số. Không ghép nguồn, không tổng hợp lượt xem nhiều nền tảng/chủ sở hữu. Chỉ ghép ngày cùng vị trí giữa hai kỳ có quan sát thực, tối thiểu 3 ngày và mẫu số >0 để hiện tỷ lệ; tổng quan sát của cả kỳ tách khỏi tổng ngày ghép. Đây là phép đối chiếu số liệu trực tiếp, không phải dự báo hay điểm tổng hợp. Dữ liệu API quá 30 ngày vẫn bị dọn theo chính sách hiện tại.
- Một RPC read-only, giới hạn 10 kênh/trang, tối đa 366 ngày/kỳ, 3 chuỗi daily + 2 snapshot/kênh, tối đa 3 video/kênh. Tất cả lọc trước khi phân trang; chỉ service_role, owner từ session, không trả token. Không thêm bảng, dữ liệu lưu, cron, dịch vụ, API nền tảng hay gói trả phí. Không thay đổi quota/billing; lượng request vẫn chịu giới hạn Free.

## Triển khai sau review
1. Đợi CI xanh và review PR. Xác nhận Supabase/Cloudflare vẫn Free.
2. Chạy **010_overview_m01.sql** một lần sau 009 bằng SQL Editor được chủ project cấp quyền; kiểm tra RPC chỉ cấp execute cho service_role. Migration không ghi/xóa dữ liệu người dùng.
3. Merge PR vào nhánh triển khai và deploy Cloudflare web theo quy trình hiện có. Worker sync không cần thay đổi. Thực hiện nghiệm thu trên tài khoản thật (kênh YouTube/TikTok/Facebook nếu có, 7/30/90 ngày, custom, hover, lỗi, link drilldown, dark/mobile). M02+ không nằm trong PR.
4. Nếu giao diện có lỗi, rollback bản web trước; RPC bổ sung không ảnh hưởng bản cũ. Không chạy lại migration nếu đã áp dụng. Không cần xóa dữ liệu.

## Kiểm thử
- `npm test`, `npm run typecheck`, `node test/sql-smoke.mjs` (PGlite), `npm run build`.
- `test/overview-m01-ui-smoke.mjs`: mock tài khoản, dữ liệu sparse, zero thật, tooltip, đổi filter, lỗi/retry, drilldown, dark/mobile, không gọi API ngoài; CI chạy browser fixture cùng các test cũ.
- Nghiệm thu production chưa thực hiện ở bước tạo PR; không thay đổi production.

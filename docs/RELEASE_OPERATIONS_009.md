# Release P0–P2 — sau PR #22
## P0
- Migration 009 bổ sung RPC service-role-only commit_sync_step: khóa job và channel, kiểm tra attempt, lease 20 phút và ciphertext hiện tại. Token refresh, catalog/metrics và trạng thái job được ghi trong transaction riêng cho từng bước; không ghi đè sau reconnect. Cron backoff 24h khi hết lượt khôi phục; tiếp tục cursor của lần partial gần nhất trong đợt kế tiếp, tối đa 5 trang mỗi đợt.
- Reach: không tạo trùng trong ngày UTC nếu kết quả POST không chắc chắn; đọc mới nhất theo phạm vi file đã quét, báo khi giới hạn pagination; giữ zero và null khác nhau. Không tự chuyển đổi CTR hoặc cộng tỷ lệ khi chưa đối chiếu Studio.
## P1
- Tiến độ số trang của lượt đồng bộ gần nhất trên trang Kênh; không giả định phần trăm catalog. Quota TikTok/Facebook. Lỗi OAuth GitHub quay lại Sources với thông báo cố định; kiểm tra thư mục nguồn trước khi tạo; dọn state hết hạn.
## P2
- Báo cáo tuần thêm đánh giá chất lượng nguồn và độ phủ. Lịch 7/30/90 ngày chọn mục tiêu, KPI phù hợp nền tảng; không bịa số thiếu, không tự đăng video. Không thêm AI API trả phí.
## Gate triển khai
- SQL regression PGlite 0.6.4 gồm toàn bộ migration 001–009, lease/reconnect, cursor, quyền RPC. Unit và browser fixtures chạy CI.
- **Trước khi deploy Worker mới**: áp dụng đúng một lần migration 009 trong Supabase SQL Editor, kiểm tra hàm tồn tại và chỉ service_role có EXECUTE, không chạy lại 001–008. Migration tương thích Worker cũ. Nếu không xác minh được migration không deploy sync Worker mới.
- Cloudflare Workers Free, R2 tắt, không đổi billing. Deploy đúng nhánh feat/ytb-manager-v2-free sau khi CI thành công. Test thật: login, đọc GitHub public/private, filter YouTube Reach/report, thử một job hợp lệ khi hết cooldown, kiểm tra trạng thái và quota. Không tạo dữ liệu TEST hoặc xóa dữ liệu thật.
- Hạn chế còn lại: TikTok Production/Meta permissions và Reach đối chiếu Studio cần tài khoản/quyền thật; dữ liệu 30 ngày; thiết kế không cam kết 0 đồng nếu workload ngoài app sử dụng quota. Không có AI paid, không tự xuất bản, không dùng điểm xếp hạng giả.

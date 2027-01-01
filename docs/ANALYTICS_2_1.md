# YTB Manager 2.1 — ổn định và Analytics
Phạm vi: nhánh tính năng từ V2, không triển khai hoặc sửa database production trong PR.

## Trước khi triển khai
- Sau khi review và backup, chạy **chỉ migration 002_analytics.sql** trên database đã có 001. Với project mới chạy 001 rồi 002. Thử staging trước. Web và worker sync phải cùng phiên bản vì schema trạng thái job và RPC báo cáo thay đổi.
- Giữ LOCAL_MODE=false, ENABLE_R2=false, ENABLE_YOUTUBE_REVENUE=false trên cloud; không thay đổi billing hay khóa mã hóa.
- Trang /privacy và /terms là bản nháp thực tế dựa trên các chức năng hiện có. Chủ dự án cần duyệt nội dung, xác nhận POLICY_OPERATOR và POLICY_CONTACT_EMAIL; chỉ đặt POLICY_PUBLISHED=true sau khi duyệt. Không nộp bản nháp để xét duyệt TikTok/Meta.
- Kết nối và xóa kênh không tự thu hồi toàn bộ quyền OAuth tại provider: một grant có thể liên kết nhiều kênh. Hướng dẫn thu hồi trong /privacy; dùng trang quản lý quyền chính thức, sau đó xóa kết nối trong app. Không bịa thành công OAuth.

## Thay đổi
- Response PATCH kênh chỉ trả xác nhận; không trả ciphertext, owner hoặc row DB.
- /api/v2/overview sử dụng RPC report_overview với tối đa 4 chuỗi cùng đơn vị trên toàn bộ khoảng ngày; snapshot và daily tách riêng; hiển thị số chuỗi được chọn. Bảng metrics/contents dùng RPC report_rows: bộ lọc owner, platform/project/channel/from/to/source/kind/metric/search trước phân trang, 250 dòng/trang và hasMore chính xác. Export CSV tối đa 5.000 dòng mỗi lần; thông báo giới hạn, chống công thức từ text. Lọc ngày nội dung dựa trên published_at UTC (không hiển thị nội dung thiếu ngày).
- Lịch sử sync có pages_completed/failure_count riêng, partial khi nguồn báo cáo lỗi hoặc giới hạn trang, giữ cursor để tiếp tục. Retry khi bị giới hạn hoặc lỗi tạm thời; OAuth invalid_grant yêu cầu kết nối lại. Không coi "partial" là sync đầy đủ.
- Nghiên cứu: tìm kiếm trực tiếp trên website nền tảng và watchlist thủ công theo user, lưu ghi chú, đánh dấu ngày rà soát; CRUD riêng. Không scrape, không tự đồng bộ đối thủ hoặc chấm điểm API-derived trên cloud. /discover giữ local.
- CTR, impressions, reach, retention, doanh thu và breakdown hiển thị nếu đã có nguồn hợp lệ hoặc nhập CSV; chưa mở Reporting API, TikTok Business Insights hay quyền doanh thu mới.
- 90 ngày có thể hiển thị dữ liệu CSV hợp lệ nhưng metric API chỉ giữ theo thiết kế 30 ngày.

## Kiểm thử OAuth thật (chủ dự án thực hiện sau khi được phép triển khai)
Chủ dự án thông báo YouTube và TikTok Sandbox đã kết nối; Facebook để sau. Các bước dưới đây chưa được agent xác nhận bằng dữ liệu thật:
1. Đăng nhập tài khoản thử ở staging đã cấu hình OAuth đúng callback; kiểm tra trang policy draft, không công bố cho người ngoài.
2. YouTube: mở Kênh & dự án, chọn kênh được quyền; bấm Đồng bộ; chờ Cron tối đa khoảng 15 phút để xếp hàng, theo dõi job đến terminal. Đối chiếu cùng một kênh, ngày, nguồn với Studio. Kiểm tra view/followers snapshot và daily analytics riêng; không cần gửi token/raw dữ liệu.
3. TikTok Sandbox: dùng Sandbox target user đã được cấp quyền user.info.basic, user.info.stats, video.list; sync, kiểm tra profile/video snapshot và danh sách content; daily có thể chưa có, không thay bằng 0. Kiểm tra lỗi scope nếu partial/failed.
4. Tạo một mock/manual channel riêng để thử import 251+ metric, kiểm tra hai trang, lọc project/platform/kênh/ngày, biểu đồ không đổi khi chuyển trang. Thử resume với job partial có cursor, retry 429/5xx và invalid_grant bằng test.
5. Dùng hai tài khoản thử riêng; xác minh người A không xem/chỉnh được dữ liệu B. Không dùng dữ liệu thật của người khác. Kiểm tra PATCH response không có token_cipher.
6. Meta: chưa triển khai kiểm thử cho đến khi chủ dự án đăng ký app, secrets và quyền Page/Insights; không coi adapter mock là tích hợp thật.

## Kiểm thử local
`npm ci && npm test && npm run typecheck && npm run build && npm run build:cloud`.
SQL smoke test tùy chọn bằng PostgreSQL nhúng, không kết nối production:
```sh
npm install --no-save --package-lock=false @electric-sql/pglite
node test/sql-smoke.mjs
```
Bài test tạo DB ở bộ nhớ, áp dụng 001 (thay pgcrypto extension bằng gen_random_uuid có sẵn) và 002, xác minh 300 dòng, phân quyền RPC, zero, cursor, chart daily/snapshot.

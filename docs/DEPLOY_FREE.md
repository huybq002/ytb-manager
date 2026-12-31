# Triển khai Cloudflare + Supabase + ImageKit + R2 (Free)

## 1. Kiểm tra trước khi deploy

- Tạo project Supabase **Free** dành riêng cho ứng dụng, không bật Pro hoặc billing add-on.
- Dùng Cloudflare Workers **Free**, tên miền workers.dev; tránh custom domain phải mua.
- ImageKit Forever Free, tài khoản dành riêng; không bật paid transformations.
- **R2 mặc định tắt**. Chỉ tạo subscription R2 Standard nếu chủ tài khoản hiểu rằng R2 có overage tính phí. Không có hard cap thanh toán từ mã nguồn. Có thể bỏ qua R2 hoàn toàn và giữ ENABLE_R2=false.
- API nền tảng cần app registration, OAuth scopes và xét duyệt nếu yêu cầu. Không mua dịch vụ API qua trung gian.

Tài liệu: https://supabase.com/pricing · https://developers.cloudflare.com/workers/platform/pricing/ · https://developers.cloudflare.com/queues/platform/pricing/ · https://developers.cloudflare.com/r2/pricing/ · https://imagekit.io/plans/

## 2. Supabase

1. Tạo project Free mới và chạy toàn bộ `supabase/migrations/001_core.sql` qua SQL Editor **một lần**. Không chạy đè lên database đang có dữ liệu.
2. Tắt public user signup, tạo user email/password trong Authentication → Users. Nếu cần thêm thành viên, tạo riêng mỗi user; dữ liệu được tách theo chủ tài khoản.
3. Lấy project URL, publishable key và secret key mới. Có thể dùng anon/service_role JWT cũ nếu cần; không đưa secret key vào frontend.
4. Sinh khóa AES `openssl rand -base64 32`, lưu ở secret storage. Sao lưu an toàn; mất key đồng nghĩa phải kết nối lại OAuth. Không thay key khi chưa có migration token.
5. Private bucket `media` được migration tạo. Không bật public policy. Kiểm tra quyền truy cập và SQL migration trước khi có dữ liệu thật.

## 3. Cloudflare

```sh
npm ci
npx wrangler login
npx wrangler queues create ytb-manager-sync
npx wrangler queues create ytb-manager-sync-dlq
npm run build:cloud
npm run deploy:web
npm run deploy:sync
```

Các lệnh trên chỉ chạy khi đã kiểm tra tài khoản Free và đồng ý triển khai. Có thể triển khai web trước, rồi set secret trước khi cấp URL dashboard cho người dùng. Không chạy lệnh tạo R2 mặc định.

Cấu hình **secrets trên cả hai worker** (config web mặc định và worker sync):
- SUPABASE_URL, SUPABASE_SECRET_KEY, TOKEN_ENCRYPTION_KEY
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
- TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET
- META_APP_ID, META_APP_SECRET
- APP_URL = URL HTTPS production (không slash cuối)
- META_GRAPH_VERSION = version được app Meta hỗ trợ (mặc định v25.0; kiểm tra trước khi dùng)
- ENABLE_YOUTUBE_REVENUE = false mặc định; sửa vars trong cả hai file wrangler nếu đã xin quyền và muốn bật.

Riêng web: SUPABASE_PUBLISHABLE_KEY, IMAGEKIT_PRIVATE_KEY (khi dùng), tùy chọn R2 keys. Đừng dùng NEXT_PUBLIC cho bất kỳ khóa bí mật nào.
Ví dụ:
```sh
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put SUPABASE_SECRET_KEY --config wrangler.sync.jsonc
```

Sau khi cấu hình worker sync, Cron chạy mỗi 15 phút, tạo tối đa 15 job đến hạn, claim trong database và xử lý qua queue. Các job hoàn tất được đồng bộ lại sau 24h; có thể yêu cầu thêm từ UI sau ít nhất 30 phút kể từ tác vụ gần nhất kết thúc. Mỗi chu kỳ tối đa 5 trang (giới hạn chủ động để tiết kiệm quota); chưa phải backfill toàn bộ video cũ.

## 4. OAuth

Redirect URIs (thay domain):
- https://YOUR-WORKER.workers.dev/api/v2/oauth/youtube/callback
- https://YOUR-WORKER.workers.dev/api/v2/oauth/tiktok/callback
- https://YOUR-WORKER.workers.dev/api/v2/oauth/facebook/callback

Google: bật YouTube Data API v3, YouTube Analytics API; cấu hình OAuth Web Application và consent screen. Scope readonly + yt-analytics.readonly; monetary mặc định tắt. Đối với Analytics nâng cao/derived metrics, tổng hợp nhiều chủ sở hữu và lưu lịch sử, xem https://developers.google.com/youtube/terms/developer-policies và xin xét duyệt phù hợp. Code không cộng dữ liệu YouTube của các chủ sở hữu vào tổng global; không dùng điểm outlier ở cloud. Chỉ số API giữ tối đa 30 ngày theo thiết kế bảo thủ; không cấp quyền lưu bất hợp pháp. Khi kết nối bị thu hồi hoặc cần xóa dữ liệu, xóa kênh trong app và thu hồi quyền từ dashboard nền tảng. Chức năng xóa hiện chỉ xóa database, không gọi revoke OAuth từ xa.

TikTok: đăng ký Login Kit/Display API, quyền user.info.basic, user.info.stats, video.list; kiểm tra domain/redirect và approval.

Meta: Facebook Login for Business hoặc flow phù hợp app, quyền pages_show_list, pages_read_engagement, pages_manage_engagement, read_insights. Chỉ Pages được cấp quyền, không hỗ trợ profile/group. Cần thử nghiệm version và từng chỉ số bằng tài khoản thật.

## 5. Media

- ImageKit: tạo API key riêng, dùng restricted key nếu quyền upload/delete cho phép. File ảnh private, chưa có URL preview/download ký số; tải qua Media Library của ImageKit trong giai đoạn này.
- Supabase Storage: bucket private, dành cho tài liệu nhỏ.
- R2: chưa bật. Nếu **chủ tài khoản đồng ý** subscription Standard, tạo bucket private riêng, API token chỉ đọc/ghi bucket đó, đặt R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY. Sửa ENABLE_R2=true ở wrangler.jsonc rồi deploy lại. Không bật public bucket. Upload web giới hạn 8 MiB; không hỗ trợ multipart/file video lớn trên cloud trong bản này.
- Upload sử dụng reservation database trước external write, trạng thái reserved giữ nguyên nếu chưa xác nhận kết quả. Nếu upload lỗi, kiểm tra object trên provider trước khi quản trị giải phóng reservation; không tự xóa khi chưa chắc chắn.
- Không lưu bản sao thumbnail từ nền tảng; dùng URL được phép sử dụng. Không tải về video từ nền tảng.

## 6. Quota nội bộ và giám sát

- Database: dừng sync/import nếu vượt 425 MB; Cron dọn chỉ số API >30 ngày và job/usage cũ. Không giữ lịch sử API vô hạn; nhập CSV chỉ khi có quyền.
- R2: tối đa 8 GB file được ghi nhận, 10k write/day, 50k read/day. Chỉ Standard; 10 GB-month free, 1M Class A/month, 10M Class B/month. Dung lượng tính trung bình peak theo ngày; usage ngoài app không được đếm.
- ImageKit: tối đa 2.4 GB ứng dụng ghi nhận; không xử lý video. Băng thông & processing units phải xem ở provider dashboard; app không tự kích hoạt chuyển gói.
- Supabase Storage: tối đa 700 MB recorded; free egress limit có thể bị chạm bởi hiển thị/export và REST.
- Queues: ngân sách ghi nhận 2,500 operations/ngày dựa trên write/read/delete, thấp hơn 10k free; retry/provider-side operations có thể khác.
- API quota: giới hạn ứng dụng, không phải quota đồng nhất của từng nền tảng. API trả 429 sẽ ngừng/thử lại sau. Các report không được cấp quyền được đánh dấu thiếu dữ liệu.
- Supabase Free có thể pause do ít hoạt động. Không tạo request giả chỉ để né pause. Nếu pause, khôi phục qua dashboard.
- Free plans không có SLA; nếu quota không đủ, dừng tác vụ và giảm dữ liệu/tần suất. Không nâng cấp trả phí.

## 7. CI/CD

GitHub Actions CI chạy npm test, typecheck, build. Deployment là workflow_dispatch với confirmed_free=true; thêm CLOUDFLARE_API_TOKEN và CLOUDFLARE_ACCOUNT_ID dưới GitHub Environment production secrets, cấp quyền tối thiểu. Tạo queues và set Worker secrets trước. Không commit secret. Tách project staging nếu cần (Supabase tối đa 2 Free projects).

## 8. Smoke test sau triển khai

1. Đăng nhập user thử; user khác không thể thấy kênh, metric, media của user đầu.
2. Tạo project, nhập manual channel và CSV có zero/giá trị thiếu; xác nhận không có dữ liệu giả.
3. OAuth mỗi platform có credentials approved, sync một kênh; kiểm tra jobs, errors, timestamps, metric sources.
4. Upload ảnh nhỏ vào ImageKit và xóa; tùy chọn thử R2 sau khi chấp thuận.
5. Kiểm tra Cloudflare, Supabase, ImageKit billing dashboards. Không coi Resource Monitor là hạn mức hóa đơn cứng.

### Đồng bộ theo yêu cầu
Web Worker có producer binding `SYNC_QUEUE` trỏ vào queue hiện hữu `ytb-manager-sync`. Khi bấm Đồng bộ/Tiếp tục, API xác thực quyền sở hữu kênh và ghi job vào database trước, rồi dành ngân sách 3 queue operations và gửi ID job; không gửi token. Nếu queue hoặc ngân sách không khả dụng, Cron sẽ nhận job đến hạn theo lịch 15 phút. Claim chống trùng và backoff vẫn giữ nguyên. Trang tiếp theo được gửi với delay 30 giây (tối đa 5 trang mỗi đợt, có thể Tiếp tục); Cron vẫn khôi phục khi không gửi được. UI chỉ tự cập nhật ở tab hiển thị, mỗi 15 giây khi chạy hoặc 60 giây khi chờ, tối đa 20 phút. Yêu cầu thủ công lặp lại dùng job đang hoạt động; giới hạn 30 phút sau khi kết thúc. Mỗi lần thử của job chỉ được đánh thức trực tiếp một lần/ngày bằng ngân sách nguyên tử; Cron vẫn độc lập để phục hồi. Không tạo queue mới, không cần migration mới.

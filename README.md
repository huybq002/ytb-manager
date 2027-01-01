# YTB Manager 2.0 — Social Analytics

Quản lý tập trung YouTube, TikTok và Facebook Pages. Ưu tiên vận hành trong hạn mức **Cloudflare Workers Free + Supabase Free + ImageKit Forever Free**; R2 Standard là tùy chọn bị khóa mặc định vì có thể tính phí khi vượt hạn mức.

## Phạm vi triển khai

- Dashboard Next.js, Supabase Auth (tài khoản quản trị viên tạo), project/kênh, lọc theo platform/kênh/thời gian, nội dung, báo cáo, chi phí và cảnh báo đồng bộ.
- OAuth Google, TikTok Display, Facebook Pages. Token mã hóa AES-256-GCM ở server, OAuth state dùng một lần, không trả token ra browser.
- Cloudflare Cron + Queues: đồng bộ nền theo kênh, xử lý theo trang, retry, claim chống chạy trùng, ngân sách API và database.
- YouTube Data API + Analytics API: thống kê snapshot, báo cáo daily và một số breakdown/retention. Doanh thu opt-in theo quyền.
- TikTok Display: thống kê profile và video công khai của tài khoản được cấp quyền; số liệu chuyên sâu chưa được cấp qua Display API.
- Facebook Graph: thống kê Page, danh sách video và một số Video Insights nếu API version/quyền hỗ trợ.
- CSV import/export (500 dòng/lần nhập, xuất trang đang xem), lưu chi phí theo tiền tệ, không suy diễn chỉ số thiếu hoặc cộng view giữa nền tảng.
- Media Library: ImageKit ảnh riêng tư, Supabase private Storage và R2 Standard có giới hạn nội bộ; upload qua web tối đa 8 MiB.
- Code cũ tìm video đột phá và upload YouTube nhiều kênh vẫn giữ ở localhost (/discover, /upload). Cloud không tự gọi API upload hoặc thuật toán chấm điểm chưa được xét duyệt.

**Đây là bản nền tảng tích hợp, không phải cam kết lấy mọi chỉ số trong Studio hoặc hệ thống đã chạy production.** Các báo cáo Reporting API hàng loạt (reach/CTR), TikTok Business Insights, hỗ trợ riêng Facebook Reels đầy đủ, cloud publishing file lớn, media preview/download, cạnh tranh/AI nâng cao và kiểm chứng OAuth thực tế còn cần tích hợp/kiểm thử bổ sung. CSV cho phép nhập thêm dữ liệu hợp lệ.

## Chạy local

Node.js 24, npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
npm run typecheck
npm test
npm run build
npm run build:cloud
```

Mở http://localhost:3000/dashboard. Không có mock data mặc định. Mở http://localhost:3000/preview để xem giao diện với dữ liệu minh họa độc lập, không cần tài khoản; các thao tác ghi dữ liệu và OAuth đều bị vô hiệu hóa trong chế độ xem thử. Dashboard hỗ trợ giao diện sáng/tối, điều hướng responsive và lọc theo nền tảng, dự án, kênh, thời gian. Tạo project Supabase Free riêng, chạy migration SQL ở `supabase/migrations/001_core.sql`, cấu hình biến môi trường và tạo người dùng trong Auth Dashboard (tắt public signup). Đăng nhập bằng email/password.

**Không commit .env, .dev.vars hoặc bất kỳ khóa thật nào.**

## Bàn giao cho AI / cộng tác viên

Xem [docs/HANDOFF.md](docs/HANDOFF.md) để biết trạng thái triển khai, cấu hình OAuth, bản đồ mã nguồn, giới hạn và các việc ưu tiên tiếp theo.

## Kết nối AI qua MCP

Xem [docs/MCP.md](docs/MCP.md) để cài MCP chỉ đọc cho Codex, Claude Code và ChatGPT web, khóa riêng/OAuth; áp dụng migration 003 và 004 sau 002 Analytics trước khi deploy.

## Deploy

Xem [docs/DEPLOY_FREE.md](docs/DEPLOY_FREE.md) để cấu hình Supabase, Cloudflare, OAuth, ImageKit, R2, queue và GitHub Actions. Chỉ deploy khi đã xác nhận các tài khoản dùng gói miễn phí. Workflow deploy phải kích hoạt thủ công; CI chỉ build/test.

## Local tools cũ

Thiết lập YouTube Data API v3 và Google OAuth redirect `http://localhost:3000/api/auth/callback`. Chạy `LOCAL_MODE=true` ở localhost. API upload chưa được audit có thể bị khóa private; token Google ở OAuth Testing có thể hết hạn sau 7 ngày. Token legacy ở .data/channels.json chỉ dùng trên máy, không đưa lên cloud. Kết nối lại OAuth mới từ dashboard để chuyển sang lưu trữ mã hóa.

## Chi phí

Không cài dịch vụ AI trả phí, Redis, máy chủ VPS, domain mua hoặc gói trả phí. Không tự bật R2, không tự nâng cấp subscription. Ngân sách nội bộ chỉ đếm hoạt động từ ứng dụng này, không bảo đảm hóa đơn = 0 nếu dịch vụ bên ngoài, người quản trị hoặc hệ thống khác tiêu thụ quota. Xem dashboard hóa đơn từng provider thường xuyên.

## Analytics 2.1 (nhánh tính năng)
Xem [docs/ANALYTICS_2_1.md](docs/ANALYTICS_2_1.md) về migration 002, bộ lọc báo cáo và CSV, trạng thái đồng bộ partial/resume, danh sách nghiên cứu đối thủ thủ công, trang chính sách bản nháp và smoke test OAuth. Không deploy web/worker chỉ một phần; migration cần được xét duyệt và chạy trước.

## AI & SEO / Kế hoạch & KPI (P1 + P2)
See [docs/AI_WORKSPACE.md](docs/AI_WORKSPACE.md) for the new rule-based workspace, existing MCP analysis flow, calendar, report history and KPI comparison. Apply additive migration 005 before production deploy.

## SEO Intelligence (P0 / P1 / P2)
Xem [docs/SEO_INTELLIGENCE.md](docs/SEO_INTELLIGENCE.md) cho Data Quality Monitor, audit toàn catalog, retention/CTR, keyword manager, lịch 7/30/90, chiến lược, A/B và báo cáo tuần. Migration 006 cần áp dụng sau 005, trước deployment; không thêm dịch vụ trả phí.

## Creator Intelligence
Xem [docs/CREATOR_INTELLIGENCE.md](docs/CREATOR_INTELLIGENCE.md): mở rộng dashboard hiện có với nghiên cứu video/từ khóa/đối thủ, Creator Studio, thumbnail A/B, Search Terms, retention và Reach Reporting, MCP 10 công cụ. Không thêm migration hoặc dịch vụ trả phí; Reporting API cần bật và chỉ tạo reporting job khi người dùng xác nhận.

## Content Automation 3.0 Alpha
See [Content Pipeline](docs/CONTENT_PIPELINE.md) for source-linked GitHub imports, versioned production, isolated MCP Runner keys and human Approval Center. Apply migration 007 only after reviewing migrations 001–006. Publishing and automated cleanup are not implemented in this phase.

## GitHub Integration P0
See [GitHub Integration](docs/GITHUB_INTEGRATION.md). Migration 008 and GitHub App setup are required before deployment.

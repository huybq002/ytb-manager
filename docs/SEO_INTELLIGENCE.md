# SEO Intelligence — P0 → P1 → P2 (free)
Nhánh tính năng riêng, dựa trên AI Workspace (migration 005). Không triển khai production trong lượt này.
Không thêm dependencies runtime, API key, AI service, worker, R2, queue, cron, hoặc tăng gói. Supabase Free + Cloudflare Workers Free; các giới hạn và lưu ý chi phí hiện tại vẫn áp dụng.

## Module & tiêu chí nghiệm thu
| Ưu tiên | Module | Dashboard |
|---|---|---|
| P0 | Data Quality Monitor: catalog toàn bộ vs snapshot content_count, thiếu ngày, stale >48h, partial/failed, số 0 thực và coverage snapshot video, số ngày có quan sát theo entity/source/kind/unit/currency/dimension group | AI & SEO → Chất lượng dữ liệu |
| P1 | SEO Audit: tất cả video cũ/không có ngày (50/trang), title/caption, placeholder, hashtag trùng/nhiều/chung, kiểu tên máy, ảnh bìa thiếu metadata | AI & SEO → Audit toàn bộ video |
| P1 | Retention Analytics: video ID thuộc kênh, chỉ số xem/CTR/impressions/retention/completion đã lưu có dimension, nguồn, ngày; 250/trang | AI & SEO → Retention & CTR |
| P1 | Keyword Manager: private per-channel CRUD, nhóm từ khóa/ý định và trạng thái, lọc kênh | Kế hoạch & KPI → Từ khóa |
| P1 | Content Calendar: 7/30/90 ngày theo platform, ngày/khung giờ thử nghiệm, hook/CTA/KPI; chọn và chỉnh từng mục trước khi lưu | Kế hoạch & KPI → Lịch nội dung |
| P2 | Content Strategist: evidence-based rules cho retention daily, traffic window cùng kỳ, lỗi metadata, gaps series trong mẫu 50 tiêu đề. Phân tích sâu bằng ChatGPT/Codex/Claude đã kết nối MCP (copy prompt, không tính phí API từ web) | AI & SEO → Chiến lược nội dung |
| P2 | Title / thumbnail test: lưu A/B và điều kiện (ghi chú), video bắt buộc, before/after same source/kind/unit/currency, giá trị thiếu null, không áp dụng thay đổi lên nền tảng | Kế hoạch & KPI → Thử nghiệm A/B |
| P2 | Weekly Report: tạo báo cáo 7 ngày theo kênh, coverage, cảnh báo, quan sát gốc, daily theo ngày, gợi ý; chỉnh và lưu thủ công, báo cáo hết hạn 30 ngày | Kế hoạch & KPI → Báo cáo & lịch sử |

## API / migration
- Chạy migrations 001–005 nếu là DB thử mới. Trên DB đã áp dụng 005, review và áp dụng **006_seo_intelligence.sql đúng một lần** trước khi deploy. Không chạy lại migration cũ.
- GET /api/v2/assistant/quality, /catalog, /retention, /strategy, /weekly: session dashboard; channel UUID bắt buộc, from/to tối đa 31 ngày; weekly đúng 7 ngày, retention cần external video ID. catalog không giới hạn ngày xuất bản. Page tối đa 1000; không lưu bản sao quan sát KPI. Quality/strategy/weekly đọc tất cả nguồn trong phạm vi; retention tôn trọng lọc source.
- GET/POST /assistant/entries, PATCH/DELETE /assistant/:id: thêm kind keyword và experiment, reuse RLS/service-only table, owner-bound channel FK, kiểm tra video thuộc kênh. GET /assistant/:id/compare đối với KPI/experiment. Budget 100 writes/day/owner và guard 425 MB hiện hữu. Không có thêm quyền ghi MCP hay scope OAuth.
- SQL assistant_quality service_role only, lọc owner/channel, kết quả tối đa 100 nhóm coverage, 20 snapshot sources; không trả token, error text hoặc nội dung riêng của owner khác. Catalog và nguồn có thể khác thời điểm / phạm vi; không chỉnh tự động. Chỉ số missing không là zero.

## Giới hạn cần biết
- Không có kết nối chính thức mới đến TikTok Business Analytics hoặc YouTube Reporting API (CTR/impressions chưa chắc được cung cấp); dùng CSV được phép hoặc Studio để bổ sung. CSV chấp nhận thêm completion_rate, relative_retention, avg_watch_milliseconds. Không tăng quota hay yêu cầu scope mới.
- SEO audit dựa trên metadata đã lưu, không xem chất lượng hình, không đo search volume/rank. Khoảng trống số tập là giả thuyết trong mẫu. Lịch 30/90 là mẫu biên tập lặp theo tuần cần chỉnh trước lưu, không tự đăng. Báo cáo tuần tạo theo yêu cầu, không gửi tự động. AI sâu dùng client MCP bên ngoài; không tích hợp API trả phí, không đảm bảo subscription client ngoài ứng dụng miễn phí.
- A/B là nhật ký quan sát trước/sau, không phải thử nghiệm ngẫu nhiên hoặc kết luận nhân quả. Không có so sánh khác chủ sở hữu hay cộng snapshot.
- Free plan không bảo đảm tuyệt đối hóa đơn nếu bên ngoài app tiêu thụ quota. Không bật dịch vụ có phí, không thay billing.
- Production chưa được deploy, mới nghiệm thu local; cần review migration, smoke test auth trên môi trường thật và CI.

## Nghiệm thu local (31/12/2026)
- `npm test`: 84/84 pass, gồm 11 bài kiểm tra mới (quality, SEO, lịch, weekly, chiến lược, owner isolation, retention, từ khóa, experiment, series).
- `npm run typecheck`: pass.
- `node test/sql-smoke.mjs`: pass, thực thi PostgreSQL qua PGlite với migrations 001–006, coverage, true zero, foreign owner, constraints, pruning và quyền RPC.
- `npm run build:cloud`: pass (bao gồm Next.js production build và OpenNext Worker bundle).
- HTTP smoke local: /dashboard và /preview trả HTML; /api/v2/assistant/quality không đăng nhập trả 401.
- `test/seo-ui-smoke.mjs`: kịch bản browser mock end-to-end đã bổ sung, **chưa chạy được** vì binary Chromium thiếu trong môi trường hiện tại. Sau khi có Playwright + Chromium hợp lệ, chạy Next production server rồi `CHROMIUM_PATH=/path/to/chromium node test/seo-ui-smoke.mjs`. Không coi mock là smoke production.
- Chưa kiểm thử production/đăng nhập thật cho migration này; chưa triển khai Cloudflare hoặc sửa Supabase production.

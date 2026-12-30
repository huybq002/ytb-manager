# Bàn giao dự án YTB Manager

Cập nhật: 2026-12-30. Nhánh làm việc: `feat/ytb-manager-v2-free` (PR #1).
Mục tiêu: quản lý các kênh YouTube, TikTok, Facebook Pages và theo dõi hiệu suất bằng API chính thức, ưu tiên chi phí 0 đồng.

## Deployment hiện tại

- Dashboard: https://ytb-manager.hezbstudio.workers.dev/dashboard
- Demo dữ liệu giả lập độc lập: https://ytb-manager.hezbstudio.workers.dev/preview
- Cloudflare Workers: `ytb-manager` (Next.js/OpenNext), `ytb-manager-sync` (Cron/Queues).
- Supabase Free: Auth, Postgres/RLS, Storage private; migration `supabase/migrations/001_core.sql` đã được áp dụng trên môi trường triển khai.
- ImageKit: đã cấu hình khóa cho web. R2 chưa bật; không tự bật hoặc yêu cầu mua domain.
- Các Secrets đã được kiểm tra trên Cloudflare, không được lưu trong Git. Không chạy lại migration ban đầu trên production hoặc thay khóa mã hóa token.

| Nền tảng | Cấu hình | Kiểm thử còn lại |
| --- | --- | --- |
| YouTube | OAuth Web Client ID/Secret trên cả hai Worker; callback khớp file Google | Cấp quyền tài khoản thật, sync và đối chiếu số liệu với Studio |
| TikTok | Sandbox Client Key/Secret trên cả hai Worker | Target users, cấp quyền Sandbox, đồng bộ dữ liệu thật |
| Facebook | Chưa có App ID/Secret trên Worker | Cấu hình Meta, cấp quyền Page và thử nghiệm Insights |

Không suy diễn rằng OAuth thành công chỉ vì Secrets đã được cấu hình. TikTok Sandbox chỉ dành cho kiểm thử; muốn Production cần đáp ứng tiêu chí xét duyệt của TikTok. Hai trang /terms và /privacy chưa được triển khai. Cần chốt phạm vi người dùng và email liên hệ công khai với chủ dự án, sau đó triển khai website công khai, chính sách phù hợp thực tế, xác minh URL nếu cần và quay demo từ tích hợp Sandbox thực sự. Không mô phỏng thành công OAuth để nộp xét duyệt.

## Bản đồ mã nguồn

| Phần | Vị trí |
| --- | --- |
| UI dashboard, demo, model | `app/dashboard/`, `app/preview/`, `app/globals.css` |
| Route API v2 | `app/api/v2/[...path]/route.ts`, `src/server/api.ts` |
| Auth, token, media | `src/server/auth.ts`, `src/core/crypto.ts`, `src/server/media.ts` |
| OAuth và adapter nền tảng | `src/platforms/connect.ts`, `src/platforms/sync.ts` |
| Database, jobs, quota | `src/core/db.ts`, `src/core/jobs.ts`, `src/core/quota.ts`, `supabase/migrations/` |
| Worker/Cron/Queues | `workers/sync.ts`, `wrangler.jsonc`, `wrangler.sync.jsonc` |
| CI, tests | `.github/workflows/`, `test/` |
| Legacy local tools | `app/discover/`, `app/upload/`, `lib/` |

## MCP chỉ đọc (nhánh tính năng)

Bản tích hợp 2.1 + MCP/OAuth trên nhánh `feat/mcp-oauth-clients` dựa trên production branch `feat/ytb-manager-v2-free` commit da6c817. Bổ sung 7 tool MCP chỉ đọc, khóa thủ công, OAuth Claude Code/ChatGPT web và consent/revoke. Xem [MCP.md](MCP.md). Migration MCP đổi thành 003_mcp_keys.sql và 004_mcp_oauth.sql để không đụng 002_analytics.sql. Chưa chạy 003/004 hoặc deploy. Trang Privacy/Terms bản 2.1 đã có, vẫn phải duyệt trước công bố. Nhánh production có Workers Builds auto-deploy; không merge trước khi duyệt và kiểm thử.

## Ưu tiên tiếp theo

1. Kiểm thử OAuth thật cho YouTube và TikTok Sandbox; ghi nhận lỗi scope, callback và sync; đối chiếu dữ liệu với tài khoản sở hữu.
2. Thêm Meta credentials bằng Cloudflare Secrets rồi kiểm thử Page Insights/API version và quyền tối thiểu.
3. Hoàn thiện trang điều khoản/quyền riêng tư, quản lý cấp quyền và revoke OAuth; rà soát dữ liệu lưu/xóa/retention với chính sách nền tảng. Hiện xóa kênh chỉ xóa database, chưa gọi revoke OAuth từ xa.
4. Tách rõ snapshot và daily/window, hiển thị nguồn và số liệu chưa khả dụng; cải thiện báo cáo/filter bằng dữ liệu thật. Không bịa dữ liệu, không cộng view YouTube giữa các chủ sở hữu.
5. Nâng cấp UI, bổ sung tests cho empty/error/loading, responsive, accessibility. Preview dùng dữ liệu minh họa độc lập; không bật ghi dữ liệu hoặc OAuth trong preview.
6. Bổ sung những chỉ số chính thức còn thiếu khi quyền/API cho phép; không tuyên bố lấy mọi số liệu trong Studio. CSV là phương án nhập dữ liệu có quyền.

## Quy tắc cộng tác

- Bắt đầu từ nhánh trên. Tạo nhánh tính năng riêng và PR; không force-push hoặc ghi đè công việc của AI/người khác.
- Đọc README, AGENTS.md, docs/DEPLOY_FREE.md; dùng Node 24, npm ci, npm test, npm run typecheck, npm run build:cloud.
- Không deploy tự động từ PR; phải được chủ dự án đồng ý. Không thay worker, account, DB, secret, queue, gói dịch vụ hoặc bật R2/AI trả phí ngoài phạm vi được giao.
- Không đọc/in/commit OAuth secrets, token người dùng, file credential, khóa Supabase/Cloudflare/ImageKit hoặc dữ liệu thật. Dùng tên biến trong .env.example.
- Tôn trọng RLS, kiểm tra auth và ownership trước mọi truy cập; giữ OAuth token mã hóa phía server.
- Giữ ENABLE_R2=false, ENABLE_YOUTUBE_REVENUE=false và LOCAL_MODE=false trên cloud nếu chưa có yêu cầu khác. Không tự bật billing hoặc nâng plan; hard cap nội bộ không bảo đảm hóa đơn tuyệt đối.
- Không commit node_modules, .next, .open-next, .wrangler, file môi trường hoặc dữ liệu cục bộ. Kiểm tra git diff và git status trước commit.

## Bản nâng cấp Analytics 2.1 (đã hợp nhất nhánh production)
Xem [ANALYTICS_2_1.md](ANALYTICS_2_1.md). Chủ dự án cho biết YouTube/TikTok Sandbox đã kết nối, Facebook để sau. Xác minh đồng bộ bằng tài khoản thử sau khi được phép triển khai; không coi đây là kết quả smoke test. Theo CI_CD_CLOUDFLARE.md chủ dự án đã xác nhận migration 002 Analytics áp dụng; không chạy lại 001/002. Trạng thái deploy và OAuth thực tế chưa được xác minh trong lần này.

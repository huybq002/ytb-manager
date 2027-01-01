# Cloudflare Workers Builds (YTB Manager 2.1)

Cấu hình CI/CD đã được thiết lập trong Cloudflare Dashboard cho hai Worker hiện hữu. Chủ dự án đã xác nhận migration `002_analytics.sql` được áp dụng trước lần triển khai 2.1.

- Repository: `huybq002/ytb-manager`
- Production branch: `feat/ytb-manager-v2-free`
- Root directory: `/` (cả hai)
- Preview builds: tắt để các nhánh thử nghiệm không sử dụng Queue hoặc tài nguyên production.
- Cloudflare GitHub App: chế độ chọn repository; chỉ bổ sung `ytb-manager`, không mở quyền tất cả repo.
- Dùng token Workers Builds riêng do Cloudflare quản lý cho mỗi Worker; không lưu token hoặc runtime secrets trong Git.
- Không bật R2, doanh thu YouTube, hoặc Facebook; giữ nguyên Supabase, OAuth, Queue, DLQ và cron hiện hữu.

| Worker | Build command | Deploy command |
| --- | --- | --- |
| `ytb-manager` | `npm test && npm run typecheck && npm run build:cloud` | `npm run deploy:web` |
| `ytb-manager-sync` | `npm test && npm run typecheck` | `npm run deploy:sync` |

Workers Builds cài dependencies từ lockfile. Lệnh deploy Sync chỉ định `wrangler.sync.jsonc` qua package script; không đổi tên Worker trong `wrangler.jsonc` (file này dành cho Web Worker). Nếu Cloudflare tạo PR tự động đề nghị đổi tên config mặc định cho Sync, hãy kiểm tra, không merge thay đổi làm mất cấu hình hai Worker.

Commit tài liệu này kích hoạt lần build đầu tiên. Sau mỗi push tới nhánh production, kiểm tra Cloudflare build/deployment status độc lập cho cả hai; không coi GitHub CI thành công là bằng chứng deploy thành công.

## Smoke test

1. Xác nhận hai deployments thành công, cùng commit nguồn.
2. Kiểm tra `/dashboard`, `/preview`, `/privacy`, `/terms` trả về 200; API riêng tư không có session trả về 401.
3. Đăng nhập dashboard với tài khoản chủ sở hữu. Kiểm tra trạng thái YouTube và TikTok Sandbox, đồng bộ từng kênh một lần, kiểm tra job và dữ liệu theo ngày/nguồn. Không ghi log token, ID tài khoản riêng tư hoặc dữ liệu raw.
4. Kiểm tra Queue và cron vẫn tồn tại; so sánh chỉ số có cùng phạm vi/thời gian. Không coi dữ liệu thiếu là 0.
5. Nếu triển khai lỗi, dừng, xem build log đã loại bỏ thông tin nhạy cảm. Có thể rollback Worker về phiên bản tốt trước khi triển khai; không tự chạy lại hoặc rollback migration database.

Nhánh `feat/read-only-analytics-mcp` chưa được nối với production; cần giải quyết conflict, đổi thứ tự migration và kiểm thử tích hợp riêng trước khi phát hành.

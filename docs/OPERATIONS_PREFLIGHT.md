# Preflight vận hành — sau PR #21

Base production: `1ea8c1ace5641a656a079c0d3f594141fcc93398` (PR #21). Không thay đổi dependency, cấu hình deploy, dữ liệu production, billing hoặc schema; R2 tiếp tục mặc định khóa.

## Thay đổi

- Markdown import dùng đúng ngân sách GitHub chung (60 request/ngày/tài khoản và 120 toàn hệ thống). Trước đây import đặt thêm hai reservation theo mức khác (20/40), dù Git tree reader đã reserve theo từng request, gây từ chối trước hạn.
- Usage chỉ trả aggregate, không trả khóa budget có định danh của người khác hoặc job; bổ sung bộ đếm của chủ phiên và giới hạn GitHub.
- Auth: kiểm tra JSON tối đa 8 KiB; phân biệt 401, 429, 503; timeout 15 giây; không cache hoặc theo redirect; từ chối phiên upstream sai định dạng trước khi ghi cookie. Dashboard chỉ tự refresh nếu 401.
- Trang phân tích/doanh thu nhắc về retention dữ liệu API cũ hơn 30 ngày khi lọc khoảng cũ; CSV thủ công không thuộc chính sách dọn này. Không giả định dữ liệu thiếu là 0.

## Cần nghiệm thu trước merge/deploy

1. CI: typecheck, unit tests, build Cloudflare và browser fixtures. Dùng nhánh PR riêng.
2. Kiểm tra production sau khi chủ dự án cho phép deploy: đăng nhập, token hết hạn và refresh; GitHub public/private preview, import Markdown trên nguồn thử nghiệm được cho phép, quota hiển thị và từ chối khi hết; bộ lọc 7/30/90 ngày, không lẫn dữ liệu thiếu/0.
3. Kiểm tra Cloudflare/Supabase/ImageKit Free và quota thực tế trong dashboard provider. Budget nội bộ chỉ đếm hoạt động app; không đảm bảo tài khoản khác dùng chung quota không phát sinh chi phí.

## Roadmap giai đoạn sau

- P0: chống ghi dữ liệu bởi worker mất lease (transaction/RPC kiểm tra attempt + quyền kênh trong cùng transaction ghi); kiểm tra migration staging trước; xác nhận các hành vi reconnect, disable, resume.
- P0: đối chiếu Reach/CTR với YouTube Studio trên cùng ngày, báo cáo, loại nội dung và nguồn; phân biệt không có báo cáo với 0; kiểm tra đúng đơn vị và tổng hợp CTR có trọng số khi đủ impressions tương ứng.
- P1: trạng thái độ phủ catalog/số trang, lịch sử đồng bộ và ngày dữ liệu cuối cùng; kết nối GitHub: xử lý lỗi callback thân thiện và dọn state OAuth hết hạn, quản lý nguồn gắn nhầm (không xóa task ngầm).
- P1: kiểm tra quota thực tế theo từng provider, cảnh báo khi gần ngưỡng, chuẩn hóa chỉ số theo từng nền tảng, không cộng các phạm vi khác nhau.
- P2: báo cáo SEO và backlog nội dung có nguồn dữ liệu/độ tin cậy; ưu tiên quy tắc nội bộ và MCP chỉ đọc thay vì API AI trả phí.

Không áp dụng migration hay thay đổi cơ sở hạ tầng tự động trong PR này.

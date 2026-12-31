# Creator Workbench — miễn phí, trong UI hiện tại

- **AI & SEO → Soạn nội dung**: kiểm tra nội dung bản nháp, từ khóa chính/phụ, giới hạn metadata YouTube, bảng độ phủ và so sánh hai tiêu đề (preview 65 ký tự chỉ minh họa). Checklist không phải điểm SEO, dự đoán CTR hay search volume. Không tự đăng hay sửa video.
- **AI & SEO → Chương video**: nhập thời lượng thực và các mốc thật, kiểm tra bắt đầu 00:00, ít nhất ba chương, thứ tự tăng dần, ít nhất 10 giây/chương kể cả chương cuối; sao chép bản văn. Không tự sinh mốc thời gian hoặc đảm bảo YouTube hiển thị chương.
- **Phân tích → So sánh video**: hai video của cùng kênh, một ngày, loại daily/snapshot. Đối chiếu quan sát gốc theo chỉ số, nguồn, đơn vị và tiền tệ; không cộng nguồn, không xếp hạng, không thay thế dữ liệu thiếu bằng 0. Xung đột được báo rõ; giới hạn 250 dòng/video; snapshot là tích lũy, không phải tăng trưởng trong ngày.

Không thêm dependency, schema, migration, dịch vụ AI, scraping, OAuth scope hay API nền tảng. Dùng catalog và metrics đã được kiểm tra quyền sở hữu; mỗi lần so sánh đọc tối đa hai trang metrics. Preview chỉ dùng fixture locally. Dữ liệu nhập vào checklist/chương không được lưu tự động; nút lưu bản nháp hiện có vẫn là hành động chủ động riêng.

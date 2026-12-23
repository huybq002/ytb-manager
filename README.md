# YTB Manager

Module đầu tiên: tìm video đột phá theo từ khóa. Điểm = view của video chia cho
view trung vị của các video gần đây cùng kênh, cùng dạng (Shorts / video dài).

## Chạy

1. Google Cloud Console: tạo project, bật **YouTube Data API v3**, tạo **API key**.
2. `cp .env.example .env.local` rồi điền key.
3. `npm install && npm run dev`, mở http://localhost:3000.

`npm test` chạy kiểm thử phần tính điểm.

App chưa có đăng nhập: đừng đưa lên mạng công khai, người khác sẽ dùng hết hạn mức của bạn.

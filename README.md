# YTB Manager

Chạy trên máy của bạn để:

- Đăng hoặc hẹn giờ một video lên nhiều kênh, nội dung riêng từng kênh (`/upload`).
- Tìm video đột phá theo từ khóa (`/`): view của video chia cho view trung vị của
  các video gần đây cùng kênh, cùng dạng (Shorts / video dài).

## Cài đặt Google (làm một lần)

Trong [Google Cloud Console](https://console.cloud.google.com):

1. Tạo project, bật **YouTube Data API v3**.
2. Tạo **API key** (dùng cho tìm video).
3. Cấu hình màn hình đồng ý OAuth, thêm email của bạn vào người dùng thử.
4. Tạo **OAuth client ID** loại *Web application*, thêm redirect URI
   `http://localhost:3000/api/auth/callback`.

## Chạy

1. `cp .env.example .env.local`, điền `YOUTUBE_API_KEY`, `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`.
2. `npm install && npm run dev`, mở http://localhost:3000/upload.
3. Bấm **Kết nối kênh YouTube** một lần cho mỗi kênh, chọn đúng kênh trong cửa sổ Google.

`npm test` chạy kiểm thử.

## Lưu ý

- Project chưa qua [audit](https://support.google.com/youtube/contact/yt_api_form):
  video đăng qua API bị khóa ở chế độ riêng tư.
- OAuth ở chế độ "Testing": token thường hết hạn sau 7 ngày, phải kết nối lại.
- Token đăng nhập nằm trong `.data/channels.json`. Không chia sẻ file này.
- App chỉ nhận yêu cầu từ chính máy này, không dùng để đưa lên mạng.

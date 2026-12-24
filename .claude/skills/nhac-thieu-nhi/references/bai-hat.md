# Viết bài hát cho bé

## Công thức rút ra từ các bài nhiều view của Pinkfong Tiếng Việt
Cả bài chỉ có **một khuôn câu**, mỗi khổ đổi đúng một từ.

1. **Khuôn đổi vai** (con → mẹ → bố → bà → ông → cả nhà). Ba câu y hệt nhau + một câu chốt ngắn. Dễ nhớ nhất.
2. **Khuôn "ôi hỏng rồi → giúp nhé → ổn rồi".** Mỗi khổ một tai nạn nhỏ, một người tới giúp, một lời cảm ơn. Đây là
   khuôn của loạt video đang chạy tốt nhất trên kênh họ năm 2026.
3. **Khuôn khám phá** ("đi nào, xem trong rừng có gì"): mỗi khổ gặp một con vật, bắt chước một động tác.
4. **Khuôn trốn tìm / đố:** cho thấy một phần, hỏi, lộ ra. Hợp màu sắc, con vật, xe.

## Cấu trúc 1:45 - 3:00
Mở đầu không lời 2 ô nhịp (thẻ tên bài) → khổ 1 → điệp khúc → khổ 2 → điệp khúc → khổ 3 → điệp khúc → cả nhà + tạm biệt.
Bài dài 4-10 phút: thêm khổ (ông, em, bạn), không kéo dài khổ cũ.

## Luật viết lời
- 4-7 tiếng một câu, từ bé 2-5 tuổi đã biết. Không giảng đạo lý, cho nhân vật gặp chuyện.
- Điệp khúc có từ tượng thanh tự nghĩ ("xoa xoa xoa", "bừm bừm bừm") + một động tác. Không dùng "doo doo doo".
- Dấu thanh theo giai điệu: câu đi lên nên kết bằng thanh ngang/sắc, câu đi xuống kết bằng huyền/nặng.
- An toàn: không cho nhân vật làm điều nguy hiểm mà không có hậu quả và lời nhắc; không dọa nạt, không máu.
- Bài song ngữ: mỗi khổ một từ tiếng Anh, nói 3 lần, luôn có hình của đúng vật đó.

## Tạo nhạc bằng Gemini
Chạy `python scripts/prompt.py <bài>.json`, rồi dán cả hai prompt trong `prompt-nhac.md` vào câu trả lời cho người dùng:
1. **Tạo bài hát:** Gemini → Công cụ → Tạo nhạc, chọn bản đầy đủ (khoảng 2-3 phút, có giới hạn số bài). Tạo 2-3 bản, chọn bản
   nghe rõ lời và hát đủ câu, tải **MP3**.
2. **Lấy mốc giờ:** mở chat mới, đính kèm MP3, dán prompt 2, nhận các dòng `[mm:ss.xx]`.
Người dùng gửi lại MP3 + các dòng mốc giờ; lưu thành `bai.mp3`, `bai.lrc` cạnh song.json. Mốc giờ do AI đoán nên có thể sai:
xem câu nào ngắn hoặc dài bất thường, và nhờ người dùng xem lại vài chỗ trên video. Gemini hát khác lời thì sửa song.json theo bài.

Trang ra mắt của Google không liệt kê tiếng Việt, tài liệu cho lập trình viên thì nói model viết lời theo ngôn ngữ của prompt:
phải nghe thử phát âm. Quyền dùng để kiếm tiền từ bản tạo trong ứng dụng Gemini chưa rõ ràng giữa các nguồn: nhắc người dùng
đọc điều khoản của Google trước khi bật kiếm tiền, và lưu lại ngày tạo. Suno (gói trả phí) là phương án thay thế, dùng cùng prompt.

## File .lrc
Mỗi câu trong song.json một dòng, kể cả câu lặp và câu không lời:
```
[00:00.00]
[00:04.10]Ôi ôi tay Nghé bẩn rồi
[00:08.05]Vi trùng nhảy nhót khắp nơi
```
Lệch 0,1-0,2 giây vẫn xem được.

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

## Đưa vào Suno
Dùng gói trả phí: bài làm ở gói miễn phí không được dùng kiếm tiền, và nâng gói sau cũng không có hiệu lực ngược. Tải bài
bằng nút tải của Suno, giữ hóa đơn và ngày tạo. Điều khoản hay đổi, nhắc người dùng xem lại trang trợ giúp của Suno.

Style (sửa theo bài): `Vietnamese children's song, cheerful, 120 bpm, 4/4, ukulele, marimba, hand claps, clear female lead,
kids choir on chorus, simple catchy melody, C major`. Không ghi tên nghệ sĩ hay kênh khác.
Dán lời có thẻ `[Intro] [Verse 1] [Chorus] [Outro]`, đúng thứ tự trong song.json. Tạo vài bản, chọn bản **nghe rõ lời**.

## Làm file .lrc
Mỗi câu trong song.json một dòng, kể cả câu lặp và câu không lời:
```
[00:00.00]
[00:04.10]Ôi ôi tay Nghé bẩn rồi
[00:08.05]Vi trùng nhảy nhót khắp nơi
```
Nhờ người dùng nghe và ghi giây bắt đầu mỗi câu. Lệch 0,1-0,2 giây vẫn xem được.

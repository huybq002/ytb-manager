---
name: nhac-thieu-nhi
description: Làm video nhạc thiếu nhi hoạt hình 2D (lời hát, cảnh vẽ bằng code khớp nhịp, phụ đề karaoke, thumbnail, ghép tuyển tập) và lên kế hoạch kênh YouTube trẻ em, kiểu cấu trúc Pinkfong nhưng nhân vật và bài hát của riêng mình. Dùng skill này khi người dùng nói tới nhạc thiếu nhi, bài hát cho bé, video cho trẻ em, kênh thiếu nhi, Pinkfong / Cá Mập Con / BabyBus / Cocomelon, "Bé Nghé", "Nhà Nghé", tuyển tập nhạc cho bé, bài hát dạy thói quen / màu sắc / số đếm / tiếng Anh cho trẻ, hoặc hỏi đăng gì, kiếm tiền thế nào với kênh trẻ em, kể cả khi không nhắc tên skill.
---

# Nhạc thiếu nhi

Video ngang 1920×1080, hoạt hình phẳng vẽ bằng code: nhân vật giống hệt nhau ở mọi tập, nhún đúng phách, không tốn
tiền tạo ảnh. Dàn nhân vật mặc định là **gia đình Nghé** (trâu con): `nghe`, `me`, `bo`, `ba`, `ong`.

**Chọn đúng việc:**
- Làm một bài / tuyển tập → làm theo Quy trình bên dưới.
- Hỏi đăng gì, lịch, tiêu đề, kiếm tiền → đọc `references/kenh.md`.

**Học cấu trúc, không lấy tài sản.** Không dùng tên, nhân vật, giai điệu, lời, logo của Pinkfong hay kênh khác, kể cả
trong tiêu đề và tag. Kênh họ ghi rõ là cấm dùng lại; dính bản quyền là mất kênh. Đồng dao dân gian thì được, nhưng nhạc
sĩ Việt Nam có tên tác giả ("Cháu yêu bà", "Rửa mặt như mèo"...) đều còn bản quyền.

Cần: Python 3 (`pip install edge-tts numpy certifi`), ffmpeg, Node và Playwright (`npm install playwright && npx
playwright install chromium`; máy có sẵn Chromium thì đặt `CHROME_PATH`).

## Quy trình
Dừng cho người dùng duyệt sau bước 1 và bước 4: sửa lời và ảnh tĩnh rẻ hơn dựng lại.

1. **Lời bài hát.** Đọc `references/bai-hat.md`. Đưa lời + ý tưởng thumbnail + 3 tiêu đề, chờ duyệt.
2. **Dự án.** Tạo `videos/<bài>/<bài>.json`, chép từ `assets/song.example.json` rồi sửa. Mỗi câu hát là một cảnh.
3. **Bản nháp.** `python scripts/audio.py <bài>.json`: tổng hợp nhạc nền và giọng đọc theo nhịp, để có mốc giờ mà xem
   hình. Đây là giọng máy đọc, **không phải hát**, đừng gọi là bài hát hoàn chỉnh.
4. **Ảnh tĩnh.** `node scripts/render.cjs <bài>.json --stills` và `--thumb`. **Mở xem** `out/*_stills_*.jpg`: sửa cho
   hết cảnh bị cắt đầu, đạo cụ đè mặt, phụ đề che động tác chính, vật chìm vào nền cùng màu.
5. **Bài hát thật.** `python scripts/prompt.py <bài>.json` ghi `prompt-nhac.md` gồm prompt tạo nhạc và prompt lấy mốc giờ cho
   Gemini. Đưa cả hai cho người dùng (cách dùng ở `bai-hat.md`), họ gửi lại MP3 và mốc giờ. Thêm `"audio": "bai.mp3",
   "lrc": "bai.lrc"` vào json, chạy lại `audio.py`.
6. **Dựng.** `node scripts/render.cjs <bài>.json` → `out/<bài>.mp4` (bài 108 giây mất khoảng 50 giây trên máy 4 nhân).
7. **Kiểm tra.** `python scripts/qa.py <bài>.json`. Sửa hết `LỖI`, xem contact sheet. Bạn không nghe được âm thanh, nên
   nhờ người dùng nghe thử và đừng khẳng định nhạc đã hay.
8. **Đăng.** Tiêu đề, mô tả, tag, cài đặt theo `references/kenh.md`.

**Tuyển tập:** `python scripts/compile.py out.mp4 a.mp4 b.mp4 ...` ghép không nén lại và in sẵn mốc chương.
**Bản tiếng Anh:** chép thành `<bài>-en.json`, đổi `lang: "en"` và lời; cảnh giữ nguyên.

## song.json
| Trường | Ý nghĩa |
|---|---|
| `title`, `logo` | tên bài; chữ góc phải (tên kênh) |
| `bpm`, `key` | nhịp bản nháp. Có `audio` thì tự dò; dò sai thì ghi `bpm`, `offset` (giây của phách đầu) |
| `voice`, `voice_rate`, `voice_pitch` | giọng nháp Edge TTS, mặc định `vi-VN-HoaiMyNeural` |
| `audio`, `lrc` | bài hát thật và mốc giờ: mỗi câu một dòng `[mm:ss.xx]`, đủ cả câu không lời, dòng đầu `[00:00.00]` |
| `thumbnail` | `text` (1-3 từ), `bg`, `cast` (1-2), `act`, `items` (tối đa 3) |
| `sections` | danh sách đoạn: `id`, `kind` (intro, doan, dk, outro), `bg`, `card` (chữ to đầu đoạn), `lines`. `{"use": "dk"}` lặp lại đoạn đã có |

Mỗi câu trong `lines`: `text`, `beats` (chia hết cho 4, mặc định 8), `cast` (tối đa 5), `act` (một, hoặc danh sách theo
từng nhân vật), `cam`, `items` (tối đa 4, bay hai bên), `hold` (đồ cầm tay), `bg` (đè nền của đoạn).

- **bg:** dong_lua phong_tam bien dem san_choi thanh_pho phong_ngu rung
- **act:** dung nhay vay vo_tay giam_chan lac nhay_cao xoa_tay danh_rang an chi khoc so ngu chay
- **items / hold:** xa_phong ban_chai vi_trung bong_bong chuoi tao ca_rot sua bong oto xe_buyt xe_cuu_hoa giuong sao tim qua
- **cam:** toan trung can trai phai (`can` chỉ hợp một nhân vật; `trai`, `phai` nhấn vào một trong hai người, người kia có thể bị cắt)

Thiếu nền, đạo cụ, động tác hay nhân vật thì viết `scenes.js` cạnh song.json, dùng các hàm vẽ trong `scripts/engine.js`
(`el` elip, `rr` hộp bo góc, `poly`, `line`, `star`, `at`):
```js
PROP.la = (g, b) => { el(g, 0, 0, 40, 80, '#4fb342', .4); };          // b = phách hiện tại, dùng để cho nó cử động
CAST.em = { ...CAST.nghe, c: '#ffd23f', d: '#e8b820', l: '#fff6cf', s: .7 };
```

## Ngưỡng tự kiểm
- Lời đầu tiên trước giây thứ 6; mỗi cảnh dưới 8 giây; đổi cỡ cảnh hoặc nền sau mỗi câu.
- Một câu điệp khúc lặp ít nhất 3 lần, kèm một động tác bé làm theo được.
- Từ 3 nền trở lên. Câu dưới 10 tiếng.

## Nói thật với người dùng
Hình đơn giản hơn 3D của Pinkfong và không có người đóng. Điểm mạnh là đồng nhất, rẻ, ra bài đều. Không hứa lượt xem hay
doanh thu; con số và điều kiện nằm trong `references/kenh.md`.

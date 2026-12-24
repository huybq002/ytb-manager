# Prompt nhạc: Rửa Tay Cùng Bé Nghé

## 1. Tạo bài hát (Gemini → Tạo nhạc → bản đầy đủ)

```
Create a full-length, original children's song in Vietnamese, titled "Rửa Tay Cùng Bé Nghé".

Style: playful and bouncy, ukulele, marimba, hand claps, light drums and round bass. 120 BPM, 4/4, C major, steady tempo from start to end.
Vocals: one warm, cheerful young female lead singer, native Vietnamese with a clear accent. Every word must be easy to understand. A small group of children joins in on the chorus.
Melody: very simple, narrow range, easy for a 3-year-old to copy. All verses use the same melody. All choruses use the same melody and are the catchiest part.
Structure: short 4-second intro, then singing starts right away. No long solos, no spoken parts, no fade-out; finish on a clear final note.
Sing the lyrics exactly as written, in this order, one line at a time with a short breath between lines. Do not add, skip, translate or change any words. Words in square brackets are section labels, do not sing them.

Lyrics:
[Intro]
(instrumental, 4 seconds)

[Verse 1]
Ôi ôi tay Nghé bẩn rồi
Vi trùng nhảy nhót khắp nơi
Mẹ ơi mẹ giúp con với
Có mẹ đây con ơi

[Chorus]
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Tay sạch rồi, hoan hô!

[Verse 2]
Ôi ôi tay Bố bẩn rồi
Bố vừa sửa xe xong thôi
Bố ơi lại đây với con
Nghé dạy bố rửa tay

[Chorus]
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Tay sạch rồi, hoan hô!

[Verse 3]
Ôi ôi tay Bà bẩn rồi
Bà vừa trồng cà rốt xong
Trước khi ăn nhớ rửa tay
Cả nhà cùng rửa tay

[Chorus]
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Xoa xoa xoa, rửa tay nào
Tay sạch rồi, hoan hô!

[Outro]
Cả nhà mình sạch thơm tho
Tạm biệt các bạn nhé!
```

## 2. Lấy mốc giờ (chat Gemini mới, đính kèm MP3)

```
Nghe file nhạc đính kèm và ghi thời điểm bắt đầu hát của từng câu.
Dưới đây là 27 dòng theo đúng thứ tự. Trả về đúng 27 dòng, mỗi dòng dạng [mm:ss.xx]lời, trong một khối mã, không giải thích.
- Dòng 1 luôn là [00:00.00]. Dòng nhạc không lời thì chỉ ghi mốc giờ, để trống phần lời.
- Mốc giờ là lúc ca sĩ bật ra tiếng đầu tiên của câu, chính xác tới 0,1 giây, tăng dần.
- Nếu bài hát bỏ sót, thêm hoặc hát khác câu nào thì vẫn trả đủ 27 dòng, rồi ghi khác biệt bên dưới khối mã.

1. (nhạc không lời)
2. Ôi ôi tay Nghé bẩn rồi
3. Vi trùng nhảy nhót khắp nơi
4. Mẹ ơi mẹ giúp con với
5. Có mẹ đây con ơi
6. Xoa xoa xoa, rửa tay nào
7. Xoa xoa xoa, rửa tay nào
8. Xoa xoa xoa, rửa tay nào
9. Tay sạch rồi, hoan hô!
10. Ôi ôi tay Bố bẩn rồi
11. Bố vừa sửa xe xong thôi
12. Bố ơi lại đây với con
13. Nghé dạy bố rửa tay
14. Xoa xoa xoa, rửa tay nào
15. Xoa xoa xoa, rửa tay nào
16. Xoa xoa xoa, rửa tay nào
17. Tay sạch rồi, hoan hô!
18. Ôi ôi tay Bà bẩn rồi
19. Bà vừa trồng cà rốt xong
20. Trước khi ăn nhớ rửa tay
21. Cả nhà cùng rửa tay
22. Xoa xoa xoa, rửa tay nào
23. Xoa xoa xoa, rửa tay nào
24. Xoa xoa xoa, rửa tay nào
25. Tay sạch rồi, hoan hô!
26. Cả nhà mình sạch thơm tho
27. Tạm biệt các bạn nhé!
```

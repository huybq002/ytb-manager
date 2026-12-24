# Prompt nhạc: Rửa Tay Cùng Bé Nghé

## 1. Tạo bài hát (Gemini → Tạo nhạc → bản đầy đủ)

```
Create a full-length, original children's song in Vietnamese, titled "Rửa Tay Cùng Bé Nghé".

Style: playful and bouncy, ukulele, marimba, hand claps, light drums and round bass. 112 BPM, 4/4, C major, steady tempo from start to end.
Vocals: one warm, cheerful young female lead singer, native Vietnamese with a clear accent. Every word must be easy to understand. A small group of children joins in on the chorus.
Melody: very simple, narrow range, easy for a 3-year-old to copy. All verses use the same melody. All choruses use the same melody and are the catchiest part.
Structure: short 4-second intro, then singing starts right away. No long solos, no spoken parts, no fade-out; finish on a clear final note.
Sing the lyrics exactly as written, in this order, one line at a time with a short breath between lines. Do not add, skip, translate or change any words. Words in square brackets are section labels, do not sing them.

Lyrics:
[Instrumental Intro]

[Verse 1]
Nghé con nghịch bùn vui ghê
Ơ kìa, tay lấm lem rồi!
Bụng Nghé đói kêu ọt ọt
Chuối thơm ơi, Nghé ăn nha
Khoan nào, khoan nào con ơi!
Rửa tay rồi mình ăn nhé

[Chorus]
Xoa xoa xoa, hai lòng bàn tay
Xoa xoa xoa, hai mu bàn tay
Xoa xoa xoa, từng kẽ ngón tay
Xoa xoa xoa, hai ngón tay cái
Nước rào rào, vi trùng trôi đi
Lau khô rồi, tay thơm ghê!

[Verse 2]
Bố trồng rau vừa về tới
Chuối thơm ơi, bố ăn nha
Khoan nào, khoan nào bố ơi!
Để con chỉ bố rửa tay

[Chorus]
Xoa xoa xoa, hai lòng bàn tay
Xoa xoa xoa, hai mu bàn tay
Xoa xoa xoa, từng kẽ ngón tay
Xoa xoa xoa, hai ngón tay cái
Nước rào rào, vi trùng trôi đi
Lau khô rồi, tay thơm ghê!

[Verse 3]
Cả nhà tay sạch thơm tho
Giờ mình ăn chuối thôi nào
Măm măm măm, ngọt ghê là ngọt!

[Chorus]
Xoa xoa xoa, hai lòng bàn tay
Xoa xoa xoa, hai mu bàn tay
Xoa xoa xoa, từng kẽ ngón tay
Xoa xoa xoa, hai ngón tay cái

[Outro]
Tay sạch rồi, hoan hô hoan hô!
Tạm biệt các bạn, nhớ rửa tay!
```

## 2. Lấy mốc giờ (chat Gemini mới, đính kèm MP3)

```
Nghe file nhạc đính kèm và ghi thời điểm bắt đầu hát của từng câu.
Dưới đây là 32 dòng theo đúng thứ tự. Trả về đúng 32 dòng, mỗi dòng dạng [mm:ss.xx]lời, trong một khối mã, không giải thích.
- Dòng 1 luôn là [00:00.00]. Dòng nhạc không lời thì chỉ ghi mốc giờ, để trống phần lời.
- Mốc giờ là lúc ca sĩ bật ra tiếng đầu tiên của câu, chính xác tới 0,1 giây, tăng dần.
- Nếu bài hát bỏ sót, thêm hoặc hát khác câu nào thì vẫn trả đủ 32 dòng, rồi ghi khác biệt bên dưới khối mã.

1. (nhạc không lời)
2. Nghé con nghịch bùn vui ghê
3. Ơ kìa, tay lấm lem rồi!
4. Bụng Nghé đói kêu ọt ọt
5. Chuối thơm ơi, Nghé ăn nha
6. Khoan nào, khoan nào con ơi!
7. Rửa tay rồi mình ăn nhé
8. Xoa xoa xoa, hai lòng bàn tay
9. Xoa xoa xoa, hai mu bàn tay
10. Xoa xoa xoa, từng kẽ ngón tay
11. Xoa xoa xoa, hai ngón tay cái
12. Nước rào rào, vi trùng trôi đi
13. Lau khô rồi, tay thơm ghê!
14. Bố trồng rau vừa về tới
15. Chuối thơm ơi, bố ăn nha
16. Khoan nào, khoan nào bố ơi!
17. Để con chỉ bố rửa tay
18. Xoa xoa xoa, hai lòng bàn tay
19. Xoa xoa xoa, hai mu bàn tay
20. Xoa xoa xoa, từng kẽ ngón tay
21. Xoa xoa xoa, hai ngón tay cái
22. Nước rào rào, vi trùng trôi đi
23. Lau khô rồi, tay thơm ghê!
24. Cả nhà tay sạch thơm tho
25. Giờ mình ăn chuối thôi nào
26. Măm măm măm, ngọt ghê là ngọt!
27. Xoa xoa xoa, hai lòng bàn tay
28. Xoa xoa xoa, hai mu bàn tay
29. Xoa xoa xoa, từng kẽ ngón tay
30. Xoa xoa xoa, hai ngón tay cái
31. Tay sạch rồi, hoan hô hoan hô!
32. Tạm biệt các bạn, nhớ rửa tay!
```

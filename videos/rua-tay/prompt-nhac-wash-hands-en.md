# Prompt nhạc: Wash Your Hands with Baby Buffalo

## 1. Tạo bài hát (Gemini → Tạo nhạc → bản đầy đủ)

```
Create a full-length, original children's song in English, titled "Wash Your Hands with Baby Buffalo".

Style: playful and bouncy, ukulele, marimba, hand claps, light drums and round bass. 112 BPM, 4/4, C major, steady tempo from start to end.
Vocals: one warm, cheerful young female lead singer. Every word must be easy to understand. A small group of children joins in on the chorus.
Melody: very simple, narrow range, easy for a 3-year-old to copy. All verses use the same melody. All choruses use the same melody and are the catchiest part.
Structure: short 4-second intro, then singing starts right away. No long solos, no spoken parts, no fade-out; finish on a clear final note.
Sing the lyrics exactly as written, in this order, one line at a time with a short breath between lines. Do not add, skip, translate or change any words. Words in square brackets are section labels, do not sing them.

Lyrics:
[Instrumental Intro]

[Verse 1]
Baby Buffalo plays in the mud
Uh-oh, look at my muddy hands!
Rumble, rumble, my tummy says
Yummy banana, time to eat!
Wait, wait, wait, my little one!
Wash your hands before you eat

[Chorus]
Scrub, scrub, scrub, palm to palm
Scrub, scrub, scrub, the backs of your hands
Scrub, scrub, scrub, between your fingers
Scrub, scrub, scrub, around your thumbs
Splash, splash, splash, bye-bye germs!
Dry them off, all clean and fresh!

[Verse 2]
Daddy's home from the garden now
Yummy banana, time to eat!
Wait, wait, wait, Daddy, please!
Let me show you how to wash

[Chorus]
Scrub, scrub, scrub, palm to palm
Scrub, scrub, scrub, the backs of your hands
Scrub, scrub, scrub, between your fingers
Scrub, scrub, scrub, around your thumbs
Splash, splash, splash, bye-bye germs!
Dry them off, all clean and fresh!

[Verse 3]
Clean, clean hands for everyone
Now it's time for bananas!
Yum, yum, yum, so sweet, so good!

[Chorus]
Scrub, scrub, scrub, palm to palm
Scrub, scrub, scrub, the backs of your hands
Scrub, scrub, scrub, between your fingers
Scrub, scrub, scrub, around your thumbs

[Outro]
Clean hands, clean hands, hip hip hooray!
Bye-bye, friends, wash your hands!
```

## 2. Lấy mốc giờ (chat Gemini mới, đính kèm MP3)

```
Nghe file nhạc đính kèm và ghi thời điểm bắt đầu hát của từng câu.
Dưới đây là 32 dòng theo đúng thứ tự. Trả về đúng 32 dòng, mỗi dòng dạng [mm:ss.xx]lời, trong một khối mã, không giải thích.
- Dòng 1 luôn là [00:00.00]. Dòng nhạc không lời thì chỉ ghi mốc giờ, để trống phần lời.
- Mốc giờ là lúc ca sĩ bật ra tiếng đầu tiên của câu, chính xác tới 0,1 giây, tăng dần.
- Nếu bài hát bỏ sót, thêm hoặc hát khác câu nào thì vẫn trả đủ 32 dòng, rồi ghi khác biệt bên dưới khối mã.

1. (nhạc không lời)
2. Baby Buffalo plays in the mud
3. Uh-oh, look at my muddy hands!
4. Rumble, rumble, my tummy says
5. Yummy banana, time to eat!
6. Wait, wait, wait, my little one!
7. Wash your hands before you eat
8. Scrub, scrub, scrub, palm to palm
9. Scrub, scrub, scrub, the backs of your hands
10. Scrub, scrub, scrub, between your fingers
11. Scrub, scrub, scrub, around your thumbs
12. Splash, splash, splash, bye-bye germs!
13. Dry them off, all clean and fresh!
14. Daddy's home from the garden now
15. Yummy banana, time to eat!
16. Wait, wait, wait, Daddy, please!
17. Let me show you how to wash
18. Scrub, scrub, scrub, palm to palm
19. Scrub, scrub, scrub, the backs of your hands
20. Scrub, scrub, scrub, between your fingers
21. Scrub, scrub, scrub, around your thumbs
22. Splash, splash, splash, bye-bye germs!
23. Dry them off, all clean and fresh!
24. Clean, clean hands for everyone
25. Now it's time for bananas!
26. Yum, yum, yum, so sweet, so good!
27. Scrub, scrub, scrub, palm to palm
28. Scrub, scrub, scrub, the backs of your hands
29. Scrub, scrub, scrub, between your fingers
30. Scrub, scrub, scrub, around your thumbs
31. Clean hands, clean hands, hip hip hooray!
32. Bye-bye, friends, wash your hands!
```

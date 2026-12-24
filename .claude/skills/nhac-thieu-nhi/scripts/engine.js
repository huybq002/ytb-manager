// Bộ vẽ: nền, nhân vật, động tác, đạo cụ. Mọi chuyển động tính theo phách (b) để khớp nhạc.
// Thêm riêng cho một bài: viết scenes.js cạnh song.json, vd  PROP.la = (g,b)=>{...}  BG.cho_que = (g,b)=>{...}
const W = 1920, H = 1080, TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const g0 = document.getElementById('c').getContext('2d');
const rnd = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const el = (g, x, y, rx, ry, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); g.fill(); };
const rr = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
const line = (g, pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const at = (g, x, y, s, r, f) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); f(g); g.restore(); };
const star = (g, x, y, r, c, rot = 0) => poly(g, [...Array(10).keys()].map(i => { const q = i % 2 ? r * .45 : r, a = rot - PI / 2 + i * PI / 5; return [x + cos(a) * q, y + sin(a) * q]; }), c);
const cloud = (g, x, y, s, c = '#fff') => { el(g, x, y, 90 * s, 46 * s, c); el(g, x - 60 * s, y + 14 * s, 60 * s, 36 * s, c); el(g, x + 65 * s, y + 12 * s, 66 * s, 38 * s, c); el(g, x + 10 * s, y - 30 * s, 56 * s, 46 * s, c); };
const sky = (g, a, z) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, a); q.addColorStop(1, z); g.fillStyle = q; g.fillRect(-300, -300, W + 600, H + 600); };

// ---------- NỀN ----------
const BG = {
  dong_lua(g, b) {
    sky(g, '#3fc1ff', '#c9f4ff'); el(g, 1640, 190, 105, 105, '#ffd93b');
    for (let i = 0; i < 12; i++) at(g, 1640, 190, 1, b * .12 + i * TAU / 12, h => rr(h, -10, -185, 20, 48, 10, '#ffd93b'));
    [[250, 180, 1.2], [860, 130, .9], [1250, 260, .7]].forEach(([x, y, s], i) => cloud(g, x + sin(b * .15 + i) * 30, y, s));
    el(g, 350, 800, 760, 270, '#7ed957'); el(g, 1500, 820, 860, 310, '#66cc4e');
    g.fillStyle = '#9be36a'; g.fillRect(-300, 760, W + 600, 700);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 34; i++) {
      const x = -60 + i * 62 + r * 27, y = 805 + r * 22, k = sin(b * PI / 2 + i * .5) * 9;
      line(g, [[x, y], [x + k, y - 46]], 9, ['#4fb342', '#5cc24c', '#6fd05a'][r]); el(g, x + k, y - 50, 8, 15, '#ffd34d', k * .03);
    }
    rr(g, -300, 870, W + 600, 500, 0, '#f2c477'); rr(g, -300, 870, W + 600, 20, 0, '#dca95b');
  },
  phong_tam(g, b) {
    g.fillStyle = '#7fe0e6'; g.fillRect(-300, -300, W + 600, H + 600);
    for (let y = -1; y < 6; y++) for (let x = -2; x < 15; x++) rr(g, x * 160 + 6, y * 160 + 6, 148, 148, 18, (x + y) % 2 ? '#93e9ec' : '#a9f1f0');
    rr(g, -300, 850, W + 600, 600, 0, '#ffb35c'); rr(g, -300, 850, W + 600, 22, 0, '#f0953a');
    rr(g, 130, 130, 330, 400, 165, '#fff'); rr(g, 160, 160, 270, 340, 135, '#d9f6ff'); line(g, [[210, 330], [320, 220]], 18, '#fff');
    rr(g, 1480, 560, 520, 300, 70, '#fff'); rr(g, 1450, 540, 600, 56, 28, '#f3f6ff');
    for (let i = 0; i < 9; i++) el(g, 1510 + i * 60, 535 - 14 * Math.abs(sin(b * PI / 2 + i)), 42, 36, '#eefcff');
  },
  bien(g, b) {
    sky(g, '#1fb6f2', '#0b63c4');
    for (let i = 0; i < 5; i++) { g.globalAlpha = .13; poly(g, [[150 + i * 420, -50], [330 + i * 420, -50], [160 + i * 420 + sin(b * .3 + i) * 60, 1000], [-90 + i * 420, 1000]], '#fff'); g.globalAlpha = 1; }
    for (let i = 0; i < 26; i++) { const y = 1000 - ((b * 45 + rnd(i) * 1100) % 1100); g.globalAlpha = .5; el(g, rnd(i + 40) * W + sin(b + i) * 18, y, 8 + rnd(i + 9) * 16, 8 + rnd(i + 9) * 16, '#dff8ff'); g.globalAlpha = 1; }
    rr(g, -300, 880, W + 600, 500, 0, '#ffd98a'); el(g, 300, 890, 380, 60, '#ffd98a'); el(g, 1500, 890, 500, 70, '#ffd98a');
    [[110, '#ff6b8b'], [1790, '#ff8b3d'], [1650, '#b86bff'], [250, '#35d08f']].forEach(([x, c], k) => { for (let i = -1; i < 2; i++) line(g, [[x, 900], [x + i * 40 + sin(b * PI / 2 + k) * 14, 760 - (i ? 0 : 60)]], 32, c); });
  },
  dem(g, b) {
    sky(g, '#1a1f6b', '#5b4bc4');
    for (let i = 0; i < 40; i++) star(g, rnd(i) * W, rnd(i + 60) * 620, 7 + 9 * Math.abs(sin(b * .8 + i)), '#ffe98a');
    el(g, 1560, 220, 120, 120, '#fff3b0'); el(g, 1610, 190, 100, 100, '#262a7d');
    el(g, 400, 960, 800, 220, '#3a3aa0'); el(g, 1500, 980, 850, 250, '#4643b3'); rr(g, -300, 900, W + 600, 500, 0, '#5450c4');
  },
  san_choi(g, b) {   // nền tia xoay, hợp điệp khúc
    const [a, z] = Math.floor(b / 8) % 2 ? ['#ff8fc0', '#ff9fcb'] : ['#ffc933', '#ffd65c'];
    g.fillStyle = a; g.fillRect(-300, -300, W + 600, H + 600);
    for (let i = 0; i < 12; i++) { const q = b * .05 + i * TAU / 12; poly(g, [[960, 560], [960 + cos(q) * 1900, 560 + sin(q) * 1900], [960 + cos(q + .26) * 1900, 560 + sin(q + .26) * 1900]], z); }
    for (let i = 0; i < 14; i++) star(g, rnd(i + 3) * W, (rnd(i + 21) * 800 + b * 14) % 860, 20 + 12 * Math.abs(sin(b * PI / 2 + i)), i % 2 ? '#fff' : '#7ee0ff', b * .1);
    el(g, 960, 1050, 1300, 230, '#fff'); el(g, 960, 1070, 1300, 220, '#ffeeb8');
  },
  thanh_pho(g, b) {
    sky(g, '#6fd3ff', '#e4faff'); cloud(g, 400 + b * 4 % 200, 160, 1.1); cloud(g, 1300 - b * 3 % 200, 220, .8);
    ['#ff9f7a', '#7ad0ff', '#ffd166', '#b79bff', '#7fe0a5', '#ff8fb0', '#7ad0ff'].forEach((c, i) => {
      const h = 330 + rnd(i) * 260, x = -20 + i * 285; rr(g, x, 800 - h, 260, h + 60, 20, c);
      for (let y = 0; y < 4; y++) for (let k = 0; k < 3; k++) if (840 - h + y * 100 < 740) rr(g, x + 32 + k * 72, 840 - h + y * 100, 48, 58, 8, (i + y + k) % 3 ? '#fff6c9' : '#fff');
    });
    rr(g, -300, 800, W + 600, 90, 0, '#8bd96b'); rr(g, -300, 880, W + 600, 500, 0, '#6b7285');
    for (let i = -1; i < 9; i++) rr(g, i * 260 - (b * 60) % 260, 1000, 140, 18, 9, '#fff');
  },
  phong_ngu(g, b) {
    g.fillStyle = '#8d86e8'; g.fillRect(-300, -300, W + 600, H + 600);
    for (let i = 0; i < 20; i++) star(g, (i % 7) * 300 + (Math.floor(i / 7) % 2) * 150, 130 + Math.floor(i / 7) * 220, 24, '#9c96f0');
    rr(g, 130, 130, 420, 380, 40, '#fff'); rr(g, 155, 155, 370, 330, 26, '#2a3291'); el(g, 400, 270, 55, 55, '#ffeea0'); for (let i = 0; i < 6; i++) star(g, 200 + rnd(i) * 280, 190 + rnd(i + 5) * 260, 12, '#fff');
    rr(g, -300, 860, W + 600, 500, 0, '#ffb88a'); el(g, 960, 960, 760, 90, '#ff8f9e'); rr(g, 1420, 560, 460, 330, 40, '#ffd166'); rr(g, 1440, 620, 420, 240, 40, '#7ee0ff');
  },
  rung(g, b) {
    sky(g, '#b6f04e', '#7fdc3f');
    for (let i = 0; i < 9; i++) { const x = i * 250 - 40; rr(g, x, 200, 60, 700, 26, i % 2 ? '#a8622a' : '#bf7434'); for (let k = 0; k < 5; k++) at(g, x + 30, 210, 1, -1.9 + k * .75 + sin(b * PI / 4 + i) * .05, h => el(h, 0, -120, 46, 150, k % 2 ? '#2fae4d' : '#45c65b')); }
    rr(g, -300, 860, W + 600, 500, 0, '#48b84c'); for (let i = 0; i < 16; i++) el(g, i * 130, 870, 90, 46 + rnd(i) * 30, '#3aa544');
  },
};

// ---------- NHÂN VẬT ----------  Gia đình Nghé (trâu con). Đổi màu, phụ kiện ở đây để có dàn nhân vật riêng.
const CAST = {
  nghe: { c: '#6f8df7', d: '#5674e0', l: '#dbe5ff', horn: .6, s: .82, acc: 'yem' },
  me: { c: '#ff8fb3', d: '#ee7199', l: '#ffe3ec', horn: .8, s: 1, acc: 'no' },
  bo: { c: '#35b9a6', d: '#209c8b', l: '#d3f6ef', horn: 1.15, s: 1.12, acc: 'khan' },
  ba: { c: '#b98cf0', d: '#a073dc', l: '#efe2ff', horn: .85, s: .98, acc: 'non' },
  ong: { c: '#f5a34a', d: '#dd8a30', l: '#ffecd2', horn: 1.2, s: 1.02, acc: 'kinh' },
};
// động tác: nhận phách b -> tư thế {al, ar: góc tay trái/phải (0 = xuôi, dương = giơ ra ngoài), y, tilt, fl, fr, ...}
const bounce = b => Math.abs(sin(b * PI));
const ACT = {
  dung: b => ({ al: .5, ar: .5, y: 6 * bounce(b / 2) }),
  nhay: b => ({ al: 1.5 + 1.1 * sin(b * PI), ar: 1.5 - 1.1 * sin(b * PI), y: 34 * bounce(b), tilt: .09 * sin(b * PI), fl: 26 * Math.max(0, sin(b * PI)), fr: 26 * Math.max(0, -sin(b * PI)) }),
  vay: b => ({ al: .5, ar: 2.5 + .4 * sin(b * TAU), y: 14 * bounce(b), tilt: .04 * sin(b * PI) }),
  vo_tay: b => { const k = bounce(b); return { al: .3, ar: .3, clap: 1 - k, y: 16 * k }; },
  giam_chan: b => ({ al: .8, ar: .8, y: 0, fl: 60 * Math.max(0, sin(b * PI)), fr: 60 * Math.max(0, -sin(b * PI)), tilt: .08 * sin(b * PI) }),
  lac: b => ({ al: 1.2, ar: 1.2, y: 8 * bounce(b), tilt: .16 * sin(b * PI), sway: 34 * sin(b * PI) }),
  nhay_cao: b => ({ al: 2.5, ar: 2.5, y: 130 * bounce(b / 2), fl: 10, fr: 10 }),
  xoa_tay: b => ({ rub: sin(b * TAU), y: 10 * bounce(b), tilt: .03 * sin(b * PI) }),
  danh_rang: b => ({ al: .6, brush: sin(b * TAU), y: 10 * bounce(b), smile: 1 }),
  an: b => ({ al: .6, eat: sin(b * PI), y: 10 * bounce(b) }),
  chi: b => ({ al: .5, ar: 1.75 + .1 * sin(b * TAU), y: 14 * bounce(b) }),
  khoc: b => ({ al: 2.35, ar: 2.35, y: 4 * bounce(b), cry: 1, tilt: .03 * sin(b * TAU) }),
  so: b => ({ al: 2.4, ar: 2.4, y: 0, sway: 5 * sin(b * TAU * 2), scared: 1 }),
  ngu: b => ({ al: .3, ar: .3, y: 5 * sin(b * PI / 4), sleep: 1, tilt: .1 }),
  chay: b => ({ al: 1 + sin(b * TAU) * .8, ar: 1 - sin(b * TAU) * .8, y: 26 * bounce(b * 2), fl: 46 * Math.max(0, sin(b * TAU)), fr: 46 * Math.max(0, -sin(b * TAU)), tilt: .1 }),
};
function char(g, who, x, y, s, b, act, mouth, prop) {
  const k = CAST[who]; if (!k) throw new Error('không có nhân vật: ' + who);
  if (!ACT[act]) throw new Error('không có động tác: ' + act);
  const p = ACT[act](b); s *= k.s;
  el(g, x, y + 8, 150 * s * (1 - (p.y || 0) / 420), 24 * s, 'rgba(20,20,60,.18)');
  g.save(); g.translate(x + (p.sway || 0) * s, y); g.scale(s, s);
  [[-1, p.fl], [1, p.fr]].forEach(([q, f]) => { const up = (f || 0) + (p.y || 0); rr(g, q * 50 - 34, -95 - up, 68, 95, 30, k.d); rr(g, q * 50 - 38, -34 - up, 76, 36, 16, '#5a4636'); });
  g.translate(0, -(p.y || 0)); g.rotate(p.tilt || 0);
  const w = sin(b * PI) * .5; line(g, [[95, -120], [150, -140 - w * 30], [172, -190 - w * 50]], 16, k.d); el(g, 174, -200 - w * 52, 18, 26, '#5a4636', .3);
  el(g, 0, -165, 118, 122, k.c); el(g, 0, -150, 78, 88, k.l);
  if (k.acc === 'yem') { rr(g, -62, -185, 124, 105, 34, '#ffcf3f'); star(g, 0, -132, 34, '#ff6b6b'); }
  if (k.acc === 'khan') { rr(g, -92, -262, 184, 44, 22, '#ff6b4a'); rr(g, 30, -240, 40, 88, 14, '#ff6b4a'); }
  const arm = (q, a) => { const sx = q * 92, sy = -215, ex = sx + q * sin(a) * 105, ey = sy + cos(a) * 105; line(g, [[sx, sy], [ex, ey]], 46, k.d); el(g, ex, ey, 32, 32, '#5a4636'); return [ex, ey]; };
  // đầu
  const head = () => {
    const hy = -345; g.save(); g.translate(0, hy); g.rotate(-(p.tilt || 0) * .5 + .03 * sin(b * PI));
    [-1, 1].forEach(q => { at(g, q * 140, -10, 1, q * (.35 + .12 * sin(b * PI)), h => { el(h, 0, 0, 58, 32, k.d); el(h, 0, 2, 38, 18, '#ffc2cf'); });
      g.save(); g.scale(q, 1); g.translate(78, -88); g.scale(k.horn, k.horn); g.fillStyle = '#fff1c9'; g.beginPath(); g.moveTo(-26, 8); g.quadraticCurveTo(70, 0, 62, -92); g.quadraticCurveTo(112, 30, 10, 46); g.fill(); g.restore(); });
    el(g, 0, 0, 142, 122, k.c);
    if (who === 'nghe') { el(g, -14, -118, 14, 30, k.d, -.4); el(g, 12, -122, 14, 34, k.d, .25); }
    const blink = (b + k.s * 7) % 9 < .22;
    [-1, 1].forEach(q => {
      const ex = q * 58, ey = -18;
      if (p.sleep || blink) { g.strokeStyle = '#23233f'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey, 22, .15 * PI, .85 * PI); g.stroke(); }
      else if (p.cry) line(g, [[ex + q * 22, ey - 14], [ex - q * 14, ey + 2], [ex + q * 22, ey + 16]], 9, '#23233f');
      else { el(g, ex, ey, p.scared ? 38 : 32, p.scared ? 42 : 36, p.scared ? '#fff' : '#23233f'); if (p.scared) el(g, ex, ey, 12, 13, '#23233f'); else { el(g, ex - 9, ey - 13, 12, 13, '#fff'); el(g, ex + 11, ey + 12, 6, 6, '#fff'); } }
      if (p.cry) { const u = (b * .9 + (q > 0 ? .4 : 0)) % 1; el(g, ex + q * (18 + 60 * u), ey + 24 + 120 * u * u, 13, 18, '#6fd6ff'); }
      if (who === 'me' || who === 'ba') [[.9, 0], [.4, 1]].forEach(([a]) => line(g, [[ex + q * 28 * cos(a), ey - 30 * sin(a)], [ex + q * 46 * cos(a), ey - 48 * sin(a)]], 6, '#23233f'));
      el(g, q * 104, 36, 25, 17, 'rgba(255,150,175,.85)');
    });
    el(g, 0, 58, 98, 60, k.l); [-1, 1].forEach(q => el(g, q * 30, 34, 9, 12, k.d));
    const m = p.sleep ? .12 : p.cry ? .55 + .2 * sin(b * TAU) : mouth;
    if (p.smile) { rr(g, -44, 58, 88, 36, 18, '#fff'); line(g, [[-40, 76], [40, 76]], 4, '#b9c4dd'); }
    else if (m > .1) { g.save(); g.beginPath(); g.ellipse(0, 66, 26 + 14 * m, 6 + 34 * m, 0, 0, TAU); g.fillStyle = '#8f1f3d'; g.fill(); g.clip(); el(g, 0, 78 + 24 * m, 26, 18, '#ff7a90'); g.restore(); }
    else if (p.scared) el(g, 0, 68, 24, 14 + 4 * sin(b * TAU * 2), '#8f1f3d');
    else { g.strokeStyle = '#23233f'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(0, 54, 28, .15 * PI, .85 * PI); g.stroke(); }
    if (k.acc === 'no') at(g, 62, -112, 1, .3, h => { el(h, -30, 0, 32, 22, '#ffd23f', .4); el(h, 30, 0, 32, 22, '#ffd23f', -.4); el(h, 0, 0, 14, 14, '#ff9f1c'); });
    if (k.acc === 'non') { poly(g, [[-190, -78], [0, -232], [190, -78]], '#ffe39a'); el(g, 0, -78, 190, 20, '#f2c65f'); line(g, [[-95, -153], [95, -153]], 5, '#f2c65f'); }
    if (k.acc === 'kinh') { [-1, 1].forEach(q => { g.strokeStyle = '#7a4a1e'; g.lineWidth = 9; g.beginPath(); g.arc(q * 58, -18, 48, 0, TAU); g.stroke(); }); line(g, [[-10, -18], [10, -18]], 9, '#7a4a1e'); el(g, -34, 40, 40, 16, '#fff', -.2); el(g, 34, 40, 40, 16, '#fff', .2); }
    g.restore();
  };
  head();
  const held = (hx, hy, r = 0, z = .55) => prop && at(g, hx, hy, z, r, h => PROP[prop](h, b));
  if (p.rub !== undefined) { const o = p.rub * 20; line(g, [[-92, -215], [-22, -150 + o]], 46, k.d); line(g, [[92, -215], [22, -150 - o]], 46, k.d); el(g, -14, -148 + o, 34, 30, '#5a4636'); el(g, 14, -148 - o, 34, 30, '#5a4636'); for (let i = 0; i < 9; i++) { const u = (b * .4 + i / 9) % 1; g.globalAlpha = .9 * (1 - u); el(g, (rnd(i) - .5) * 170, -140 - u * 150, 12 + 16 * rnd(i + 4), 12 + 16 * rnd(i + 4), '#fff'); g.globalAlpha = 1; } }
  else if (p.brush !== undefined) { arm(-1, p.al); const o = p.brush * 24; line(g, [[92, -215], [150, -200], [110 + o, -268]], 44, k.d); rr(g, -10 + o, -280, 130, 18, 9, '#ff5c8a'); rr(g, -12 + o, -300, 46, 24, 6, '#fff'); el(g, 112 + o, -270, 32, 32, '#5a4636'); for (let i = 0; i < 4; i++) el(g, -30 + i * 20 + o * .4, -258 + (i % 2) * 8, 13, 11, '#fff'); }
  else if (p.eat !== undefined) { arm(-1, p.al); const o = p.eat * 20; line(g, [[92, -215], [140, -190], [84, -238 + o]], 44, k.d); held(66, -262 + o); el(g, 84, -240 + o, 30, 30, '#5a4636'); }
  else if (p.clap !== undefined) { const o = 20 + 80 * p.clap; [-1, 1].forEach(q => { line(g, [[q * 92, -215], [q * o, -190]], 46, k.d); el(g, q * o, -192, 32, 32, '#5a4636'); }); if (p.clap < .25) for (let i = 0; i < 6; i++) { const a = i * TAU / 6; line(g, [[cos(a) * 50, -192 + sin(a) * 50], [cos(a) * 78, -192 + sin(a) * 78]], 9, '#fff'); } }
  else { arm(-1, p.al); const [hx, hy] = arm(1, p.ar); held(hx + 10, hy - 30); }
  if (p.sleep) ['Z', 'z', 'z'].forEach((z, i) => { const u = (b * .15 + i / 3) % 1; g.globalAlpha = 1 - u; text(g, z, 130 + 60 * u, -430 - 130 * u, 50 + 26 * i, '#fff', '#4a46a8'); g.globalAlpha = 1; });
  g.restore();
}

// ---------- ĐẠO CỤ ---------- vẽ quanh gốc (0,0), cỡ khoảng 200
const face = (g, y = 0, s = 1) => { [-1, 1].forEach(q => { el(g, q * 26 * s, y, 13 * s, 15 * s, '#23233f'); el(g, q * 26 * s - 4 * s, y - 5 * s, 5 * s, 5 * s, '#fff'); }); g.strokeStyle = '#23233f'; g.lineWidth = 6 * s; g.lineCap = 'round'; g.beginPath(); g.arc(0, y + 14 * s, 14 * s, .1 * PI, .9 * PI); g.stroke(); };
const wheel = (g, x, b) => { el(g, x, 55, 34, 34, '#2d3047'); el(g, x, 55, 15, 15, '#ffd23f'); line(g, [[x, 55], [x + cos(b * 4) * 13, 55 + sin(b * 4) * 13]], 5, '#2d3047'); };
const PROP = {
  xa_phong(g) { rr(g, -85, -50, 170, 100, 44, '#ff9fd0'); rr(g, -60, -36, 120, 40, 20, '#ffc4e2'); face(g, 4); [[-80, -62], [60, -74], [92, -30]].forEach(([x, y]) => el(g, x, y, 22, 22, '#fff')); },
  ban_chai(g) { rr(g, -110, -12, 220, 26, 13, '#38b6ff'); rr(g, -108, -48, 74, 40, 10, '#fff'); },
  vi_trung(g, b) { for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + sin(b * PI) * .1; line(g, [[0, 0], [cos(a) * 96, sin(a) * 96]], 18, '#5fa62c'); el(g, cos(a) * 96, sin(a) * 96, 14, 14, '#5fa62c'); } el(g, 0, 0, 74, 74, '#8fd943'); el(g, -26, -10, 20, 22, '#fff'); el(g, 26, -10, 20, 22, '#fff'); el(g, -22, -8, 9, 10, '#23233f'); el(g, 22, -8, 9, 10, '#23233f'); line(g, [[-46, -40], [-12, -28]], 9, '#3b6d18'); line(g, [[46, -40], [12, -28]], 9, '#3b6d18'); el(g, 0, 32, 22, 12, '#3b6d18'); },
  bong_bong(g, b) { g.globalAlpha = .55; el(g, 0, 0, 80, 80, '#d8f7ff'); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 78, 0, TAU); g.stroke(); el(g, -30, -32, 18, 12, '#fff', -.7); },
  chuoi(g) { g.strokeStyle = '#ffd23f'; g.lineWidth = 56; g.lineCap = 'round'; g.beginPath(); g.arc(0, -70, 100, .2 * PI, .8 * PI); g.stroke(); el(g, -84, -8, 12, 12, '#7a5a1e'); },
  tao(g) { el(g, -28, 10, 62, 70, '#ff4d5e'); el(g, 28, 10, 62, 70, '#ff4d5e'); rr(g, -6, -92, 12, 40, 6, '#7a4a1e'); el(g, 32, -72, 32, 15, '#58c04e', -.4); face(g, 4); },
  ca_rot(g) { poly(g, [[-52, -50], [52, -50], [0, 105]], '#ff8b2e'); el(g, 0, -50, 52, 26, '#ff8b2e'); [-.5, 0, .5].forEach(a => at(g, 0, -60, 1, a, h => el(h, 0, -36, 14, 44, '#4fb342'))); face(g, -22, .8); },
  sua(g) { rr(g, -58, -80, 116, 170, 20, '#eaf7ff'); rr(g, -58, -30, 116, 120, 20, '#fff'); face(g, 26); },
  bong(g, b) { el(g, 0, 0, 80, 80, '#ff5964'); at(g, 0, 0, 1, b * 1.2, h => { rr(h, -80, -14, 160, 28, 14, '#fff'); el(h, 0, 0, 24, 24, '#ffd23f'); }); },
  oto(g, b) { rr(g, -120, -30, 240, 80, 30, '#ff5964'); rr(g, -70, -90, 140, 80, 34, '#ff5964'); rr(g, -52, -76, 104, 50, 20, '#d8f7ff'); face(g, -54, .7); el(g, 112, 4, 12, 14, '#fff3a0'); wheel(g, -65, b); wheel(g, 65, b); },
  xe_buyt(g, b) { rr(g, -150, -100, 300, 150, 32, '#ffc933'); for (let i = 0; i < 3; i++) rr(g, -128 + i * 88, -78, 74, 56, 14, '#d8f7ff'); rr(g, -150, -4, 300, 14, 0, '#ff8b2e'); wheel(g, -85, b); wheel(g, 85, b); },
  xe_cuu_hoa(g, b) { rr(g, -150, -50, 300, 100, 22, '#f0382e'); rr(g, 60, -104, 92, 90, 20, '#f0382e'); rr(g, 78, -90, 60, 46, 12, '#d8f7ff'); rr(g, -150, -84, 200, 14, 6, '#e8e8ef'); rr(g, -150, -60, 200, 10, 5, '#e8e8ef'); for (let i = 0; i < 5; i++) rr(g, -140 + i * 42, -84, 10, 32, 4, '#e8e8ef'); el(g, 106, -114, 18, 15, Math.floor(b * 2) % 2 ? '#4db7ff' : '#ffe04d'); wheel(g, -85, b); wheel(g, 95, b); },
  giuong(g) { rr(g, -150, -20, 300, 80, 20, '#ff8fb3'); rr(g, -140, -56, 90, 50, 22, '#fff'); },
  sao(g, b) { star(g, 0, 0, 122, '#fff', sin(b * PI / 2) * .15); star(g, 0, 0, 95, '#ffb81f', sin(b * PI / 2) * .15); face(g, -2, .9); },
  tim(g, b) { const k = 1 + .08 * bounce(b); g.save(); g.scale(k, k); el(g, -36, -20, 46, 46, '#ff4d7d'); el(g, 36, -20, 46, 46, '#ff4d7d'); poly(g, [[-78, 0], [78, 0], [0, 88]], '#ff4d7d'); g.restore(); },
  qua(g) { rr(g, -80, -50, 160, 130, 16, '#38c6a6'); rr(g, -92, -74, 184, 44, 14, '#2fa98d'); rr(g, -14, -74, 28, 154, 0, '#ffd23f'); el(g, -28, -88, 32, 18, '#ffd23f', .4); el(g, 28, -88, 32, 18, '#ffd23f', -.4); },
};

// ---------- CHỮ, KHUNG HÌNH ----------
function text(g, s, x, y, size, fill, stroke, align = 'center') { g.font = `${size}px BVP`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = stroke; g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y); }
function lyric(g, L, t) {
  if (!L.words.length) return;
  let size = 82; g.font = `${size}px BVP`; const full = L.words.map(w => w[0]).join(' ');
  while (g.measureText(full).width > 1640 && size > 44) g.font = `${--size}px BVP`;
  const sp = g.measureText(' ').width; let x = W / 2 - g.measureText(full).width / 2;
  for (const [w, a, z] of L.words) {
    g.font = `${size}px BVP`; const q = g.measureText(w).width, on = t >= a, pop = on && t < z + .06 ? sin(PI * Math.min(1, (t - a) / Math.max(.12, z - a))) : 0;
    text(g, w, x + q / 2, 985 - 16 * pop, size * (1 + .08 * pop), on ? '#ffe14d' : '#fff', '#26235c'); x += q + sp;
  }
}
const LAYOUT = { 1: [[960, 1]], 2: [[640, .95], [1280, .95]], 3: [[450, .85], [960, .92], [1470, .85]], 4: [[330, .74], [750, .8], [1170, .8], [1590, .74]], 5: [[250, .66], [605, .72], [960, .78], [1315, .72], [1670, .66]] };
const CAM = { toan: [1, 960, 540], trung: [1.22, 960, 600], can: [1.45, 960, 610], trai: [1.35, 700, 600], phai: [1.35, 1220, 600] };
function scene(g, L, t, beat, singing) {
  const b = beat, u = (t - L.start) / (L.end - L.start), n = L.cast.length;
  if (!BG[L.bg]) throw new Error('không có nền: ' + L.bg);
  if (!CAM[L.cam]) throw new Error('không có cỡ cảnh: ' + L.cam);
  if (n > 5) throw new Error('tối đa 5 nhân vật một cảnh');
  const [z, cx, cy] = CAM[L.cam], zz = z * (1 + .035 * u) * (1 + .012 * Math.max(0, 1 - (b % 1) * 3));
  g.save(); g.translate(W / 2, H / 2); g.scale(zz, zz); g.translate(-cx, -cy);
  BG[L.bg](g, b);
  (L.items || []).forEach((it, i, all) => {   // đạo cụ bay hai bên và phía trên nhân vật
    if (!PROP[it]) throw new Error('không có đạo cụ: ' + it);
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), x = 960 + side * (n < 2 ? 520 + 170 * (row % 2) : 790) , y = 330 + row * 230;
    const k = ease((t - L.start - i * .12) / .3); at(g, x, y + 22 * sin(b * PI / 2 + i), k * 1.15, .1 * sin(b * PI / 2 + i), h => PROP[it](h, b + i));
  });
  (LAYOUT[n] || []).forEach(([x, s], i) => char(g, L.cast[i], x, 930, s * 1.18, b + i * .0, L.act[i % L.act.length], singing, L.hold));
  g.restore();
}
function mouthAt(L, t) { const w = L.words.find(w => t >= w[1] && t < w[2]); return w ? .25 + .75 * sin(PI * (t - w[1]) / (w[2] - w[1])) : 0; }
function frame(T, t, q = .92) {
  const g = g0, i = Math.max(0, T.lines.findIndex(L => t < L.end)), L = T.lines[t >= T.lines.at(-1).end ? T.lines.length - 1 : i], b = (t - T.offset) * T.bpm / 60;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  try { scene(g, L, t, b, mouthAt(L, t)); } catch (e) { throw new Error(`đoạn '${L.section}', câu '${L.text}': ${e.message}`); }
  if (L.card) { const k = ease((t - L.start) / .5); at(g, 960, 215, .6 + .4 * k, -.03 * sin(b * PI / 2), h => { h.globalAlpha = k; let s = 130; h.font = s + 'px BVP'; while (h.measureText(L.card).width > 1650) h.font = --s + 'px BVP'; text(h, L.card, 0, 0, s, '#ffe14d', '#e0336f'); }); }
  lyric(g, L, t);
  if (T.logo) { text(g, T.logo, 1870, 62, 40, '#fff', '#e0336f', 'right'); }
  const next = T.lines[T.lines.indexOf(L) + 1];   // chuyển đoạn: hình tròn khép/mở
  const near = L.wipe && t - L.start < .28 ? (t - L.start) / .28 : next && next.wipe && L.end - t < .28 ? (L.end - t) / .28 : 1;
  if (near < 1) { g.fillStyle = '#ff5c9a'; g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H / 2, 1120 * ease(near), 0, TAU, true); g.fill(); }
  return document.getElementById('c').toDataURL('image/jpeg', q);
}
function thumb(T) {   // chữ to 1-3 từ, một nhân vật phóng to, một vật gây tò mò
  const g = g0, c = Object.assign({ bg: 'san_choi', cast: ['nghe'], act: ['nhay'], items: [], text: '' }, T.thumbnail);
  g.setTransform(1, 0, 0, 1, 0, 0); BG[c.bg](g, 1.3);
  c.items.slice(0, 3).forEach((it, i) => at(g, [1560, 1260, 1700][i], [620, 880, 950][i], [2.3, 1.3, 1.2][i], .1, h => PROP[it](h, 1.3)));
  c.cast.slice(0, 2).forEach((w, i) => char(g, w, 620 + i * 560, 1060, 1.95 - i * .5, 1.3, c.act[i % c.act.length], .9, c.hold));
  if (c.text) { let s = 200; g.font = s + 'px BVP'; while (g.measureText(c.text).width > 1000) g.font = --s + 'px BVP'; text(g, c.text, 1340, 200, s, '#fff', '#e0336f'); }
  return document.getElementById('c').toDataURL('image/jpeg', .95);
}

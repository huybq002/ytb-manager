// node render.cjs <song.json>            -> out/<tên>.mp4
// node render.cjs <song.json> --stills   -> out/<tên>_stills_N.jpg  (1 khung mỗi câu)
// node render.cjs <song.json> --thumb    -> out/<tên>_thumb.jpg     (1280x720)
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, execFileSync } = require('child_process');
const { createRequire } = require('module');
let pw; for (const r of [require, createRequire(path.join(process.cwd(), 'x.js'))]) { try { pw = pw || r('playwright'); } catch (e) {} }
if (!pw) { console.error('LỖI: thiếu Playwright. Chạy: npm install playwright && npx playwright install chromium'); process.exit(1); }
const FPS = 30, file = process.argv.slice(2).find(a => !a.startsWith('--')), has = f => process.argv.includes(f);
if (!file) { console.error('Dùng: node render.cjs <song.json> [--stills|--thumb]'); process.exit(1); }
(async () => {
  const dir = path.dirname(path.resolve(file)), name = path.basename(file, '.json'), build = path.join(dir, 'build', name), out = path.join(dir, 'out');
  const T = JSON.parse(fs.readFileSync(path.join(build, 'timeline.json'), 'utf8'));
  const song = JSON.parse(fs.readFileSync(file, 'utf8'));
  T.thumbnail = song.thumbnail;
  fs.mkdirSync(out, { recursive: true });
  const br = await pw.chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const font = fs.readFileSync(path.join(__dirname, '..', 'assets', 'BeVietnamPro-ExtraBold.ttf')).toString('base64');
  const page = async () => {
    const p = await br.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.setContent(`<style>@font-face{font-family:BVP;src:url(data:font/ttf;base64,${font})}</style><canvas id="c" width="1920" height="1080"></canvas>`);
    await p.evaluate(() => document.fonts.load('40px BVP'));
    await p.addScriptTag({ path: path.join(__dirname, 'engine.js') });
    const extra = path.join(dir, 'scenes.js'); if (fs.existsSync(extra)) await p.addScriptTag({ path: extra });
    if (errs.length) throw new Error('mã vẽ lỗi: ' + errs.join('; '));
    await p.evaluate(x => { window.T = x; }, T); return p;
  };
  const buf = u => Buffer.from(u.split(',')[1], 'base64');
  const shot = async (p, t) => buf(await p.evaluate(x => frame(T, x), t));
  if (has('--thumb')) {
    const f = path.join(out, name + '_thumb.jpg');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', '-', '-vf', 'scale=1280:720', '-q:v', '2', f], { input: buf(await (await page()).evaluate(() => thumb(T))) });
    console.log('XONG:', f);
  } else if (has('--stills')) {
    const p = await page(), tmp = path.join(build, 'stills'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    for (const f of fs.readdirSync(out)) if (f.startsWith(name + '_stills_')) fs.rmSync(path.join(out, f));
    for (const [i, L] of T.lines.entries()) fs.writeFileSync(path.join(tmp, String(i).padStart(4, '0') + '.jpg'), await shot(p, L.start + (L.end - L.start) * .6));
    for (let k = 0; k * 18 < T.lines.length; k++) {
      const f = path.join(out, `${name}_stills_${k + 1}.jpg`);
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-start_number', String(k * 18), '-i', path.join(tmp, '%04d.jpg'), '-vf', 'scale=640:360,tile=3x6', '-frames:v', '1', '-update', '1', f]);
      console.log('XONG:', f);
    }
  } else {
    const N = Math.round(T.dur * FPS), n = Math.min(4, os.cpus().length), parts = [];
    await Promise.all([...Array(n).keys()].map(async k => {
      const a = Math.floor(N * k / n), z = Math.floor(N * (k + 1) / n), seg = path.join(build, `seg${k}.mp4`); parts[k] = seg;
      const p = await page();
      const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', seg], { stdio: ['pipe', 'inherit', 'inherit'] });
      const closed = new Promise(r => ff.on('close', r));
      for (let i = a; i < z; i++) if (!ff.stdin.write(await shot(p, i / FPS))) await new Promise(r => ff.stdin.once('drain', r));
      ff.stdin.end(); if (await closed) throw new Error('ffmpeg lỗi ở phần ' + k);
    }));
    const lst = path.join(build, 'segs.txt'), f = path.join(out, name + '.mp4'); fs.writeFileSync(lst, parts.map(p => `file '${path.basename(p)}'\n`).join(''));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-i', path.join(build, 'mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(T.dur), '-movflags', '+faststart', f]);
    parts.forEach(p => fs.rmSync(p)); console.log(`XONG: ${f} (${T.dur.toFixed(1)} giây)`);
  }
  await br.close();
})().catch(e => { console.error('LỖI:', e.message.split('\n')[0]); process.exit(1); });

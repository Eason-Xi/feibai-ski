// 逐镜头渲染成无损片段。node render.mjs 宽 输出目录 [镜头…]   N=8 固定子帧数（预览用），不写就按画面移动快慢自动定
import { open, FF } from './browser.mjs'; import { spawn } from 'child_process'; import { mkdirSync, writeFileSync, renameSync, existsSync } from 'fs';
const [, , W, dir, ...only] = process.argv, w = +W, h = Math.round(w * 9 / 16), n = +(process.env.N || 0) || undefined; mkdirSync(dir, { recursive: true });
const s = await open(w, h, {}); const all = await s.p.evaluate(() => film.shots()); writeFileSync(dir + '/shots.json', JSON.stringify(all)); const todo = all.filter((q) => (only.length ? only.includes(q.id) : process.env.RESUME ? !existsSync(`${dir}/${q.id}.json`) : true)); const T0 = Date.now(); let done = 0;
for (const q of todo) {
  const tmp = `${dir}/${q.id}.part.mkv`, ff = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', '60', '-blocksize', String(w * h * 4), '-i', '-', '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', '-pix_fmt', 'rgb24', '-g', '30', tmp], { stdio: ['pipe', 'inherit', 'inherit'] }); const end = new Promise((ok, no) => ff.on('close', (c) => (c ? no(new Error('ffmpeg ' + c)) : ok()))); let want = 0;
  s.ref.onFrame = (b, f) => new Promise((ok, no) => { if (f !== want++ || b.length !== w * h * 4) return no(new Error(`第 ${f} 帧不对：应是 ${want - 1}，长度 ${b.length}`)); if (ff.stdin.write(b)) ok(); else ff.stdin.once('drain', ok); });
  const r = await s.p.evaluate(([id, a, b, n]) => film.roll(id, a, b, n), [q.id, 0, q.frames, n]); ff.stdin.end(); await end; if (want !== q.frames) throw new Error('帧数不对'); renameSync(tmp, `${dir}/${q.id}.mkv`); const N = r.M.map((m) => m.N); writeFileSync(`${dir}/${q.id}.json`, JSON.stringify({ ms: r.ms, M: r.M })); done += q.frames;
  console.log(`${q.id} ${q.frames} 帧，每帧 ${r.ms.toFixed(0)} 毫秒，子帧 ${Math.min(...N)}–${Math.max(...N)}，累计 ${((Date.now() - T0) / 1000).toFixed(0)} 秒`);
}
console.log('共', done, '帧，页面报错', s.errs.length); await s.close(); process.exit(s.errs.length ? 1 : 0);

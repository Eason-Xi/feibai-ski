// 试机位：node probe.mjs 文件（导出一组 [名字, 镜头定义, 第几格, 子帧数]） [只拍哪几张]
import { open, OUT } from './browser.mjs'; import { readFileSync } from 'fs';
const [, , file, ...only] = process.argv; const L = new Function('return ' + readFileSync(file, 'utf8'))(); const s = await open(+(process.env.W || 1920), +(process.env.H || 1080), { stills: OUT + '/probe' });
for (const [n, src, f = 0, k = 16] of L) { if (only.length && !only.some((o) => n.startsWith(o))) continue; const t0 = Date.now(); try { const r = await s.p.evaluate(([n, src, f, k]) => film.probe(n, src, f, k), [n, src, f, k]); console.log(n, `d${r.d.toFixed(0)} ${(r.speed * 3.6).toFixed(0)}km/h 日照${(r.sun * 100).toFixed(0)}`, Date.now() - t0 + 'ms'); } catch (e) { console.log('没拍成', n, String(e).slice(0, 300)); } }
await s.close();

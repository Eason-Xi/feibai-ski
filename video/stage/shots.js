// 分镜。100 BPM，一拍 36 格，所有剪接点都在拍子上。
// at / len：从第几拍开始、拍几拍；t0：对应这一趟滑行的第几秒；warp：放慢时的时间换算；cam：机位，是时间的纯函数。
import { clamp, lerp, smooth, ease, easeOut, mix3, on, over, dirOf, rig, top, flat, turnTo } from './lens.js';
export const FPS = 60, BEAT = 36, BEATS = 112;
const B = BEAT / FPS; // 一拍 0.6 秒

// 起跳后很快降到三成速度，落地那一拍恢复全速。返回 [镜头秒 → 滑行秒]
function slowmo(t0, up, land, landSec, slow) { // up 起跳、land 落地（滑行时间），landSec 落地在镜头里的时刻
  const r = (s) => { const a = (up - t0); return s < a ? 1 : s < landSec - 0.05 ? lerp(1, slow, smooth(a, a + 0.34, s)) : lerp(slow, 1, smooth(landSec - 0.05, landSec, s)); };
  const n = 4000, dt = 10 / n, I = [0]; for (let i = 0; i < n; i++) I.push(I[i] + r((i + 0.5) * dt) * dt); const f = (s) => { const q = clamp(s / dt, 0, n - 1), i = Math.floor(q); return I[i] + (I[i + 1] - I[i]) * (q - i); }; return { f, err: t0 + f(landSec) - land };
}

const LIST = (track) => {
  const dawn = track('dawn'), gate = track('gate'), graze = track('graze'), lane = track('lane'), dusk = track('dusk'), night = track('night'), skid = track('skid');
  const X = (T, d) => T.at(T.when(d)).x, L = [], add = (id, take, len, o) => L.push({ id, take, len, ...o });

  // —— 一、第一道线 ——
  const HOME = 156, home = (c, h) => flat(c, HOME, h, 40, 2.8); // 开头和结尾用同一个机位
  add('a1', 'dawn', 8, { t0: dawn.when(HOME - 24.4) - 0.04, cam: ({ c, u }) => home(c, lerp(42.6, 41, u)), set: { sh: [0, 148, 540] }, n: 12 });
  add('a2', 'dawn', 4, { t0: dawn.when(319) - 1.98, cam: ({ c, T, t }) => { const q = T.smooth(t, 0.12), x = X(T, 319) + 2.5; const p = over(c, x, 319.6, 0.36); return { p, l: [q.x, q.y + 0.95, -q.d], fov: 40 }; }, set: { more: 2.2, lod: 8, near: [0.25, 1.0], terr: 1 } });
  add('a3', 'dawn', 5, { t0: dawn.when(346), cam: ({ c, T, t, u }) => { const q = T.smooth(t, 0.5), k = ease((u - 0.28) / 0.72); return { p: rig(c, q, lerp(3.3, 9.8, k), lerp(0.45, 1.2, k), lerp(0.5, 4.2, k)), l: rig(c, q, lerp(-7, -26, k), 0, lerp(1.0, 0.7, k)), fov: lerp(57, 52, k) }; }, set: { more: 1.6, body: 1 } });

  // —— 二、晨光和林道 ——
  add('b1', 'gate', 3, { t0: gate.when(366) - 1.15, tag: '晨光', cam: ({ c, T, t }) => { const q = T.smooth(t, 0.4); return { p: rig(c, q, 4.4, 1.3, 0.95), l: rig(c, q, -9, -0.4, 1.1), fov: 58 }; }, set: { more: 1.4, body: 1 } });
  add('b2', 'dawn', 2, { t0: dawn.when(348), cam: ({ c, T, t, u }) => { const q = T.smooth(t, 0.35); return { p: rig(c, q, lerp(-0.6, -2.0, u), 5.4, 0.65), l: rig(c, q, -0.3, 0, 0.95), fov: 42 }; }, set: { more: 2.4 } });
  add('b3', 'lane', 2, { t0: lane.when(405) - 0.72, cam: ({ c, T, t, u }) => { const g = 405, x = X(T, 405) + 1.9; const q = T.smooth(t, 0.3); return { p: over(c, x, g + 21, 0.75), l: [lerp(q.x, x, 0.2), q.y + 1.1, -q.d], fov: 27 }; }, set: { more: 2, lod: 8 } });
  add('b4', 'lane', 3, { t0: lane.when(630) - 0.1, tag: '林道', cam: ({ c, T, t }) => { const q = T.smooth(t, 0.25); return { p: over(c, c.cx(641) + 26, 641, 1.6), l: [q.x, q.y + 1.0, -q.d], fov: 19 }; }, set: { more: 1.6, lod: 8 } });
  add('b5', 'graze', 3, { t0: graze.when(973) - 0.45, hud: true, cam: ({ c, T, t }) => { const q = T.smooth(t, 0.4); return { p: rig(c, q, 5.4, -1.5, 2.0), l: rig(c, q, -9, 0.2, 1.0), fov: 58 }; }, set: { more: 1.4, body: 1 } });
  const up = lane.events.find((e) => e.type === 'takeoff' && e.t > lane.when(269)).t, land = lane.events.find((e) => e.type === 'land' && e.airT > 1.2 && e.t > up).t;
  add('b6', 'lane', 2, { t0: up - 2 * B + 0.10, cam: ({ c, T, t, u }) => { const q = T.smooth(t, 0.3); return { p: rig(c, q, lerp(1.5, 0.2, u), 6.2, 0.7), l: rig(c, q, -0.8, 0, 1.2), fov: 46 }; }, set: { more: 2, terr: 1 } });
  { const t0 = up + 0.10; let lo = 0.2, hi = 0.6; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (slowmo(t0, t0 - 0.12, land, 7 * B, m).err > 0) hi = m; else lo = m; } const S = slowmo(t0, t0 - 0.12, land, 7 * B, lo);
    add('b7', 'lane', 8, { t0, slow: lo, land: 7 * B, warp: (s) => t0 + S.f(s), cam: ({ c, T, t }) => { const q = T.smooth(t, 0.14); const p = over(c, X(T, 284) + 7.4, 285.5, 0.45); return { p, l: [q.x, q.y + 0.85, -q.d - 0.3], fov: 26 }; }, set: { lod: 8, terr: 1 } }); }

  // —— 三、追光 ——
  add('c1', 'dusk', 8, { t0: 62.45, tag: '追光', cam: ({ c, T, t, u }) => { const q = T.smooth(t, 1.6); return { p: rig(c, q, 27, 5, 8.2), l: rig(c, q, -40, -15, 9.6), fov: 48 }; }, set: {} });
  const chase = ({ c, T, t }) => { const q = T.smooth(t, 0.35); return { p: rig(c, q, 5.7, 0.2, 2.1), l: rig(c, q, -12, -2.6, 1.0), fov: 56 }; };
  add('c2', 'dusk', 6, { t0: 72.7, hud: true, cam: chase, set: { body: 1 } });
  add('c3', 'dusk', 5, { t0: 97.0, hud: true, cam: chase, set: { body: 1 } });
  add('c4', 'dusk', 4, { t0: 120.7, hud: true, cam: chase, set: { body: 1 } });
  add('c5', 'dusk', 3, { t0: 132.6, hud: true, cam: chase, set: { body: 1 } });
  add('c6', 'dusk', 6, { t0: 139.62, cam: ({ c, T, t, u }) => { const q = T.smooth(t, 0.7); return { p: rig(c, q, lerp(8, 12, smooth(0, 1, u)), 0.8, 1.3), l: rig(c, q, -16, -2, lerp(5.5, 7.8, ease(u))), fov: 58 }; }, set: { more: 0.3, thin: 0.6, body: 1 } });

  // —— 四、夜场 ——
  const N = (id, take, len, d, cam, set = {}, o = {}) => add(id, take, len, { t0: track(take).when(d), cam, set: { more: 2, ...set }, ...o });
  N('d1', 'night', 2, 268, ({ c, T, t }) => { const q = T.smooth(t, 0.3); return { p: rig(c, q, 4.0, 0.8, 0.7), l: rig(c, q, -10, 0, 2.6), fov: 64 }; }, { body: 1 }, { tag: '夜场' });
  N('d2', 'night', 2, 700, ({ c, T, t }) => { const q = T.smooth(t, 0.25), [sx, sd] = dirOf(q), y = c.base(q.x, q.d); return { p: [q.x, y + 9, -(q.d - 1.5)], l: [q.x + sx * 1.2, y, -(q.d + 1.2)], up: [0, 0, -1], fov: 44, f: [q.x, y, -q.d] }; });
  { const lamp = night.c.lamps.find((l) => l.d > 1290 && l.side < 0), d = lamp.d + 9; N('d3', 'night', 2, d - 19, ({ c, T, t, u }) => { const q = T.smooth(t, 0.15), x = X(T, d) + 2.3, k = smooth(0.25, 0.62, u); return { p: over(c, x, d, 0.5), l: [lerp(q.x, x - 5, k), lerp(q.y + 1.7, c.base(x - 5, d - 8) + 2.4, k), lerp(-q.d, -(d - 8), k)], fov: 52 }; }, { dust: 30, more: 2, thin: 0.5, near: [0.4, 1.6] }); }
  N('d4', 'night', 2, 1405, ({ c, T, t }) => { const q = T.smooth(t, 0.3); return { p: rig(c, q, -15, 1.5, 1.0), l: rig(c, q, 0, 0, 1.0), fov: 26 }; }, { more: 1, thin: 0.30, lod: 8 });
  N('d6', 'night', 1, 1514, ({ c, T, t }) => { const q = T.smooth(t, 0.2); return { p: rig(c, q, -4, 6, 0.6), l: [q.x, q.y + 1, -q.d], fov: 48 }; }, { lod: 8 });
  N('d5', 'night', 1, 1540.5, ({ c, T, t }) => { const q = T.smooth(t, 0.2); return { p: rig(c, q, 1.6, 5.4, 0.9), l: [q.x + dirOf(q)[0] * 0.6, q.y + 0.8, -q.d - dirOf(q)[1] * 0.6], fov: 48 }; });
  N('d7', 'night', 2, 1440, ({ c, T, t }) => { const q = T.smooth(t, 0.3); return { p: rig(c, q, 4.6, -0.8, 1.0), l: rig(c, q, -10, 0, 1.4), fov: 66 }; }, { body: 1, more: 1.4 });
  N('d8', 'skid', 2, 587, ({ c, T, t }) => { const q = T.smooth(t, 0.3); return { p: over(c, X(T, 604) + 5.2, 611.8, 0.6), l: [q.x, q.y + 1.0, -q.d], fov: 44 }; }, { more: 3, thin: 0.45, lod: 8, body: 1 });
  N('d9', 'night', 1, 340, ({ c, T, t }) => { const q = T.smooth(t, 0.3); return { p: rig(c, q, 3.2, 1.2, 0.45), l: rig(c, q, -10, 0, 1.8), fov: 66 }; }, { body: 1, more: 1.4 });
  N('d10', 'night', 1, 855, ({ c, T, t }) => { const q = T.smooth(t, 0.2); return { p: rig(c, q, -2, 5, 0.6), l: rig(c, q, -0.3, 0, 0.9), fov: 44 }; });
  // 冲线：镜头在人前面倒着退，穿过拱门；人横板急停，离镜头越来越近，雪从板刃打过来盖满画面
  { const fin = night.ev('finish').t, gap = (s) => lerp(10, 3.9, smooth(2.05 * B, 3.7 * B, s)); add('d11', 'night', 4, { t0: fin - 2 * B, cam: ({ c, T, t, sec }) => { const q = T.smooth(t, 0.22), p = rig(c, q, -gap(sec), 0.9, 0.75); return { p, l: [q.x, q.y + 1.0, -q.d], fov: 38 }; }, set: { more: 7, thin: 0.28, near: [0.12, 0.6], lod: 8, body: (s) => 1 - smooth(3.0 * B, 3.45 * B, s) }, white: (s) => smooth(3.22 * B, 3.88 * B, s), whiteC: [0.93, 0.95, 0.97] }); }

  // —— 五、留下的线 ——
  // 先停在和开头一模一样的俯拍上，再后退拉高；到位以后还有一点极慢的漂移。整条雪痕从画面下沿一直连到坡顶
  add('e1', 'dawn', 20, { t0: dawn.end - 12.4, white: (s) => 1 - smooth(0.05, 1.0, s), whiteC: [0.93, 0.95, 0.97], n: 10, set: { sh: [0, 148, 540], lod: 45 }, cam: ({ c, sec }) => {
    const m = (a, b) => 0.985 * ease((sec - a) / (b - a)) + 0.015 * smooth(a, 26, sec), k = m(2.0, 7.1), r = m(1.9, 7.0), a = home(c, 41), md = 350, cd = 700, z = { p: [c.cx(md) + (cd - md) * 0.05, c.base(c.cx(cd), cd) + 175, -cd], l: [c.cx(md), c.base(c.cx(md), md) + 63, -md] };
    const p = [lerp(a.p[0], z.p[0], k), lerp(a.p[1], z.p[1], m(1.4, 6.0)), lerp(a.p[2], z.p[2], k)], q = turnTo(a, z, r); return { p, l: [p[0] + q.f[0] * 100, p[1] + q.f[1] * 100, p[2] + q.f[2] * 100], up: q.up, fov: lerp(40, 46, k), far: lerp(0.8, 2.6, k), boost: 0.5 * k, f: [c.cx(HOME), 0, lerp(-HOME, -HOME - 230, k)] }; } });

  let at = 0; L.forEach((s, i) => { s.i = i; s.at = at; at += s.len; s.start = s.at * BEAT; s.frames = s.len * BEAT; s.sec = s.frames / FPS; s.time = s.warp || ((q) => s.t0 + q); }); if (at !== BEATS) console.warn('总拍数不对', at); return L;
};
// 不出声的事件：第一段只有风和板刃声，天黑以后只剩风
export const HUSH = { a1: ['gate'], a2: ['gate'], a3: ['gate'], b6: ['gate'], c6: ['finish', 'gate'] };
let made = null; export const shots = (track) => (made ||= LIST(track));

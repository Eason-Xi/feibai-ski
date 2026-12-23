// 每一趟滑行：哪条雪道、怎么操纵。只给方向、刹车、俯身、起跳这几样玩家也有的输入，动作全由游戏的物理算出来。
import { makeCourse } from '../../src/core/course.js';
import { Run } from '../../src/core/run.js';
import { DT } from '../../src/core/physics.js';
import { clamp, wrapPi, smooth, TAU } from '../../src/core/mathx.js';

// 沿一条目标线滑：看前面一点，提前收
const steerTo = (s, X, gain = 5, look = 0.42) => { const v = Math.max(4, s.speed), L = 4 + v * look; const e = wrapPi(Math.atan2(X(s.d + L) - s.x, L) - s.yaw) - s.yawRate * 0.10; return clamp(e * gain, -1, 1); };
const bump = (d, at, w) => Math.exp(-(((d - at) / w) ** 2));

export const TAKES = {
  // 晨光：第一道线。每两道门之间划一个完整的 S，绕开雪坎，整条线不断
  dawn: { course: 'chenguang', drive(c) {
    const G = c.gates; const X = (d) => { let i = 0; while (i < G.length - 1 && G[i + 1].d <= d) i++; let x = c.lineX(d); if (d > G[0].d && i < G.length - 1) x += 7.4 * Math.sin(((d - G[i].d) / (G[i + 1].d - G[i].d)) * TAU) * smooth(G[0].d, G[0].d + 40, d); for (const k of c.kickers) { const side = Math.sign(x - k.x) || 1; const gap = 5.6 - Math.abs(x - k.x); if (gap > 0) x += side * gap * bump(d, k.d - 4, 13); } return x; };
    return (s) => ({ steer: steerTo(s, X), brake: false, tuck: false, jump: false }); }, stop: {}, tail: 20 },
  // 晨光：跟拍过门
  gate: { course: 'chenguang', drive: (c) => (s) => ({ steer: steerTo(s, (d) => c.lineX(d), 4), brake: false, tuck: Math.abs(s.steer) < 0.35, jump: false }) },
  // 林道：冲上第二个雪坎，转满一圈落地，再过一道门
  lane: { course: 'lindao', max: 60, drive(c) {
    const K = c.kickers.find((k) => Math.abs(k.d - 272) < 3), X = (d) => c.lineX(d) + (K.x - c.lineX(K.d)) * bump(d, K.d - 4, 16);
    return (s) => { const near = s.d > K.d - 2.2 && s.d < K.d + 45, jump = near && !s.air && s.d < K.d - 0.6; if (near && s.air) { const left = TAU - Math.abs(s.spin); return { steer: left > 0.10 + Math.abs(s.spinRate) * 0.075 ? 1 : 0, brake: false, tuck: false, jump: false }; } return { steer: steerTo(s, X, 4), brake: false, tuck: s.d > K.d + 30 && Math.abs(s.steer) < 0.35, jump }; }; } },
  // 林道：贴着树擦过去，接着过门
  graze: { course: 'lindao', max: 62, drive(c) { const o = c.obstacles.find((q) => q.type === 'tree' && Math.abs(q.d - 973) < 1 && q.x > c.cx(q.d)), X = (d) => c.lineX(d) + (o.x + 0.45 - c.lineX(o.d)) * bump(d, o.d, 11); return (s) => ({ steer: steerTo(s, X, 4), brake: false, tuck: Math.abs(s.steer) < 0.35, jump: false }); } },
  // 追光：同一趟真实的追光，从金黄滑到全黑
  dusk: { course: 'zhuiguang', seed: 5501, drive(c) { return (s, run, t) => ({ steer: steerTo(s, (d) => c.lineX(d), 4), brake: false, tuck: t < 137.5 && Math.abs(s.steer) < 0.35, jump: false }); }, stop: { coast: true } },
  // 夜场：全速下山，冲线后横板急停
  night: { course: 'yechang', drive(c) { return (s) => ({ steer: steerTo(s, (d) => c.lineX(d), 4), brake: false, tuck: Math.abs(s.steer) < 0.35, jump: false }); }, stop: { steer: 1, for: 1.1, delay: 0.04 } },
  // 夜场：灯下一次急刹
  skid: { course: 'yechang', max: 60, drive(c) { let t0 = null; return (s, run, t) => { if (s.d > 588 && t0 === null) t0 = t; const q = t0 !== null && t - t0 < 1.15; return { steer: q ? 1 : steerTo(s, (d) => c.lineX(d), 4), brake: q, tuck: !q && Math.abs(s.steer) < 0.35, jump: false }; }; } },
};

// 先只算物理，把整趟记下来：机位要用平滑过的轨迹，剪辑要用事件的时间
export class Track {
  constructor(id, def = TAKES[id]) {
    this.id = id; this.def = def; const c = (this.c = makeCourse(def.course, def.seed)), run = new Run(c), drive = def.drive(c), R = (this.rows = []), E = (this.events = []); const max = (def.max || 200) / DT, tail = (def.tail ?? 8) / DT; let after = 0;
    this.K = ['x', 'd', 'y', 'vx', 'vd', 'vy', 'yaw', 'yawRate', 'steer', 'speed', 'brake', 'tuck', 'slip', 'skid', 'spin', 'airT', 'squash', 'offp']; const push = () => { const s = run.s, o = {}; for (const k of this.K) o[k] = s[k]; o.air = s.air; o.mode = s.mode; o.sun = run.sun; o.time = run.time; o.passed = run.passed; R.push(o); };
    push(); for (let i = 0; i < max && after < tail; i++) { const ev = []; stepRun(run, def, drive, i); run.step(run.inp, ev); push(); for (const e of ev) E.push({ ...e, k: i + 1, t: (i + 1) * DT, d: e.d ?? run.s.d, sd: run.s.d }); if (run.finished) after++; }
    this.n = R.length; this.end = (this.n - 1) * DT; this.run = run;
  }
  at(t) { const f = clamp(t / DT, 0, this.n - 1), i = Math.min(this.n - 2, Math.floor(f)), k = f - i, a = this.rows[i], b = this.rows[i + 1], o = { ...a }; for (const q of this.K) o[q] = a[q] + (b[q] - a[q]) * k; o.yaw = a.yaw + wrapPi(b.yaw - a.yaw) * k; return o; }
  // 前后都看得到的平滑：摄影师提前知道人要去哪里
  smooth(t, sig) { const S = sig / DT, f = t / DT, lo = Math.floor(f - 2.6 * S), hi = Math.ceil(f + 2.6 * S), st = Math.max(1, Math.floor(S / 14)); const o = { x: 0, d: 0, y: 0, vx: 0, vd: 0, vy: 0, speed: 0 }; let w = 0; const n = this.n - 1; for (let i = lo; i <= hi; i += st) { const g = Math.exp(-0.5 * ((i - f) / S) ** 2); let a, ex = 0; if (i < 0) { a = this.rows[0]; ex = i * DT; } else if (i > n) { a = this.rows[n]; ex = (i - n) * DT; } else a = this.rows[i]; w += g; o.x += g * (a.x + a.vx * ex); o.d += g * (a.d + a.vd * ex); o.y += g * (a.y + a.vy * ex); o.vx += g * a.vx; o.vd += g * a.vd; o.vy += g * a.vy; o.speed += g * a.speed; } for (const k in o) o[k] /= w; return o; }
  when(d) { let lo = 0, hi = this.n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.rows[m].d < d) lo = m + 1; else hi = m; } return lo * DT; } // 滑到 d 米的时刻
  ev(type, i = 0, after = 0) { return this.events.filter((e) => e.type === type && e.t >= after)[i]; }
}
// 冲线以后：和游戏一样自己慢慢刹住；个别趟要做一次漂亮的横板急停
export function stepRun(run, def, drive, i) {
  const s = run.s; if (!run.finished) { run.inp = drive(s, run, i * DT); run.doneT = 0; return; }
  run.doneT += DT; const slow = s.speed > 1.2, q = def.stop || {}; if (q.coast) { run.inp = drive(s, run, i * DT); return; } // 不刹车，慢慢滑远
  run.inp = { steer: q.steer && run.doneT < (q.for ?? 0.5) ? q.steer : 0, brake: slow && run.doneT > (q.delay ?? 0.35), tuck: false, jump: false }; if (!slow) { s.vx = s.vd = 0; s.stuckT = 0; }
}

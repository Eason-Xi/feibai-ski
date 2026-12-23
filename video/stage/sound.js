// 音效：把游戏自己的 Sound 放进离线音频上下文，按同一份物理记录逐帧推进。
// 分三层：雪和风（跟着人走，按机位远近变轻、变闷、左右移动）、事件（过门、落地、冲线，尾音可以跨过剪接点）、山里的底风。
import { Sound } from '../../src/audio.js';
import { shots, HUSH, FPS, BEATS, BEAT } from './shots.js';
import { clamp, lerp, smooth, rng } from '../../src/core/mathx.js';
const SR = 48000, PRE = 1.2, TAIL = 3.2;

async function pass(sec, script, marks = []) { // script(sound, 秒)；marks：要在准确时刻触发的事件
  Math.random = rng(4242); const o = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), s = new Sound(o), Q = new Map(); const at = (t, f) => { const k = Math.round((t * SR) / 128); if (!Q.has(k)) Q.set(k, []); Q.get(k).push(f); };
  if (script) for (let i = 0; i < sec * FPS - 1; i++) at(i / FPS, () => script(s, i / FPS)); for (const [t, f] of marks) if (t >= 0 && t < sec - 0.02) at(t, () => f(s));
  for (const [k, L] of Q) o.suspend((k * 128) / SR).then(() => { for (const f of L) f(); o.resume(); }); const b = await o.startRendering(); return [b.getChannelData(0), b.getChannelData(1)];
}
// 机位换算：离得远就轻、闷；在哪边就偏哪边
const place = (S, sec, T) => { const t = S.time(sec), c = S.cam({ t, sec, u: clamp(sec / S.sec, 0, 1), T, c: T.c, S, s: T.at(t) }), s = T.at(t); const f = [c.l[0] - c.p[0], c.l[1] - c.p[1], c.l[2] - c.p[2]], up = c.up || [0, 1, 0]; const r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], rl = Math.hypot(...r) || 1; const v = [s.x - c.p[0], s.y + 0.4 - c.p[1], -s.d - c.p[2]], D = Math.hypot(...v); return { D, pan: clamp(((v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) / rl / Math.max(D, 0.6)) * 1.15, -1, 1), s }; };
async function space(buf, S, T, k = 1) { // 第二遍：加上远近和左右
  const n = buf[0].length, o = new OfflineAudioContext(2, n, SR), src = o.createBufferSource(), b = o.createBuffer(2, n, SR); b.copyToChannel(buf[0], 0); b.copyToChannel(buf[1], 1); src.buffer = b; const g = o.createGain(), lp = o.createBiquadFilter(), p = o.createStereoPanner(); lp.type = 'lowpass'; lp.Q.value = 0.4;
  const m = Math.ceil((n / SR) * FPS), G = new Float32Array(m), F = new Float32Array(m), P = new Float32Array(m); for (let i = 0; i < m; i++) { const q = place(S, clamp(i / FPS - PRE, -PRE, S.sec), T), D = Math.max(1.2, q.D); G[i] = k * Math.min(1.5, Math.pow(5 / D, 0.55)); F[i] = clamp(20000 / (1 + Math.max(0, D - 6) / 11), 900, 20000); P[i] = q.pan * 0.8 * smooth(0.5, 5, D * 1.6); }
  const d = (m - 1) / FPS; g.gain.setValueCurveAtTime(G, 0, d); lp.frequency.setValueCurveAtTime(F, 0, d); p.pan.setValueCurveAtTime(P, 0, d); src.connect(g); g.connect(lp); lp.connect(p); p.connect(o.destination); src.start(); const r = await o.startRendering(); return [r.getChannelData(0), r.getChannelData(1)];
}
export async function renderSound(o, track) {
  const L = shots(track), total = Math.round(((BEATS * BEAT) / FPS + 0) * SR), mk = () => [new Float32Array(total), new Float32Array(total)], bed = mk(), hit = mk(), air = mk(), cues = [];
  const only = o?.only; for (const S of L) { if (only && !only.includes(S.id)) continue;
    const T = track(S.take), sec = S.sec + PRE, start = Math.round((S.start / FPS) * SR), slow = S.slow || 1, state = (q) => { const t = S.time(q), s = T.at(t); const r = (S.time(q + 0.01) - S.time(q - 0.01)) / 0.02; const v = s.speed * lerp(0.72, 1, clamp((r - 0.3) / 0.7, 0, 1)); return { ...s, speed: v }; };
    const A = await space(await pass(sec + 0.1, (s, t) => { const q = t - PRE; s.frame(state(q), true, 1); }), S, T, S.vol ?? 1), a0 = Math.round(PRE * SR), n = Math.round(S.sec * SR), f = 0.018 * SR; // 剪接点前后 18 毫秒等功率交叉
    for (let c = 0; c < 2; c++) for (let i = -f; i < n + f; i++) { const d = start + i; if (d < 0 || d >= total) continue; const w = i < f ? Math.sin(((i + f) / (2 * f)) * 1.5708) : i > n - f ? Math.cos(((i - n + f) / (2 * f)) * 1.5708) : 1; const w2 = S.i === 0 && i < f ? 1 : w; bed[c][d] += A[c][a0 + Math.round(i)] * w2; }
    // 事件：换算到镜头里的时刻
    const inv = (t) => { let lo = 0, hi = S.sec; if (t < S.time(0) || t >= S.time(S.sec)) return null; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (S.time(m) < t) lo = m; else hi = m; } return lo; }; const E = [];
    for (const e of T.events) { if (HUSH[S.id]?.includes(e.type) || e.type === 'miss' || e.type === 'lift' || e.type === 'up') continue; if (e.type === 'land' && e.airT < 0.2) continue; const q = inv(e.t); if (q === null) continue; E.push([q + PRE, (s) => s.event(e, {})]); cues.push({ shot: S.id, type: e.type, sec: S.start / FPS + q, frame: (S.start / FPS + q) * FPS }); }
    if (E.length) { const H = await space(await pass(S.sec + PRE + TAIL, null, E), S, T, 1.0); for (let c = 0; c < 2; c++) for (let i = 0; i < H[c].length - a0; i++) { const d = start + i; if (d < total) hit[c][d] += H[c][a0 + i]; } }
  }
  // 山里的底风：很轻，一直在，跨过所有剪接点
  if (!only) { const W = await pass(total / SR + 0.2, (s, t) => s.frame({ speed: 5.5 + 1.6 * Math.sin(t * 0.55) * Math.sin(t * 0.21 + 1), mode: 'lift', steer: 0, slip: 0, modeT: 0 }, true, 1)); for (let c = 0; c < 2; c++) air[c].set(W[c].subarray(0, total)); }
  const out = {}; for (const [k, b] of Object.entries({ bed, hit, air })) { const I = new Float32Array(total * 2); for (let i = 0; i < total; i++) { I[i * 2] = b[0][i]; I[i * 2 + 1] = b[1][i]; } await fetch(`/blob?name=${k}.f32`, { method: 'POST', body: I }); out[k] = Math.max(...[0, 1].map((c) => b[c].reduce((m, v) => Math.max(m, Math.abs(v)), 0))); } return { peak: out, cues, sec: total / SR };
}

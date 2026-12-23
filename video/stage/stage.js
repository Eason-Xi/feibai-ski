// 片场：把游戏引擎搬进来，一格一格地拍。物理 120 Hz 固定步长，每一格画面由若干个子帧在线性光里平均，快门 180 度。
import * as THREE from 'three';
import { loadAssets } from '../../src/assets.js';
import { World } from '../../src/gfx/world.js';
import { LOD } from '../../src/gfx/forest.js';
import { makeCourse } from '../../src/core/course.js';
import { Run } from '../../src/core/run.js';
import { DT } from '../../src/core/physics.js';
import { clamp, lerp, smooth, rng, wrapPi } from '../../src/core/mathx.js';
import { TAKES, Track, stepRun } from './takes.js';
import { shots, FPS } from './shots.js';
import { renderSound } from './sound.js';

const V3 = THREE.Vector3, tracks = new Map(); const track = (id) => { if (!tracks.has(id)) tracks.set(id, new Track(id)); return tracks.get(id); };
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

class Stage {
  async init(w, h) {
    this.w = w; this.h = h; const cv = (this.cv = document.createElement('canvas')); cv.width = cv.height = 8; const r = (this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })); r.setPixelRatio(1); r.setSize(w, h, false);
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL); gl.getExtension('EXT_float_blend');
    this.A = await loadAssets(r); this.world = new World(r, this.A); this.cam = new THREE.PerspectiveCamera(50, w / h, 0.12, 60000);
    const P = this.world.post; P.size(w, h); const raw = P.render.bind(P); P.render = (s, c, e, t) => raw(s, c, e, t, this.sub); // 每个子帧先落到自己的缓冲里
    const RT = (type) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.sub = RT(THREE.HalfFloatType); this.sum = RT(THREE.FloatType); this.fin = RT(THREE.UnsignedByteType);
    this.fq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fq.frustumCulled = false; this.fc = new THREE.Camera();
    // 子帧转回线性光再相加，亮的东西才会拖出真的光轨
    this.addM = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float k; void main(){ vec3 c=clamp(texture2D(t,vUv).rgb,0.,1.); c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); gl_FragColor=vec4(c*k,k); }', uniforms: { t: { value: this.sub.texture }, k: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.outM = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float seed, gr;
      float h(vec2 p, float s){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+s*vec3(.137,.271,.419)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec4 s=texture2D(t,vec2(vUv.x,1.-vUv.y)); vec3 c=s.rgb/s.a; c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); float l=dot(c,vec3(.2126,.7152,.0722));
        vec2 p=gl_FragCoord.xy; vec3 n=vec3(h(p,seed)+h(p+37.7,seed+.31),h(p+91.3,seed+.57)+h(p+11.9,seed+.73),h(p+57.1,seed+.83)+h(p+23.3,seed+.91))-1.; float g=h(p+71.,seed+.11)+h(p+5.,seed+.23)-1.; // 三角分布：打散色阶
        c+=(n*.9+g*(.9+1.3*(1.-l))*gr)/255.; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`, uniforms: { t: { value: this.sum.texture }, seed: { value: 0 }, gr: { value: 1 } }, depthTest: false, depthWrite: false });
    this.buf = new Uint8Array(w * h * 4); LOD.value = 62; return { gpu: this.gpu, w, h };
  }
  pass(m, rt) { this.fq.material = m; this.r.setRenderTarget(rt); this.r.render(this.fq, this.fc); }

  // —— 一趟滑行从头推进，推到哪里画面就在哪里 ——
  load(id) {
    if (this.id !== id) { this.T = track(id); this.def = TAKES[id]; this.id = id; }
    const c = (this.c = makeCourse(this.def.course, this.def.seed)); Math.random = rng(977); this.world.setCourse(c); this.world.scenery.setGhost(null); if (c.lamps.length) this.world.env.u.uLampC.value.set(42, 47.3, 54); /* 灯光偏冷一点：月影里只有灯光时，雪面才不发褐 */ this.run = new Run(c); this.drive = this.def.drive(c); this.k = 0; this.world.spray.more = this.more || 1; this.world.spray.thin = this.on?.set?.thin ?? Math.pow(this.more || 1, -0.6);
    this.k0 = Math.max(0, Math.floor((this.from - 4) / DT)); this.quiet(this.k0 > 0); this.world.tracks.view(false); this.world.sunReset?.(); this.A0 = this.shot0(); this.A1 = this.shot0(); this.pose(); this.keep(this.A1); this.keep(this.A0);
  }
  shot0() { const W = this.world; return { b: new Float32Array(17 * 16), a: new Float32Array(W.spray.a.length), c: new V3(), s: {}, el: 0, gr: new THREE.Vector4() }; }
  keep(o) { const W = this.world; W.skier.M.forEach((m, i) => o.b.set(m.elements, i * 16)); o.a.set(W.spray.a); o.c.copy(W.skier.center); Object.assign(o.s, this.run.s); o.sun = this.run.sun; o.el = W.el; o.gr.copy(W.spray.gr.value); }
  pose() { const W = this.world, s = this.run.s; if (this.c.endless) { W.tick = 0; W.daylight(this.run.sun, DT); } W.pose({ ...s }, DT, this.k * DT); }
  // 快进时不算雪粉；到镜头开始前 4 秒才开始算，随机数也从那一刻重新播种，所以每个镜头单独拍和连着拍完全一样
  quiet(on) { const S = this.world.spray; if (on) { for (const k of ['update', 'burst', 'tree']) S[k] = () => {}; } else for (const k of ['update', 'burst', 'tree']) delete S[k]; this.still = on; }
  step() {
    const W = this.world; if (this.still && this.k >= this.k0) { this.quiet(false); W.spray.reset(); W.spray.acc = 0; W.spray.shed = 2; W.spray.i = 0; Math.random = rng(977 + this.k0); this.keep(this.A1); } if (!this.still) W.spray.a.set(this.A1.a); const t = this.A0; this.A0 = this.A1; this.A1 = t; const ev = []; stepRun(this.run, this.def, this.drive, this.k); this.run.step(this.run.inp, ev); this.k++; for (const e of ev) W.event(e, this.run.s); this.pose(); if (!this.still) this.keep(this.A1);
  }
  seek(t) { const f = t / DT, need = Math.ceil(f - 1e-9); while (this.k < need) this.step(); this.mix(clamp(1 - (this.k - f), 0, 1)); }
  mix(q) { // 两步之间插值：骨骼、雪粉、位置
    const W = this.world, a = this.A0, b = this.A1; W.skier.M.forEach((m, i) => { const e = m.elements, o = i * 16; for (let j = 0; j < 16; j++) e[j] = a.b[o + j] + (b.b[o + j] - a.b[o + j]) * q; });
    const S = W.spray.a, x = a.a, y = b.a; for (let o = 0; o < S.length; o += 8) { if (y[o + 4] < x[o + 4] || y[o + 4] >= 1) { for (let j = 0; j < 8; j++) S[o + j] = y[o + j]; if (y[o + 4] < x[o + 4]) S[o + 3] = q > 0.5 ? y[o + 3] : 0; } else for (let j = 0; j < 8; j++) S[o + j] = x[o + j] + (y[o + j] - x[o + j]) * q; } W.spray.ib.needsUpdate = true;
    W.skier.center.lerpVectors(a.c, b.c, q); const v = (this.vs = { ...b.s }); for (const k of ['x', 'd', 'y']) v[k] = lerp(a.s[k], b.s[k], q); v.yaw = a.s.yaw + wrapPi(b.s.yaw - a.s.yaw) * q; this.sun = lerp(a.sun, b.sun, q); W.spray.gr.value.lerpVectors(a.gr, b.gr, q);
    if (this.c.endless) { const el = W.el; W.el = lerp(a.el, b.el, q); W.tick = 2; W.daylight(this.sun, 0); W.el = el; }
  }

  // —— 拍一格 ——
  setup(S) { // 镜头各自的画质设定
    const W = this.world, U = W.env.u, o = S.set || {}; LOD.value = o.lod ?? 62; W.spray.nr.value.set(...(o.near || [1.0, 2.8])); U.uShR.value.set(...(o.sh || [44, 148, 540]), 0); W.tracks.u.uFar.value = o.far ?? 0.8; W.tracks.u.uBoost.value = o.boost ?? 0; W.tracks.u.uCut.value = 1e9; W.scenery.lipM.uniforms.uK.value = o.lip ?? 0.85; W.skier.mesh.visible = W.skier.cast.visible = o.skier !== false; W.tracks.group.visible = !this.noTracks; this.body = o.body ?? 0; W.shadows.C[0].drop = o.terr ? 0.05 : 0.101; W.scenery.amt.value = o.dust ?? { chenguang: 0.8, lindao: 1.3, yechang: 1.6, zhuiguang: 0.9 }[this.c.id];
  }
  place(S, t, sec) { // 机位是时间的纯函数，和拍摄顺序无关
    const u = sec / S.sec, c = S.cam({ t, sec, u, T: this.T, c: this.T.c, S, s: this.T.at(t) }); const C = this.cam, p = c.p, l = c.l; C.position.set(p[0], p[1], p[2]); const f = new V3(l[0] - p[0], l[1] - p[1], l[2] - p[2]).normalize(); const up = c.up ? new V3(...c.up) : new V3(0, 1, 0); if (c.roll) up.applyAxisAngle(f, c.roll); C.up.copy(up); C.fov = c.fov; C.aspect = this.w / this.h; C.lookAt(l[0], l[1], l[2]); C.updateMatrixWorld(true); this.look = new V3(...(c.f || l)); this.world.forest.fd = -this.look.z; if (c.far !== undefined) this.world.tracks.u.uFar.value = c.far; if (c.boost !== undefined) this.world.tracks.u.uBoost.value = c.boost; return c;
  }
  // 看看这一格里画面最多挪了几个像素，挪得多就多拍几个子帧
  need(S, sec) {
    if (S.n) return S.n; const at = (q) => { this.place(S, S.time(q), q); this.cam.updateProjectionMatrix(); }; at(sec); const C = this.cam, c = this.T.c, pts = []; const s = this.T.at(S.time(sec));
    for (const [nx, ny] of [[-1, -1], [0, -1], [1, -1], [-1, -0.5], [1, -0.5], [0, -0.5], [-1, 0], [1, 0], [0, 0.2], [-1, 0.7], [1, 0.7]]) { const v = new V3(nx, ny, 0.5).unproject(C).sub(C.position).normalize(); let L = 0.3, hit = null; for (let i = 0; i < 60; i++) { const x = C.position.x + v.x * L, y = C.position.y + v.y * L, z = C.position.z + v.z * L, h = y - c.height(x, -z); if (h < 0.02) { hit = new V3(x, y, z); break; } L += Math.max(0.05, h * 0.5); if (L > 60) break; } pts.push(hit || C.position.clone().addScaledVector(v, S.air || 14)); }
    const a = pts.map((q) => q.clone().project(C)), sa = new V3(s.x, s.y + 1, -s.d).project(C); at(sec + 0.5 / FPS); const b = pts.map((q) => q.clone().project(C)), s2 = this.T.at(S.time(sec + 0.5 / FPS)), sb = new V3(s2.x, s2.y + 1, -s2.d).project(C); let m = Math.hypot((sb.x - sa.x) * 960, (sb.y - sa.y) * 540); a.forEach((q, i) => { m = Math.max(m, Math.hypot((b[i].x - q.x) * 960, (b[i].y - q.y) * 540)); }); this.move = m; return clamp(Math.ceil(m / 2.6), 8, 56);
  }
  shoot(S, f, n0) {
    const W = this.world, r = this.r, sec = f / FPS, N = n0 || this.need(S, sec); this.setup(S); const O = W.post.out.uniforms; r.setRenderTarget(this.sum); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(0, 1); W.shadows.reset();
    for (let i = 0; i < N; i++) {
      const q = sec + (S.freeze ? 0 : ((i + 0.5) / N) * (0.5 / FPS)), t = S.time(q); this.seek(t); if (S.look) S.look(this, q); U_body(W, typeof this.body === 'function' ? this.body(q) : this.body); this.place(S, t, q);
      const j = halton(i + 1); this.cam.setViewOffset(this.w, this.h, j[0] - 0.5, j[1] - 0.5, this.w, this.h); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true);
      O.uWhite.value = S.white ? S.white(q) : 0; if (S.whiteC) O.uWC.value.set(...S.whiteC); W.frame(this.cam, this.vs, t, this.look); const ac = r.autoClear; r.autoClear = false; this.addM.uniforms.k.value = 1 / N; this.pass(this.addM, this.sum); r.autoClear = ac;
    }
    this.cam.clearViewOffset(); this.outM.uniforms.seed.value = ((f * 0.6180339 + S.i * 0.137) % 1) * 7; this.pass(this.outM, this.fin); r.readRenderTargetPixels(this.fin, 0, 0, this.w, this.h, this.buf); r.setRenderTarget(null); return N;
  }
  // 机位体检：离雪面多高，离最近的树（按枝条能伸到的范围）和护网多远
  clear(S) { this.T = track(S.take); const c = this.T.c, r = { id: S.id, snow: 9e9, tree: 9e9, net: 9e9 }; for (let f = 0; f < S.frames; f += 2) { const k = S.cam({ t: S.time(f / FPS), sec: f / FPS, u: f / S.frames, T: this.T, c, S, s: this.T.at(S.time(f / FPS)) }), [x, y, z] = k.p, d = -z, h = y - c.height(x, d); if (h < r.snow) { r.snow = h; r.snowAt = f; } for (let b = Math.floor(d / 10) - 1; b <= Math.floor(d / 10) + 1; b++) for (const o of c.buckets.get(b) || []) { const up = (y - o.y) / o.s; if (o.type !== 'tree' || up > 13) continue; const g = Math.hypot(o.x - x, o.d - d) - 2.3 * o.s * (1 - Math.max(0, up) / 13.5); if (g < r.tree) { r.tree = g; r.treeAt = f; } } const n = c.netSide(d); if (n && h < 1.9) { const g = Math.abs(x - c.netX(d, n)); if (g < r.net) { r.net = g; r.netAt = f; } } } return r; }
  // 换到某个镜头：能接着往前推就接着推，否则从头来
  open(S, again) { const t = S.time(0); if (!again && this.on === S && this.k * DT <= t) return; this.on = S; this.more = S.set?.more ?? 1; this.from = t; this.load(S.take); }
  meta(S, f) { const s = this.run.s, q = this.vs; return { f, t: S.time(f / FPS), d: q.d, speed: q.speed, sun: this.sun, passed: this.run.passed, time: this.run.time }; }
}
const U_body = (W, v) => { W.env.u.uBody.value.w = v; };
const halton = (i) => { const h = (b) => { let f = 1, r = 0, k = i; while (k > 0) { f /= b; r += f * (k % b); k = Math.floor(k / b); } return r; }; return [h(2), h(3)]; };

const find = (id) => shots(track).find((s) => s.id === id);
const st = (window.stage = new Stage()); const post = (u, body) => fetch(u, { method: 'POST', body });
window.film = {
  init: (w, h) => st.init(w, h), shots: () => shots(track).map((s) => ({ id: s.id, i: s.i, at: s.at, start: s.start, frames: s.frames, take: s.take, hud: !!s.hud, tag: s.tag, slow: s.slow })),
  async still(id, f, n = 16) { const S = find(id); if (st.on !== S || st.lastF > f) { st.on = null; st.open(S); } st.lastF = f; const N = st.shoot(S, f, n); await post(`/still?name=${id}-${String(f).padStart(3, '0')}`, st.buf.slice()); return { ...st.meta(S, f), N, move: st.move }; },
  // 一个镜头连续拍；上一格还在传的时候下一格已经在画
  async roll(id, from, to, n) { const S = find(id); st.on = null; st.open(S); let sent = null; const M = [], t0 = performance.now(); for (let f = from; f < to; f++) { const N = st.shoot(S, f, n); M.push({ ...st.meta(S, f), N }); const b = st.buf.slice(); if (sent) await sent; sent = post(`/frame?f=${f}`, b).then((r) => { if (!r.ok) throw new Error('传帧失败'); }); } await sent; return { ms: (performance.now() - t0) / Math.max(1, to - from), M }; },
  sound: (o) => renderSound(o, track), track, clear: () => shots(track).map((S) => st.clear(S)),
  events: (id) => track(id).events.map((e) => ({ type: e.type, t: e.t, d: e.sd, airT: e.airT, turns: e.turns })),
};
// 试机位：直接传一段镜头定义
import * as LENS from './lens.js';
window.film.bare = (on) => { st.noTracks = on; };
window.film.probe = async (name, src, f = 0, n = 16) => { const S = new Function(...Object.keys(LENS), 'track', `return (${src})`)(...Object.values(LENS), track); S.i = 0; S.sec ??= 2; S.time ??= (q) => S.t0 + q * (S.rate ?? 1); st.open(S); const N = st.shoot(S, f, n); await post(`/still?name=${name}`, st.buf.slice()); return { ...st.meta(S, f), N, move: st.move }; };
window.filmReady = true;

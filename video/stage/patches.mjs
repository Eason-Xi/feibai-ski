// 打包时对引擎源码做的画质替换。src/ 里的文件一个字都不动，只在内存里换掉这几处常数。
// 每条都必须正好匹配到，源码以后改了就会直接报错，不会悄悄失效。
export const PATCHES = {
  'gfx/glsl.js': [
    // 影子边缘的抖动点每个子帧换一套，平均以后就是真正柔和的影子，看不出网纹
    ['float ign(vec2 p){ return', 'float ign(vec2 p){ p+=floor(fract(uTime*vec2(733.1,417.7))*61.); return'],
  ],
  'gfx/post.js': [
    // 画面缓冲改用 16 位浮点，黄昏和夜空的渐变不出色带
    ['{ type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples: 4,', '{ type: THREE.HalfFloatType, samples: 4,'],
    ['new THREE.WebGLRenderTarget(a, b, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false })', 'new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })'],
    // 雪雾用全分辨率
    ['new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType', 'new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType'],
  ],
  'gfx/spray.js': [
    ['const N = 1100, F = 8;', 'const N = 7000, F = 8;'],
    // 贴近镜头时淡掉的距离、发射量改成可以逐镜头调
    ['a*=smoothstep(1.6,4.6,distance(vP,cameraPosition));', 'a*=smoothstep(uNr.x,uNr.y,distance(vP,cameraPosition));'],
    ['uniform vec4 uGr, uBody;', 'uniform vec4 uGr, uBody; uniform vec2 uNr;'],
    ['uGr: this.gr, uBody: this.body }', 'uGr: this.gr, uBody: this.body, uNr: (this.nr ||= { value: new THREE.Vector2(1.6, 4.6) }) }'],
    ['clamp(0.28 + 0.50 * pw + s.offp * 0.25, 0, 0.8) * (1 - 0.05 * br)', 'clamp(0.28 + 0.50 * pw + s.offp * 0.25, 0, 0.8) * (1 - 0.05 * br) * (this.thin || 1)'],
    ['this.acc += rate * dt; const out', 'this.acc += rate * dt * (this.more || 1); const out'],
  ],
  'gfx/skier.js': [
    // 近景里外套下摆和领口会露出身体的肤色：头以下的皮肤一律换成裤子的深色
    ['else if(m==9){ alb=vec3(.52,.32,.24); }', 'else if(m==9){ alb=mix(vec3(.030,.034,.043),vec3(.52,.32,.24),step(1.50,R.y)); }'],
  ],
  'gfx/forest.js': [
    ['new Float32Array(64 * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute(\'iMisc\', new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4)', 'new Float32Array(600 * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute(\'iMisc\', new THREE.InstancedBufferAttribute(new Float32Array(600 * 4), 4)'],
    ['if (n[k] >= 64) continue;', 'if (n[k] >= 600) continue;'],
    // 投影子的树跟着镜头看的地方走：航拍时镜头和被拍的山坡离得很远
    ['t.cast.visible = t.d1 > d - 300 && t.d0 < d + 430;', 't.cast.visible = t.d1 > (this.fd ?? d) - 760 && t.d0 < (this.fd ?? d) + 760;'],
  ],
  'gfx/props.js': [
    // 有终点的雪道把旗门、标杆、石头全摆上，航拍时整面山坡都看得见
    ['const c = this.c, lo = d - 90, hi = d + 520;', 'const c = this.c, lo = c.endless ? d - 200 : -60, hi = c.endless ? d + 640 : c.length + 300;'],
  ],
  'gfx/shadow.js': [
    ['constructor(renderer, env, scale = 1)', 'constructor(renderer, env, scale = 2)'],
    ['{ R: 34, drop: 0.05, n: 2048, move: 9,', '{ R: 54, drop: 0.05, n: 2048, move: 6,'],
    ['{ R: 125, drop: 0.35, n: 2048, move: 34,', '{ R: 180, drop: 0.35, n: 2048, move: 20,'],
    ['{ R: 430, drop: 1.6, n: 2048, move: 110,', '{ R: 640, drop: 1.6, n: 2048, move: 60,'],
    ['u.uShR.value.set(26, 100, 360, 0);', 'u.uShR.value.set(44, 148, 540, 0);'],
    ['this.sk = { R: 3.2, rt: depthRT(768)', 'this.sk = { R: 3.2, rt: depthRT(1536)'],
    ['this.sk2 = { R: 3.2, rt: depthRT(768)', 'this.sk2 = { R: 3.2, rt: depthRT(1536)'],
  ],
  'gfx/terrain.js': [
    // 雪面网格加密一倍，贴地的机位看板和雪的接触才准
    ['for (let u = 0; u <= 17.61; u += 0.8) a.push(u); let s = 0.8;', 'for (let i = 0; i <= 44; i++) a.push(i * 0.4); let s = 0.4;'],
    ['step = fine ? 1 : 10', 'step = fine ? 0.5 : 10'],
  ],
  'gfx/world.js': [
    // 离线渲染不赶时间：该铺的地形和树一次铺完
    ['this.terrain.stream(s.d, 1.6); this.forest.stream(s.d + 760, 1.2);', 'this.terrain.stream(s.d, 1e9); this.forest.stream(s.d + 760, 1e9);'],
  ],
};

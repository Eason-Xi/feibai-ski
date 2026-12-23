// 机位用的小工具。坐标和引擎一样：x 向右，y 向上，z = -d。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../src/core/mathx.js';
export { clamp, lerp, smooth };
export const ease = (u) => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
export const easeOut = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
export const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// 雪面上方 h 米的一点
export const on = (c, x, d, h) => [x, c.height(x, d) + h, -d];
// 用大地形的高度，机位不会跟着小坑包抖
export const over = (c, x, d, h) => { let y = 0, w = 0; for (let k = -4; k <= 4; k++) { const g = Math.exp(-k * k / 6); y += g * c.base(x, d + k * 1.1); w += g; } return [x, y / w + h, -d]; };
export const dirOf = (q) => { const l = Math.hypot(q.vx, q.vd) || 1; return [q.vx / l, q.vd / l]; };
// 沿着人的行进方向定机位：back 在后面几米，side 往右几米，h 离雪面多高
export const rig = (c, q, back, side, h, f = over) => { const [sx, sd] = dirOf(q), x = q.x - sx * back + sd * side, d = q.d - sd * back - sx * side; return f(c, x, d, h); };
// 正上方往下看：画面上方是坡上，人从上往下滑
export const top = (c, x, d, h, fov = 40, tilt = 0) => { const y = c.base(x, d); return { p: [x, y + h, -(d + tilt)], l: [x, y, -d - 0.01], up: [0, 0, 1], fov, f: [x, y, -d] }; };
// 横着的俯拍：画面右边是坡下，光从上面来
export const flat = (c, d, h, fov = 40, side = 0) => { const x = c.cx(d) + side, y = c.base(x, d); return { p: [x, y + h, -d], l: [x + 0.01, y, -d], up: [-1, 0, 0], fov, f: [x, y, -d] }; };
// 朝向在两头之间用四元数过渡，翻转的过程才平顺
export const facing = (s) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...s.p), new THREE.Vector3(...s.l), new THREE.Vector3(...(s.up || [0, 1, 0]))));
export const turnTo = (a, b, k) => { const q = facing(a).slerp(facing(b), k), f = new THREE.Vector3(0, 0, -1).applyQuaternion(q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(q); return { f: f.toArray(), up: u.toArray() }; };

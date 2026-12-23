// 把引擎和片场打成一个网页脚本，放到本机临时目录。
import { createRequire } from 'module'; import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'fs'; import { fileURLToPath } from 'url'; import path from 'path';
import { PATCHES } from './patches.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, '..', '..', 'src');
export const OUT = process.env.FEIBAI_VIDEO || '/tmp/feibai/video', DEPS = process.env.FEIBAI_DEPS || '/tmp/feibai/deps';
export async function build() {
  const esbuild = createRequire(path.join(DEPS, 'x.js'))('esbuild'), used = new Set(); mkdirSync(OUT + '/build', { recursive: true });
  const R = await esbuild.build({ entryPoints: [path.join(here, 'stage.js')], bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', outfile: OUT + '/build/stage.bundle.js', nodePaths: [path.join(DEPS, 'node_modules')], loader: { '.webp': 'binary', '.png': 'binary', '.bin': 'binary' }, logLevel: 'error', write: false,
    plugins: [{ name: 'film', setup(b) { b.onLoad({ filter: /[\\/]src[\\/].*\.js$/ }, (a) => {
      const k = path.relative(src, a.path).split(path.sep).join('/'), P = PATCHES[k]; if (!P) return; let t = readFileSync(a.path, 'utf8');
      for (const [from, to] of P) { const n = t.split(from).length - 1; if (n !== 1) throw new Error(`${k} 里的替换对不上（找到 ${n} 处）：${from.slice(0, 60)}`); t = t.replace(from, () => to); } used.add(k); return { contents: t, loader: 'js' }; }); } }] });
  for (const k of Object.keys(PATCHES)) if (!used.has(k)) throw new Error('没有用到的替换：' + k);
  return Buffer.from(R.outputFiles[0].contents);
}
// 打成单个文件带到别的机器上用：node build.mjs 输出文件
if (process.argv[1] === fileURLToPath(import.meta.url)) { const f = process.argv[2] || OUT + '/build/stage.bundle.js'; const b = await build(); writeFileSync(f + '.tmp', b); renameSync(f + '.tmp', f); console.log('已打包', f, (b.length / 1048576).toFixed(1) + ' MB'); }

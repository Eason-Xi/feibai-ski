# 逐帧检查：重复帧、黑帧、突然的跳变、闪白次数、剪接点位置。python check.py 视频 [渲染目录/shots.json]
import sys, json, subprocess, numpy as np
V, SH = sys.argv[1], json.load(open(sys.argv[2])); FF = __import__('os').environ.get('FFMPEG', 'ffmpeg'); w, h = 320, 180
r = subprocess.run([FF, '-loglevel', 'error', '-i', V, '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True); X = np.frombuffer(r.stdout, np.uint8).reshape(-1, h, w, 3).astype(np.float32); print('解码', len(X), '帧，解码器报错：', r.stderr.decode()[:200] or '无')
d = np.array([np.abs(X[i] - X[i - 1]).mean() for i in range(1, len(X))]); d = np.r_[0, d]; m = X.mean((1, 2, 3)); cuts = [s['start'] for s in SH][1:]; big = []; name = lambda f: next(s['id'] for s in reversed(SH) if s['start'] <= f)
print('最小帧间差', round(float(d[1:].min()), 4), '在第', int(d[1:].argmin()) + 1, '帧；完全相同的帧', int((d[1:] == 0).sum())); print('黑帧（平均亮度低于 4）', [int(i) for i in np.where(m < 4)[0]][:5], '共', int((m < 4).sum()))
for i in range(3, len(d) - 3): # 镜头内部：这一帧的变化比前后都大很多
    if i in cuts or i - 1 in cuts or i + 1 in cuts: continue
    q = np.median(np.r_[d[i - 3:i], d[i + 1:i + 4]]); 
    if d[i] > 2.2 * q + 1.2: big.append((i, name(i), round(float(d[i]), 1), round(float(q), 1)))
print('镜头里的突变', big or '无'); det = [c for c in cuts if d[c] > 2.5 * np.median(np.r_[d[c - 4:c - 1], d[c + 2:c + 5]]) + 1]; print(f'剪接点 {len(cuts)} 个，画面上在预定帧发生明显变化的 {len(det)} 个；没有明显变化的', [(name(c)) for c in cuts if c not in det])
L = m; flash = [i for i in range(4, len(L)) if L[i] - L[i - 4] > 60]; g = []; [g.append(i) for i in flash if not g or i - g[-1] > 12]; print('亮度骤升（4 帧内超过 60 级）', [(i, name(i)) for i in g], '；任意一秒内最多', max([sum(1 for q in g if i <= q < i + 60) for i in g] or [0]), '次')

# 在编码前的无损片段上查同一件事：镜头内部有没有真的跳变或重复帧。python lossless.py 渲染目录
import sys, json, subprocess, numpy as np; from concurrent.futures import ThreadPoolExecutor
D = sys.argv[1]; SH = json.load(open(D + '/shots.json')); FF = __import__('os').environ.get('FFMPEG', 'ffmpeg'); w, h = 480, 270
def one(s):
    r = subprocess.run([FF, '-loglevel', 'error', '-i', f"{D}/{s['id']}.mkv", '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True); X = np.frombuffer(r.stdout, np.uint8).reshape(-1, h, w, 3); assert len(X) == s['frames'], (s['id'], len(X)); d = np.array([np.abs(X[i].astype(np.int16) - X[i - 1]).mean() for i in range(1, len(X))]); b = []
    # 局部突变：把画面分成 12×8 块，看有没有一块在某一帧突然变得比前后都多（冒出来的树、阴影跳变）
    P = np.stack([np.abs(X[i].astype(np.int16) - X[i - 1])[:264].reshape(8, 33, 12, 40, 3).mean((1, 3, 4)) for i in range(1, len(X))]); loc = []
    for i in range(3, len(P) - 3):
        q = np.median(np.r_[P[i - 3:i], P[i + 1:i + 4]], 0); e = P[i] - 2.2 * q - 6; 
        if e.max() > 0: y, x = np.unravel_index(e.argmax(), e.shape); loc.append((i + 1, int(x), int(y), round(float(P[i, y, x]), 1), round(float(q[y, x]), 1)))
        if d[i] > 2.0 * np.median(np.r_[d[i - 3:i], d[i + 1:i + 4]]) + .8: b.append((i + 1, round(float(d[i]), 2)))
    return s['id'], round(float(d.min()), 3), b, loc
with ThreadPoolExecutor(3) as ex:
    for id, mn, b, loc in ex.map(one, SH): print(f'{id:4s} 最小帧间差 {mn}  整体突变 {b or "无"}  局部突变 {loc[:6] or "无"}{" 共" + str(len(loc)) if len(loc) > 6 else ""}')

# 逐个测采样的真实音高（自相关，取多帧中位数），写成表。文件名里的八度不一定可信，以测出来的为准。
import os, re, sys, json, warnings, numpy as np; warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
from scipy.io import wavfile
SRC = os.environ.get('VSCO', '/tmp/feibai/video/dl/vsco')
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def load(p):
    sr, x = wavfile.read(p); x = x.astype(np.float64) / (2147483648.0 if x.dtype == np.int32 else 32768.0); return sr, (x if x.ndim > 1 else np.stack([x, x], 1))
def named(f):
    if 'Upright Piano' in f: return min(108, 21 + 2 * int(re.search(r'_(\d\d\d)\.wav', f).group(1))), True  # 见原库 MappingChart.txt
    m = re.search(r'_([A-G]#?)(\d)_v', f); return (NAMES[m.group(1)] + 12 * (int(m.group(2)) + 1), False) if m else (None, False)
def f0(x, sr, guess):
    # 在猜测音高上下 1.2 个半音里找自相关峰，抛物线插值到亚采样
    n = int(max(0.12, 14 / guess) * sr); out = []
    for s in range(0, max(1, len(x) - 2 * n - 1), max(1, (len(x) - 2 * n) // 14)):
        a = x[s:s + 2 * n]; 
        if len(a) < 2 * n or np.sqrt(np.mean(a * a)) < 1e-4: continue
        w = a[:n] - a[:n].mean(); lo, hi = int(sr / guess / 1.075), int(sr / guess * 1.075) + 2; r = np.array([np.dot(w, a[k:k + n]) / (np.sqrt(np.dot(a[k:k + n], a[k:k + n]) * np.dot(w, w)) + 1e-12) for k in range(lo, hi)]); k = int(r.argmax())
        if 0 < k < len(r) - 1: d = (r[k - 1] - r[k + 1]) / (2 * (r[k - 1] - 2 * r[k] + r[k + 1])); out.append((sr / (lo + k + d), r[k]))
    if not out: return 0, 0
    out = np.array(out); g = out[out[:, 1] > np.median(out[:, 1]) - 0.05]; return float(np.median(g[:, 0])), float(np.median(out[:, 1]))
def one(f):
    k, sure = named(f)
    if k is None: return None
    sr, x = load(os.path.join(SRC, f)); m = x.mean(1); e = np.abs(m); on = int(np.argmax(e > e.max() * 0.05)); piano = 'Piano' in f; spic = 'pic' in f.split('__')[-2]; seg = m[on + int((0.12 if piano else 0.05 if spic else 0.5) * sr):on + int((1.6 if piano else 0.45 if spic else 3.0) * sr)]
    best = None
    for o in ([0] if sure else [0, 12, 24]):
        h = 440 * 2 ** ((k + o - 69) / 12); f, r = f0(seg, sr, h)
        if f > 0: 
            score = r + (0.004 * o / 12); best = max(best, (score, f, k + o)) if best else (score, f, k + o)
    # 自相关对低八度也会给高分：取分数接近最高的里面最高的那个八度
    c = []
    for o in ([0] if sure else [24, 12, 0]):
        f, r = f0(seg, sr, 440 * 2 ** ((k + o - 69) / 12)); c.append((r, f, k + o))
    top = max(q[0] for q in c); r, f, key = next(q for q in c if q[0] > top - 0.06); cents = 1200 * np.log2(f / (440 * 2 ** ((key - 69) / 12)))
    return dict(key=int(key), cents=round(float(cents), 1), conf=round(float(r), 3), onset=round(on / sr, 4), rms=round(float(20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)), 1), len=round(len(m) / sr, 2))
if __name__ == '__main__':
    F = sorted(f for f in os.listdir(SRC) if f.endswith('.wav') and re.search('Piano|Strings', f))
    with ProcessPoolExecutor(3) as ex: R = dict(zip(F, ex.map(one, F, chunksize=4)))
    json.dump(R, open(os.path.join(SRC, 'pitch.json'), 'w'), indent=0, ensure_ascii=False)
    for g in ['Upright Piano', 'susVib', 'Viola Section', 'Cello Section__susvib', 'Cello Section__spic', 'Spic', 'Contrabass']:
        L = [(v['key'], v['cents'], v['conf'], f) for f, v in R.items() if g in f]; L.sort(); print('##', g, len(L), ' '.join(f"{a}:{b:+.0f}{'?' if c < 0.8 else ''}" for a, b, c, _ in L))
    print('偏差超过 10 音分的', sum(abs(v['cents']) > 10 for v in R.values()), '个，共', len(R))

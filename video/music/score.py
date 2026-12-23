# 宣传片配乐：100 BPM，112 拍。主旋律和和弦取自游戏里《追光》的曲子（F–Em–Dm–C），用 VSCO 2 CE 的采样演奏。
import os, re, json, sys, warnings, numpy as np; warnings.filterwarnings('ignore')
from scipy.io import wavfile
from scipy.signal import resample, fftconvolve, butter, sosfilt
from pitch import load, SRC
SR, BEAT, BEATS = 48000, 0.6, 112; N = int(BEATS * BEAT * SR); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/feibai/video/audio'
P = json.load(open(os.path.join(SRC, 'pitch.json'))); rnd = np.random.default_rng(20)
G = {'piano': 'Upright Piano__Player_dyn1', 'pianof': 'Upright Piano__Player_dyn2', 'vln': 'Violin Section__susVib', 'vla': 'Viola Section__susvib', 'vc': 'Cello Section__susvib', 'cb': 'Solo Contrabass__SusVib', 'vcs': 'Cello Section__spic', 'vlns': 'Violin Section__Spic'}
S = {g: sorted([(v['key'], v['cents'], v['onset'], v['rms'], f) for f, v in P.items() if k in f and v['conf'] > 0.5]) for g, k in G.items()}
REF = {g: float(np.median([q[3] for q in L])) for g, L in S.items()}
raw, cache = {}, {}
def rd(f):
    if f not in raw: raw[f] = load(os.path.join(SRC, f))
    return raw[f]
def shift(f, semis, secs, onset): # 变调和换采样率一次做完；整段傅里叶重采样，不引入走样
    k = (f, round(semis, 3), round(secs, 2)); 
    if k in cache: return cache[k]
    sr, x = rd(f); r = 2 ** (semis / 12); a = max(0, int((onset - 0.004) * sr)); n = int(secs * r * sr); y = x[a:a + n]; m = int(len(y) / sr / r * SR); pad = 2048; y = np.vstack([np.zeros((pad, 2)), y, np.zeros((pad, 2))]); M = int(round(len(y) / sr / r * SR)); z = resample(y, M, axis=0); o = int(round(pad / sr / r * SR)); cache[k] = z[o:o + m]; return cache[k]
BUS = {b: np.zeros((N + SR * 6, 2)) for b in ['piano', 'solo', 'str', 'low', 'perc']}
def put(bus, y, t, gain, pan=0.0):
    a = (pan + 1) * np.pi / 4; g = np.array([np.cos(a), np.sin(a)]) * np.sqrt(2) * gain; i = int(round(t * SR)); y = y[:len(BUS[bus]) - i]; BUS[bus][i:i + len(y)] += y * g
def note(g, key, beat, dur, vel=0.5, pan=0.0, att=None, rel=None, rr=0, bus=None):
    L = S[g]; d = min(abs(q[0] - key) for q in L); C = [q for q in L if abs(q[0] - key) == d]; q = C[rr % len(C)]; semis = key - q[0] - q[1] / 100
    att = {'vln': .22, 'vla': .25, 'vc': .16, 'cb': .10}.get(g, 0) if att is None else att; rel = {'piano': .5, 'pianof': .5, 'vln': .45, 'vla': .5, 'vc': .5, 'cb': .4, 'vcs': .1, 'vlns': .1}[g] if rel is None else rel
    secs = dur * BEAT + rel; y = shift(q[4], semis, min(secs + .05, 11), q[2]).copy(); n = len(y); e = np.ones(n); a = int(att * SR); 
    if a: e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    r0 = min(n, int(dur * BEAT * SR)); r = max(1, min(int(rel * SR), n - r0)); 
    if n > r0: e[r0:r0 + r] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2; e[r0 + r:] = 0
    e[-240:] *= np.linspace(1, 0, min(240, n))
    lev = 10 ** ((-22 - (q[3] * .75 + REF[g] * .25)) / 20) * vel ** 1.4; y *= e[:, None] * lev
    put(bus or ('piano' if 'piano' in g else 'low' if g in ('cb', 'vc', 'vcs') else 'str'), y, beat * BEAT, 1.0, pan); return y
hits = {}
def hit(name, beat, vel, pan=0.0, secs=4.0, semis=0.0, fade=.6):
    f = next(f for f in sorted(os.listdir(SRC)) if name in f); sr, x = rd(f); m = np.abs(x).max(1); on = np.argmax(m > m.max() * .08) / sr; y = shift(f, semis, secs, on).copy(); y /= np.abs(y).max() + 1e-9; n = int(fade * SR); y[-n:] *= np.linspace(1, 0, n)[:, None] ** 2; put('perc', y, beat * BEAT, .5 * vel, pan)
    f = next(f for f in sorted(os.listdir(SRC)) if name in f); sr, x = rd(f); m = x.mean(1); o = np.argmax(np.abs(m) > np.abs(m).max() * .1) + int(.15 * sr); w = m[o:o + sr]; F = np.abs(np.fft.rfft(w * np.hanning(len(w)), 2 ** 18)); fr = np.fft.rfftfreq(2 ** 18, 1 / sr); b = (fr > 60) & (fr < 220); return 69 + 12 * np.log2(fr[b][F[b].argmax()] / 440)

# ———— 谱子 ————
TH = [(0, 76, 3), (3.5, 79, 1.5), (6, 71, 2), (8, 74, 3), (12, 71, 3), (16, 72, 2), (18.5, 77, 1.5), (21, 76, 2.5), (24, 74, 2), (26.5, 71, 1.5), (28, 67, 4)] # 《追光》的旋律：(步, 音, 长)，这里一步等于一拍
F, Em, Dm, C, Am, Gc = dict(b=41, c=[57, 60, 64]), dict(b=40, c=[55, 59, 62]), dict(b=38, c=[57, 60, 65]), dict(b=36, c=[55, 59, 64]), dict(b=45, c=[57, 60, 64]), dict(b=43, c=[55, 59, 62])
def arp(ch, beat, n, vel, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=.5):
    a = [ch['b'] + 12, ch['c'][1], ch['c'][2], ch['c'][0] + 12, ch['c'][1] + 12]; a[1:] = sorted(a[1:])
    for i in range(int(round(n / step))): v = vel(beat + i * step) if callable(vel) else vel; note('piano', a[pat[i % len(pat)]], beat + i * step, 1.6, v * (1.12 if i % 4 == 0 else .92) * rnd.uniform(.95, 1.05), pan=.16)
def lin(a, b, x, y): return lambda t: float(np.interp(t, [a, b], [x, y]))

# 一、第三个镜头里，第一个音
note('piano', 76, 13, 6, .52, .05, bus='solo'); note('piano', 64, 13, 6, .22, -.05, bus='solo')
# 二、钢琴和弦乐一层层进来
g = lin(17, 32, .34, .56)
for ch, b, n in [(F, 17, 4), (Em, 21, 4), (Dm, 25, 4), (C, 29, 3)]:
    arp(ch, b, n, g); note('piano', ch['b'], b, n, g(b) * 1.0, -.15)
    if b >= 21: note('vc', ch['b'] + (12 if ch['b'] < 41 else 0), b, n, .42 + .02 * (b - 21), .25, rel=.5 if b < 29 else .10); note('vla', ch['c'][0], b, n, .34 + .015 * (b - 21), .12, rel=.5 if b < 29 else .10); note('vla', ch['c'][2], b, n, .30 + .015 * (b - 21), -.05, rel=.5 if b < 29 else .10)
    if b >= 25: note('cb', ch['b'] - 12 if ch['b'] >= 41 else ch['b'], b, n, .45, .1, rel=.4 if b < 29 else .10)
for s, k, l in [(17, 76, 3.4), (20.5, 79, 2.4), (23, 71, 2)]: note('pianof', k, s, l, .46, .02)
for s, k, l in [(25, 74, 3), (28, 76, 1), (29, 79, 3)]: note('vln', k, s, l, .44 + .02 * (s - 25), -.3, rel=.4 if s < 29 else .10); note('pianof', k, s, l, .44, .02)
for i in range(7): hit('BDrumNewhit_v4_rr%d' % (1 + i % 2), 25 + i, .20 + .03 * i, secs=2.2)
# 腾空：音乐全停。落地：重拍（D 大三和弦，接游戏里转体的铃声）
hit('BDrumNewhit_v7_rr1', 39, 1.0, secs=3.5); hit('BDrumNewhit_v6_rr2', 39, .5, secs=3.5)
for g_, k, v in [('cb', 38, .8), ('vc', 38, .75), ('vc', 45, .6), ('vla', 57, .55), ('vla', 62, .5), ('vln', 66, .42), ('vln', 69, .42)]: note(g_, k, 39, 1.0, v, {'cb': .1, 'vc': .25, 'vla': 0, 'vln': -.3}[g_], att=.02, rel=.35)
note('pianof', 38, 39, 1.6, .85, -.1); note('pianof', 50, 39, 1.6, .7, -.1); note('pianof', 57, 39, 1.6, .5, 0)
# 三、主旋律；天越暗，乐器越少
O = 40
for s, k, l in TH:
    b = O + s
    if b < 62: v = .62 if b < 56 else .54; note('vln', k, b, l + .35, v, -.28); 
    if b < 56: note('vln', k + 12, b, l + .3, .26, -.4)
    note('pianof' if b < 60 else 'piano', k, b, l + 1.2, .50 if b < 60 else .52, .02)
    if b < 56: note('vla', k - 12, b, l + .3, .34, .1)
for ch, b in [(F, 40), (Em, 48), (Dm, 56), (C, 64)]:
    low = ch['b'] - 12 if ch['b'] - 12 >= 30 else ch['b']
    if b < 56: note('cb', ch['b'] if ch['b'] < 40 else ch['b'] - 12 if ch['b'] - 12 >= 29 else ch['b'], b, 8, .52, .1)
    if b < 64:
        for q in (0, 4): note('vc', ch['b'] + (12 if ch['b'] < 40 else 0), b + q, 4.2, .50 - .10 * (b == 56), .28); note('vla', ch['c'][0], b + q, 4.2, .36 - .08 * (b == 56), .14); note('vla', ch['c'][1], b + q, 4.2, .30 - .06 * (b == 56), 0)
    else: note('vc', 48, 64, 3.6, .30, .28, rel=1.4)
    note('piano', ch['b'], b, 8 if b < 64 else 4, .50 if b < 64 else .36, -.18)
arp(F, 40, 8, .44); arp(Em, 48, 8, .46); arp(Dm, 56, 4, .38); arp(Dm, 60, 4, .30, (0, 2, 4, 2), 1); 
for i, b in enumerate([40, 44, 48, 52, 54, 56]): hit('BDrumNewhit_v5_rr%d' % (1 + i % 2), b, .62 if b in (40, 48) else .36, secs=3)
# 四、夜场：大提琴短弓、鼓越来越密，冲线最重
Q = .25; pat = [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 7, 0, 15, 12]
CH = [(Am, 72, 4), (F, 76, 4), (C, 80, 4), (Gc, 84, 4), (F, 88, 1), (Gc, 89, 1)]
for ch, b, n in CH:
    root = ch['b'] if ch['b'] >= 41 else ch['b'] + 12; third = 3 if ch is Am else 4
    for i in range(int(n / Q)): k = pat[i % 16]; k = {15: 12 + third}.get(k, k); t = b + i * Q; note('vcs', root + k - (12 if root >= 48 else 0) + 0, t, .28, (.62 if i % 4 == 0 else .44) + .010 * (t - 72), .22, rr=i)
    note('cb', root - 12, b, n, .55 + .01 * (b - 72), .1, att=.03)
    if b >= 80:
        up = [ch['c'][0] + 12, ch['c'][1] + 12, ch['c'][2] + 12, ch['c'][1] + 12]
        for i in range(int(n / .5)): note('vlns', up[i % 4], b + i * .5, .3, .46 + .015 * (b - 80), -.3, rr=i)
        for c in ch['c']: note('vla', c, b, n, .32 + .015 * (b - 80), .05, att=.08)
for i in range(18): b = 72 + i; hit('BDrumNewhit_v6_rr%d' % (1 + i % 2), b, .78 if i % 4 == 0 else .52, secs=2)
for i in range(18): 
    if i % 2: hit('BDrumNewhit_v4_rr%d' % (1 + i % 2), 72 + i + .75, .34, secs=1.6)
for i in range(int(18 / Q)):
    t = 72 + i * Q; lev = float(np.interp(t, [72, 80, 86, 90], [.07, .13, .22, .46])); w = 1.0 if i % 4 == 2 else .55 if i % 2 == 0 else .38; hit('Snare2-HitSN_v%d_rr%d' % (3 if t < 86 else 5, 1 + i % 2), t, lev * w, -.12, .8)
for s, k, l in [(80, 76, 1.5), (81.75, 79, 1), (83, 71, 1), (84, 74, 1.5), (86, 71, 2), (88, 72, 1), (89, 74, 1)]: note('vln', k, s, l + .2, .52 + .02 * (s - 80), -.3, att=.06); note('pianof', k, s, l + .3, .5, 0)
f = next(f for f in os.listdir(SRC) if 'susCymb1-cresc' in f); sr, x = rd(f); e = np.convolve(np.abs(x).max(1), np.ones(2205) / 2205, 'same'); pk = e.argmax() / sr; y = shift(f, 0, min(pk + 1.5, len(x) / sr), 0.004).copy(); y /= np.abs(y).max(); y[-int(.6 * SR):] *= np.linspace(1, 0, int(.6 * SR))[:, None]; st = 90 * BEAT - pk; put('perc', y[max(0, -int(st * SR)):], max(0, st), .16, -.1)
hit('BDrumNewhit_v7_rr1', 90, 1.25, secs=4); hit('BDrumNewhit_v7_rr2', 90, .7, secs=4); hit('susCymb1-hit_fff_rr1', 90, .34, -.1, 5, fade=3)
for g_, k, v in [('cb', 36, .9), ('vc', 36, .85), ('vc', 48, .8), ('vla', 55, .7), ('vla', 64, .65), ('vln', 67, .6), ('vln', 74, .55), ('vln', 79, .6)]: note(g_, k, 90, 1.9, v, {'cb': .1, 'vc': .25, 'vla': 0, 'vln': -.3}[g_], att=.015, rel=1.5)
for k, v in [(36 + 1 - 1, .9), (48, .8), (55, .6), (64, .5)]: note('pianof', k, 90, 3, v, -.05, rel=1.2)
# 五、一台钢琴弹回主旋律，最后停在全片的第一个音上
for s, k, l, v in [(93.5, 76, 3.4, .56), (97, 79, 2.4, .58), (99.5, 71, 1.8, .50), (101.5, 74, 2.6, .58), (104.5, 71, 1.4, .48), (106, 72, 1.6, .46), (107.5, 76, 8, .44)]: note('pianof' if v > .55 else 'piano', k, s, l + 1.4, v, .03, rel=1.2, bus='solo')
for b, L, n in [(93.5, [41, 53, 57, 60], 3.6), (97, [40, 52, 55, 59], 4.4), (101.5, [38, 50, 57, 60], 3), (104.5, [43, 50, 53, 59], 1.5), (106, [36, 48, 55, 64], 8)]:
    for i, k in enumerate(L): note('piano', k, b + i * (.25 if b < 106 else .18), n + 1.2, (.40 if i == 0 else .30) * (1 if b < 104 else .9), -.12, rel=1.6, bus='solo')

# ———— 混音 ————
def room(rt, pre, lo, hi, seed): # 人造厅堂：先几束早反射，再指数衰减，高频先没
    r = np.random.default_rng(seed); n = int(rt * 1.15 * SR); t = np.arange(n) / SR; h = r.standard_normal((n, 2)) * (10 ** (-3 * t / rt))[:, None]; d = sosfilt(butter(1, 2600, 'low', fs=SR, output='sos'), h, axis=0); m = np.exp(-t * 2.2)[:, None]; h = h * m + d * 1.6 * (1 - m); h = sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), h, axis=0); h *= np.minimum(1, t / .035)[:, None]; z = np.zeros((int(pre * SR), 2)); h = np.vstack([z, h])
    for ms, a in [(11, .5), (17, .42), (23, .36), (31, .3), (43, .22)]: i = int(ms * SR / 1000); h[i, 0] += a * 6 * r.choice([1, -1]); h[int(i * 1.13), 1] += a * 6 * r.choice([1, -1])
    return h / np.sqrt((h ** 2).sum(0).mean())
H = room(2.3, .018, 160, 9000, 7); mix = np.zeros((N + SR * 6, 2)); LV = {'piano': (.60, .30), 'solo': (1.38, .34), 'str': (1.55, .42), 'low': (1.15, .26), 'perc': (.80, .18)}
for b, x in BUS.items():
    if b in ('str', 'piano', 'solo'): x = sosfilt(butter(2, 110, 'high', fs=SR, output='sos'), x, axis=0) if b == 'str' else sosfilt(butter(1, 32, 'high', fs=SR, output='sos'), x, axis=0)
    d, w = LV[b]; wet = np.stack([fftconvolve(x[:, c], H[:, c])[:len(x)] for c in (0, 1)], 1); y = x * d + wet * w * d; mix += y; print(b, '峰值', round(float(np.abs(y).max()), 3), '响度粗估', round(float(20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9)), 1))
mix = mix[:N]
# 腾空那段连余响也很快收掉，只留风
t = np.arange(N) / SR / BEAT; mix *= np.interp(t, [32, 33.6, 34.4, 38.98, 38.99], [1, .45, 0, 0, 1])[:, None]
mix[-int(.5 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(.5 * SR)))[:, None] ** 2
os.makedirs(OUT, exist_ok=True); mix.astype(np.float32).tofile(OUT + '/music.f32'); print('音乐', N / SR, '秒，峰值', round(float(np.abs(mix).max()), 3))

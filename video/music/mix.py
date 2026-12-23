# 混音和母带：音效三层加音乐，做到 −14 LUFS、真峰值低于 −1 dBTP。最后画波形和频谱。
import sys, json, numpy as np, subprocess, re
from scipy.signal import resample_poly, butter, sosfilt, lfilter
from scipy.io import wavfile
SR, B = 48000, 0.6; D = sys.argv[1] if len(sys.argv) > 1 else '/tmp/feibai/video/audio'; rd = lambda n: np.fromfile(f'{D}/{n}.f32', np.float32).reshape(-1, 2).astype(np.float64)
bed, hit, air, mus = (rd(n) for n in ('bed', 'hit', 'air', 'music')); n = min(map(len, (bed, hit, air, mus))); bed, hit, air, mus = (x[:n] for x in (bed, hit, air, mus)); t = np.arange(n) / SR / B # 以拍为单位
def auto(*pts): return np.interp(t, *zip(*pts))[:, None]
# 每段的比例：开头和腾空、天黑让位给风；有音乐的地方风和刮雪退后一些，但一直听得见
g_bed = auto((0, 1.15), (8, 1.05), (12.8, .85), (17, .60), (31.8, .60), (32.2, .72), (38.9, .72), (39.05, .75), (40, .80), (58, .78), (66, .55), (72, .50), (72.02, .50), (90, .55), (92, .5), (112, .5))
g_hit = auto((0, .8), (32, .8), (38.9, 1.8), (39.9, 1.8), (40.2, .62), (66, .5), (72, .62), (89.9, .7), (90, 1.3), (112, .8))
g_air = auto((0, 3.3), (13, 2.2), (20, 1.5), (31.8, 1.6), (32.5, 3.0), (38.8, 3.0), (39.2, 1.5), (62, 1.6), (68, 3.0), (71.9, 3.0), (72, 1.0), (90, 1.2), (92, 3.0), (100, 2.0), (112, 1.6))
g_mus = auto((0, 1.3), (17, 1.42), (25, 1.15), (32, .92), (38.9, .95), (40, 1.18), (72, 1.12), (84, 1.0), (89.9, .95), (94, .98), (112, 1.04))
stem = {'风和刮雪': bed * g_bed + air * g_air, '事件': hit * g_hit, '音乐': mus * g_mus}; x = sum(stem.values()); x = sosfilt(butter(2, 28, 'high', fs=SR, output='sos'), x, axis=0)
def kw(y): # BS.1770 的 K 计权
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y, axis=0); return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y, axis=0)
def lufs(y):
    z = kw(y); w, h = int(.4 * SR), int(.1 * SR); c = np.vstack([np.zeros((1, 2)), np.cumsum(z ** 2, 0)]); p = ((c[w:] - c[:-w]) / w).sum(1)[::h]; L = -.691 + 10 * np.log10(p + 1e-12); a = p[L > -70]; r = -.691 + 10 * np.log10(a.mean()) - 10; b = p[(L > -70) & (L > r)]; return -.691 + 10 * np.log10(b.mean()), L
def limit(y, ceil): # 四倍过采样找真峰值，提前 4 毫秒平滑压下去
    up = np.abs(resample_poly(y, 4, 1, axis=0)).max(1); m = up[:len(y) * 4].reshape(-1, 4).max(1); need = np.minimum(1, ceil / np.maximum(m, 1e-9)); from scipy.ndimage import minimum_filter1d; k = int(.004 * SR); g = minimum_filter1d(need, 2 * k + 1); w = np.hanning(2 * k + 1); g = np.convolve(np.pad(g, k, 'edge'), w / w.sum(), 'valid'); r = np.exp(-1 / (.12 * SR)); 
    e = lfilter([1 - r], [1, -r], 1 - g); g2 = 1 - np.maximum(1 - g, e); return y * g2[:, None], g2
gain = 1.0
for _ in range(6): y, g2 = limit(x * gain, 10 ** (-1.5 / 20)); L, _c = lufs(y); gain *= 10 ** ((-14.0 - L) / 20)
y, g2 = limit(x * gain, 10 ** (-1.5 / 20)); y[:int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))[:, None]; L, C = lufs(y); tp = 20 * np.log10(np.abs(resample_poly(y, 8, 1, axis=0)).max())
d = np.random.default_rng(1).triangular(-1, 0, 1, y.shape) / 32768 / 256; wavfile.write(D + '/mix.wav', SR, (np.clip(y + d, -1, 1) * 2147483647).astype(np.int32))
print(f'综合响度 {L:.2f} LUFS，真峰值 {tp:.2f} dBTP，整体增益 {20*np.log10(gain):.1f} dB，限幅最多压 {20*np.log10(g2.min()):.1f} dB')
seg = [('一 风', 0, 12.9), ('一 首音', 13, 17), ('二 渐入', 17, 25), ('二 林道', 25, 32), ('腾空', 34, 38.9), ('落地', 39, 40), ('三 主题', 40, 56), ('三 渐暗', 56, 66), ('三 全黑', 69, 72), ('四 夜场', 72, 84), ('四 冲刺', 84, 90), ('冲线', 90, 91.5), ('五 钢琴', 93.5, 107), ('五 尾音', 108, 112)]
for name, a, b in seg:
    i, j = int(a * B * SR), int(b * B * SR); f = lambda q: 20 * np.log10(np.sqrt((kw(q)[i:j] ** 2).sum(1).mean()) * gain + 1e-9); print(f'{name:6s} 总 {-.691+10*np.log10((kw(y)[i:j]**2).sum(1).mean()+1e-12):6.1f}  ' + '  '.join(f'{k} {f(v):6.1f}' for k, v in stem.items()))
json.dump(dict(lufs=L, tp=tp), open(D + '/mix.json', 'w'))

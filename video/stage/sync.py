# 音画对齐和爆音检查：python sync.py 音频目录 渲染目录/shots.json
import sys, json, numpy as np; from scipy.signal import butter, sosfilt; from scipy.io import wavfile
A, SH = sys.argv[1], json.load(open(sys.argv[2])); SR = 48000; cues = json.load(open(A + '/cues.json')); hit = np.fromfile(A + '/hit.f32', np.float32).reshape(-1, 2).mean(1); bad = 0
print('事件：画面上发生的帧 → 声音开始的帧')
for c in cues:
    if c['type'] not in ('gate', 'land', 'finish', 'graze'): continue
    t = c['sec']; i = int(t * SR); a = max(0, i - int(.05 * SR)); w = np.abs(hit[a:i + int(.12 * SR)]); e = np.convolve(w, np.ones(96) / 96, 'same'); base = e[:int(.045 * SR)].mean() if i > a else 0; pk = e.max(); k = np.argmax(e > base + .08 * (pk - base)); on = (a + k) / SR; d = (on - t) * 60; ok = abs(d) <= 1 or c['type'] == 'graze'; bad += not ok; print(f"  {c['shot']:4s} {c['type']:6s} 第 {c['frame']:7.1f} 帧 → {on * 60:7.1f} 帧，差 {d:+.2f} 帧{'' if ok else '  !!'}{'（擦身声本来就是渐起的）' if c['type'] == 'graze' else ''}")
sr, x = wavfile.read(A + '/mix.wav'); x = x.astype(np.float64) / 2147483648; m = x.mean(1); h = sosfilt(butter(4, 6000, 'high', fs=SR, output='sos'), m); worst = 0; print('剪接点爆音：前后 4 毫秒的高频尖峰，与附近 0.25 秒的比值（大于 4 才算可疑）')
for s in SH[1:]:
    i = int(s['start'] / 60 * SR); p = np.abs(h[i - 192:i + 192]).max(); r = np.r_[h[i - 12000:i - 400], h[i + 400:i + 12000]]; q = p / (np.percentile(np.abs(r), 99.5) + 1e-6); worst = max(worst, q); 
    if q > 4: print('  !!', s['id'], round(q, 1))
print(f'  {len(SH) - 1} 个剪接点，最大比值 {worst:.2f}；对不上的事件 {bad} 个')

# 抽 5 帧，和编码前的画面比平均色差。python color.py 成片 编码前的图目录（文件名是帧号）
import sys, os, subprocess, numpy as np; from PIL import Image
V, D = sys.argv[1:3]; worst = 0
for f in sorted(int(n[:-4]) for n in os.listdir(D) if n.endswith('.png')):
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', f'{max(0, f / 60 - 1):.6f}', '-i', V, '-vf', f"select='gte(t,{min(f / 60, 1) - .004:.4f})',scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int+lanczos,format=rgb24", '-frames:v', '1', '-f', 'rawvideo', '-'], capture_output=True).stdout; a = np.frombuffer(r, np.uint8).reshape(1080, 1920, 3).astype(float); b = np.asarray(Image.open(f'{D}/{f}.png').convert('RGB')).astype(float); d = np.abs(a - b).mean(); s = (a - b).mean((0, 1)); worst = max(worst, d); print(f'第 {f} 帧 平均色差 {d:.2f}，整体偏移 R{s[0]:+.2f} G{s[1]:+.2f} B{s[2]:+.2f}')
print('最大', round(worst, 2))

import sys, numpy as np; from PIL import Image
D = '/tmp/feibai/video/width'
for f in sys.argv[1:] or ['600']:
    a = np.asarray(Image.open(f'{D}/with-{f}.png')).astype(int); b = np.asarray(Image.open(f'{D}/e1-{int(f):03d}.png')).astype(int); d = np.abs(a - b).mean(2); rows = []
    for y in range(0, 1080, 1):
        x = np.where(d[y] > 9)[0]
        if len(x) == 0: continue
        g = np.split(x, np.where(np.diff(x) > 2)[0] + 1); w = max(len(q) for q in g); rows.append((y, w, float(d[y].max())))
    R = np.array(rows); print(f'第 {f} 格：雪痕从第 {int(R[0,0])} 行到第 {int(R[-1,0])} 行，覆盖其中 {len(R)/(R[-1,0]-R[0,0]+1)*100:.0f}% 的行；单条宽度（像素）', ' '.join(f'y{int(y0)}–{int(y0)+120}: 中位 {np.median(R[(R[:,0]>=y0)&(R[:,0]<y0+120),1]):.0f}，对比 {np.median(R[(R[:,0]>=y0)&(R[:,0]<y0+120),2]):.0f}' for y0 in range(int(R[0,0]), 1080, 120) if ((R[:,0]>=y0)&(R[:,0]<y0+120)).any()))

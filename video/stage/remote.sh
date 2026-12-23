#!/bin/sh
# 在 MacBook Pro 上跑：remote.sh test|full 。全部写在那边的 /tmp/feibai-film，日志写回 NAS。
N="/Volumes/CodingNas/飞白滑雪/video/打包"; R=/tmp/feibai-film; MODE="$1"; export PATH=/opt/homebrew/bin:$PATH FEIBAI_VIDEO=$R/out FEIBAI_DEPS=$R/deps FEIBAI_BUNDLE=$R/stage.bundle.js FEIBAI_FONTS=$R/fonts FEIBAI_HTML=$R/index.html FEIBAI_CUES=$R/audio/cues.json
exec > "$N/$MODE.log" 2>&1; set -e; echo "开始 $(date) $(hostname)"; sysctl -n machdep.cpu.brand_string; uptime; df -h /tmp | tail -1; node -v; ffmpeg -version | head -1
mkdir -p $R && tar -C $R -xzf "$N/film.tgz"; cd $R/stage
case "$MODE" in
  test) AT=0,0.5,1 N=16 node stills.mjs b2 d3 c4; mkdir -p "$N/对照"; cp $R/out/still/*.png "$N/对照/"; node render.mjs 1920 $R/t b2 d3; cp $R/t/*.json "$N/对照/";;
  full) export FEIBAI_VIDEO=$R/out; RESUME=1 node render.mjs 1920 $R/f; node overlay.mjs 1920 $R/f $R/f/over.mov; node lossless.mjs $R/f; node compose.mjs $R/f $R/f/over.mov $R/audio/mix.wav $R/out/film.mp4 ${CRF:-15} ${MAX:-22M}; ls -la $R/out/film.mp4; cp $R/out/film.mp4 "$N/film.mp4"; cp $R/f/*.json "$N/对照/";;
  clean) rm -rf $R; ls -d /tmp/feibai* 2>/dev/null || echo "已清空";;
esac; echo "完成 $(date)"; uptime

#!/bin/bash
# 正式版一条龙：渲染（每个镜头一个无损片段，断了再跑一次就从断的地方接着）→ 界面和字 → 逐帧检查 → 合成。final.sh 输出.mp4
set -e; H="$(cd "$(dirname "$0")" && pwd)"; T="${FEIBAI_VIDEO:-/tmp/feibai/video}"; F="$T/f1080"; mkdir -p "$F"; cd "$H"; echo "开始 $(date)"
RESUME=1 node render.mjs 1920 "$F"; echo "渲染完 $(date)"; cp "$T/audio/cues.json" "$F/"
node overlay.mjs 1920 "$F" "$F/over.mov"; node lossless.mjs "$F"; node compose.mjs "$F" "$F/over.mov" "$T/audio/mix.wav" "$1" "${CRF:-15}" "${MAX:-22M}" 2>&1 | tail -1; ls -la "$1"; echo "完成 $(date)"

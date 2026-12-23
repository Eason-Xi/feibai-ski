#!/bin/bash
# 把渲染要用的东西打成一个包，经 NAS 带到另一台机器。用完可以删。
set -e; H="$(cd "$(dirname "$0")" && pwd)"; T="${FEIBAI_VIDEO:-/tmp/feibai/video}"; D="${FEIBAI_DEPS:-/tmp/feibai/deps}"; P="$T/pack"; rm -rf "$P"; mkdir -p "$P/deps/node_modules" "$P/stage" "$P/audio" "$P/fonts" "$H/../打包"
node "$H/build.mjs" "$P/stage.bundle.js"; cp "$H"/*.mjs "$H/package.json" "$P/stage/"; cp "$H/../../src/index.html" "$P/index.html"; cp "$H/../fonts/"* "$P/fonts/"; cp "$T/audio/mix.wav" "$T/audio/cues.json" "$P/audio/"; cp -R "$D/node_modules/playwright-core" "$P/deps/node_modules/"
COPYFILE_DISABLE=1 tar -C "$P" -czf "$H/../打包/film.tgz" .; ls -la "$H/../打包/film.tgz"

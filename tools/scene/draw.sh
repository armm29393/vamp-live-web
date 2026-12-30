#!/bin/bash
# Paints the laptop at the top of the website again, after a change of scene.metal: about six minutes on an M1 Max.
#   tools/scene/draw.sh [<rays for a pixel>]      20 are enough to see how it looks, 420 are what the website has
# Needs a Mac with Xcode's command line tools, and cwebp.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
swiftc -O draw.swift -o "$work/draw"
"$work/draw" scene.metal "$work" "${1:-420}"
out="${OUT:-../../docs/img}"
cwebp -quiet -q 88 -m 6 "$work/scene.png" -o "$out/scene.webp"
cwebp -quiet -q 88 -m 6 -sharp_yuv "$work/scene-light.png" -o "$out/scene-light.webp"
ls -l "$out/scene.webp" "$out/scene-light.webp"

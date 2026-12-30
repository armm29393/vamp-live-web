#!/bin/bash
# Takes the website's pictures of the app and puts them into docs/img, English as they are and Thai as *-th.
#   tools/pictures.sh           all of them, about two minutes once the app is compiled
#   tools/pictures.sh check     only those whose name begins like this; share is the card for a link
# The app's repository is expected beside this one. APP names another folder that has its Cargo.toml.
# Needs a Mac with Rust, cwebp and Chrome. Nothing sounds, and the person's own songs aren't touched: the app gets a folder of
# its own without a sound device. The phone's address on the network is never in a picture.
# All are in the black theme, as the website is black. The laptop and the case at its top are drawn by scene/draw.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
only="${1:-}" out="${OUT:-$PWD/docs/img}" code="${APP:-$PWD/../vamp-live/app}" site=
app="$code/target/debug/livestems"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf "$work"; [ -z "$site" ] || kill "$site"' EXIT
# what shows when somebody shares the link: the top of the page itself, in larger letters and without what can be pressed
cards() {
    node tools/serve.mjs 0 > "$work/address" &
    site=$!
    until [ -s "$work/address" ]; do kill -0 $site; sleep 0.1; done
    local at a style
    at=$(cat "$work/address")
    style='document.head.append(Object.assign(document.createElement("style"), { textContent: `
        :root { --u: .84px; --m: 56px }
        .top nav, .side, .get, .say p:not(.note), .cue > * { display: none !important }
        .top { top: 24px } .top .brand { font-size: 26px }
        .say { top: 136px; width: 420px } .say h1 { font-size: 57px } .say h1:lang(th) { font-size: 52px } .say .note { margin-top: 20px; font-size: 24px }
        .laptop { top: 60px; right: 40px }` })); dispatchEvent(new Event("resize"))'
    node tools/look.mjs "$at" "$out/share.png" 1200x630 "$style" 'void (document.querySelector(".say .note").textContent = "Free for Mac and Windows")' "wait 300" &
    a=$!
    node tools/look.mjs "${at}th/index.html" "$out/share-th.png" 1200x630 "$style" 'void (document.querySelector(".say .note").textContent = "ฟรี ทั้ง Mac และ Windows")' "wait 300"
    wait $a
}
if [[ "$only" == share* ]]; then cards; exit; fi
# as the code is now, and not as it was when somebody last compiled it
(cd "$code" && cargo build)
# the practice songs are made once, and copied for every picture. What the settings leave out is as it was before there was a
# choice, so all of it is said
mkdir "$work/data"
echo '{"device":"-","lang":"En","skin":2,"tone":"Dark","greeted":true}' > "$work/data/settings.json"
LIVESTEMS_DATA="$work/data" "$app" --screenshot "$work/first.png"

# <name> <view,…> [<what is cut out of it: x y w h, in points of the window>] [<the same for Thai>]
shoot() {
    local name="$1" views="$2" cut="${3:-}" l
    [[ "$name" == "$only"* ]] || return 0
    for l in "" th; do
        local file="$name${l:+-$l}" crop=() x y w h
        cp -R "$work/data" "$work/$file"
        LIVESTEMS_DATA="$work/$file" LIVESTEMS_VIEW="${l:+$l,}black,$views" "$app" --screenshot "$work/$file.png"
        [ -n "$l" ] && [ -n "${4:-}" ] && cut="$4"
        if [ -n "$cut" ]; then
            read -r x y w h <<< "$cut"
            crop=(-crop $((x * 2)) $((y * 2)) $((w * 2)) $((h * 2)))
        fi
        cwebp -quiet -q 82 -m 6 -sharp_yuv ${crop[@]+"${crop[@]}"} "$work/$file.png" -o "$out/$file.webp"
        [ -z "${KEEP:-}" ] || cp "$work/$file.png" "$KEEP/"
    done
}
# <name> <the page: song or mix>, as a phone shows it
phone() {
    local name="$1" page="$2" l
    [[ "$name" == "$only"* ]] || return 0
    for l in "" th; do
        local file="$name${l:+-$l}"
        cp -R "$work/data" "$work/$file"
        LIVESTEMS_DATA="$work/$file" LIVESTEMS_PORT_FILE="$work/$file.port" LIVESTEMS_VIEW="${l:-en},black,lights,show" "$tests" remote_for_a_browser --ignored > "$work/$file.log" 2>&1 &
        until [ -s "$work/$file.port" ]; do kill -0 $! || { cat "$work/$file.log" >&2; exit 1; }; sleep 0.2; done
        node tools/look.mjs "http://127.0.0.1:$(cat "$work/$file.port")/#123456-$page" "$work/$file.png" 375x667@2 "wait 900"
        rm "$work/$file.port"
        wait $!
        cwebp -quiet -q 82 -m 6 -sharp_yuv "$work/$file.png" -o "$out/$file.webp"
        [ -z "${KEEP:-}" ] || cp "$work/$file.png" "$KEEP/"
    done
}
[[ -n "$only" && "$only" != phone* ]] || tests=$code/$(cd "$code" && cargo test --no-run 2>&1 | sed -n 's/.*(\(.*\))$/\1/p' | tail -1)

shoot stage stage,show &
shoot whole whole,show &
shoot desk desk,show &
wait
shoot import desk,import "108 47 1152 752" &
shoot check desk,ready,shared,solo,check "388 97 592 525" "388 97 592 511" &
shoot sections ready,sections,pick "0 88 1366 378" &
wait
phone phone-song song &
phone phone-mix mix &
wait
[ -n "$only" ] || cards
# the icon of the tab, and the one a phone puts on its home screen
sips -z 64 64 "$code/assets/icon/icon.png" --out "$out/icon.png" > /dev/null
sips -z 180 180 "$code/assets/icon/icon.png" --out "$out/icon-180.png" > /dev/null
# the pages say how large every picture is, and the app's window is as high as the screen lets it be that day
if [ "$out" = "$PWD/docs/img" ]; then
    for f in "$out"/*.webp; do
        read -r w h <<< "$(webpinfo "$f" | awk '/Width:/ { w = $2 } /Height:/ { h = $2 } END { print w, h }')"
        sed -i '' -E "s|(src=\"[^\"]*/$(basename "$f")\" width=\")[0-9]+(\" height=\")[0-9]+|\1$w\2$h|" docs/index.html docs/th/index.html
    done
fi
ls -l "$out"

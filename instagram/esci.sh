#!/bin/bash
# Pubblica lavoro/NOME.mp4: bash esci.sh NOME. Con --prova carica il video e controlla che si scarichi, senza toccare Instagram.
# Instagram scarica il video da GitHub: sta nel ramo instagram-video, un video per commit. Il ramo si può cancellare quando si vuole.
set -euo pipefail;cd "$(dirname "$0")";N=$1;V=$PWD/lavoro/$N.mp4;T=$PWD/lavoro/$N.txt;test -s "$V";test -s "$T"
U=$(git remote get-url origin);R=${REEL_REPO:-filippofalgares/sestante};B=instagram-video;D=$(mktemp -d);trap 'rm -rf "$D"' EXIT
g(){ git -C "$D" -c push.negotiate=false -c user.name=blackglass -c user.email=noreply@anthropic.com "$@";}
g init -q -b $B
if git ls-remote --exit-code --heads "$U" $B >/dev/null;then g fetch -q --depth 1 "$U" $B;g reset -q --soft FETCH_HEAD;fi
cp "$V" "$D/reel.mp4";g add reel.mp4;g diff --cached --quiet||g commit -q -m "Video $N";g push -q "$U" $B
L=https://raw.githubusercontent.com/$R/$(g rev-parse HEAD)/reel.mp4
if [ -z "${REEL_REPO:-}" ];then for i in 1 2 3 4 5 6;do curl -sfL -m 60 "$L" -o "$D/c" && cmp -s "$D/c" "$V" && break;[ $i = 6 ]&&{ echo "ERRORE il video caricato non si scarica" >&2;exit 1;};sleep 5;done;fi
if [ "${2:-}" = --prova ];then echo "Solo prova: $L";else python3 insta.py pubblica "$L" "$T";fi

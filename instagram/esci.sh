#!/bin/bash
# Pubblica lavoro/NOME.mp4: bash esci.sh NOME. Instagram scarica il video da un ramo temporaneo, che alla fine viene tolto.
set -euo pipefail;cd "$(dirname "$0")";N=$1;V=$PWD/lavoro/$N.mp4;T=$PWD/lavoro/$N.txt;test -s "$V";test -s "$T"
U=$(git remote get-url origin);R=${REEL_REPO:-filippofalgares/sestante};B=reel-$(date +%s);D=$(mktemp -d)
via(){ git -C "$D" push -q "$U" --delete "$B" 2>/dev/null||true;rm -rf "$D";};trap via EXIT
cp "$V" "$D/reel.mp4";git -C "$D" init -q -b "$B";git -C "$D" add reel.mp4;git -C "$D" -c user.name=blackglass -c user.email=noreply@anthropic.com commit -q -m "Video temporaneo";git -C "$D" push -q "$U" "$B"
python3 insta.py pubblica "https://raw.githubusercontent.com/$R/$B/reel.mp4" "$T"

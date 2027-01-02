#!/bin/bash
# Da lanciare all'inizio di ogni giro: programmi che servono, se mancano, e prova di accesso.
cd "$(dirname "$0")"
command -v ffmpeg >/dev/null||{ apt-get update -qq&&apt-get install -y -qq ffmpeg >/dev/null;}||echo "MANCA ffmpeg"
python3 -c 'import numpy' 2>/dev/null||pip install -q numpy 2>/dev/null||pip install -q --break-system-packages numpy||echo "MANCA numpy"
node -e 'require("playwright")' 2>/dev/null||echo "MANCA playwright"
python3 insta.py chi

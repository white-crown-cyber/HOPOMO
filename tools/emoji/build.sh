#!/bin/sh
# Rebuilds the font and the list the picker reads. Needs: pip install nanoemoji fonttools
set -e
cd "$(dirname "$0")"
out=$(mktemp -d)
rm -rf svg
python3 make_svgs.py
nanoemoji --color_format glyf_colr_1 --family "Hopomo Emoji" --output_file HopomoEmoji.ttf --build_dir "$out/colr" svg/*.svg
maximum_color --build_dir "$out/max" "$out/colr/HopomoEmoji.ttf"   # adds the SVG table Safari needs
python3 write_app_files.py "$out/max/Font.ttf"

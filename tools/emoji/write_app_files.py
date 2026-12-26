import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from make_svgs import everything

# Shown first in the picker: what people send most (Unicode's published ranking), then the rest in set order.
POPULAR = ('joy heart rofl like cry pray kiss adore love blush smiley grinning beaming laugh sweat smile plead winking sparkle fire '
           'think eyeroll party cool wow clap ok sad tear angry neutral smirk broken').split()

app = Path(__file__).parents[2] / 'frontend/src'
font = TTFont(sys.argv[1])
font.flavor = 'woff'
font.save(app / 'assets/hopomo-emoji.woff')

codes = {name: 0xF4E00 + i for i, (name, _, _) in enumerate(everything())}
assert len(codes) == len(everything()), 'two emoji share a name'
order = POPULAR + [n for n in codes if n not in POPULAR]
(app / 'shared/components/emojiSet.ts').write_text(
    '// Made by tools/emoji/build.sh. Codepoints are stored in posts and messages, so they never change.\n'
    '// Listed in picker order: most used first.\n'
    'export const EMOJI: [name: string, code: number][] = [\n'
    + ''.join(f"  ['{n}', 0x{codes[n]:X}],\n" for n in order) + ']\n')
print(len(codes), 'emoji')

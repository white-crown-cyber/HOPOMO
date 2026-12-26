import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from make_svgs import everything

# Shown first in the picker: the owner's list of what people here use most, then Unicode's ranking, then the rest.
POPULAR = ('smile hmm smirk sad-relieved sweat rofl joy cool neutral relaxed laugh eyeroll persevere relieved yawn hug adore love '
           'tongue winking blush pensive upside-down triumph confounded frowning scream swearing annoyed halo plead clown '
           'devil-angry devil giggle poop alien skull '
           'heart like cry pray kiss grinning beaming smiley sparkle fire think party wow clap ok sad tear angry broken').split()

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

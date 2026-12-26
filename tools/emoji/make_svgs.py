"""Draws the Hopomo emoji set as SVG files. Run: python make_svgs.py (writes ./svg)."""
from pathlib import Path

INK, WHITE, PINK = '#2A0660', '#fff', '#FF6B9A'

def radial(i, cx, cy, r, stops):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
    return f'<radialGradient id="{i}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{r}">{s}</radialGradient>'

def linear(i, y1, y2, stops):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="0" y1="{y1}" x2="0" y2="{y2}">{s}</linearGradient>'

def el(cx, cy, rx, ry, fill, extra=''):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" {extra}/>'
def path(d, fill, extra=''):
    return f'<path d="{d}" fill="{fill}" {extra}/>'
def line(d, w=6, color=INK):
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def at(x, y, body, s=1, r=0):
    return f'<g transform="translate({x} {y}) rotate({r}) scale({s})">{body}</g>'

DEFS = {
    'face': radial('face', -18, -30, 100, [(0, '#DCC6FF', 1), (.35, '#A873FF', 1), (.75, '#7C3AED', 1), (1, '#4C1D95', 1)]),
    'mad': radial('mad', -18, -30, 100, [(0, '#FF9BB5', 1), (.35, '#C2255C', 1), (.7, '#7C22C9', 1), (1, '#3B0D6E', 1)]),
    'sick': radial('sick', -18, -30, 100, [(0, '#E4F7C8', 1), (.4, '#9CC56B', 1), (.75, '#7C5CD6', 1), (1, '#44228C', 1)]),
    'red': radial('red', -8, -12, 36, [(0, '#FFC2D6', 1), (.35, '#FF4F86', 1), (1, '#B0003A', 1)]),
    'bone': radial('bone', -16, -28, 96, [(0, '#FFFFFF', 1), (.5, '#E4D9FF', 1), (1, '#9C86D9', 1)]),
    'blush': radial('blush', 0, 0, 1, [(0, '#FF5FAE', .95), (1, '#FF5FAE', 0)]),
}
WATER = linear('water', -20, 66, [(0, '#D9F6FF'), (.45, '#5CCBFF'), (1, '#1668D8')])
GOLD = linear('gold', -40, 40, [(0, '#FFF3A8'), (.5, '#FFC531'), (1, '#E07B00')])

def face(skin='face', blush=True):
    out = f'<circle cx="0" cy="0" r="66" fill="url(#{skin})"/>' + el(0, 0, 20, 10, WHITE, 'opacity="0.55" transform="translate(-24 -43) rotate(-30)"')
    if blush:
        # a unit circle scaled, so one gradient serves both cheeks
        out += ''.join(f'<g transform="translate({x} 16) scale(19 12)"><circle cx="0" cy="0" r="1" fill="url(#blush)"/></g>' for x in (-38, 38))
    return out

HEART = path('M0 19 C-32 -2 -23 -30 0 -13 C23 -30 32 -2 0 19Z', 'url(#red)') + el(0, 0, 6, 3.5, WHITE, 'opacity="0.8" transform="translate(-10 -11) rotate(-35)"')
def heart(x, y, s=1, r=0): return at(x, y, HEART, s, r)
def drop(x, y, s=1, r=0):
    return at(x, y, path('M0 -18 C-6 -6 -13 2 -13 9 C-13 25 13 25 13 9 C13 2 6 -6 0 -18Z', 'url(#water)') + el(-5, 8, 3, 6, WHITE, 'opacity="0.85"'), s, r)
def star(x, y, s=1, r=0):
    return at(x, y, path('M0 -22 L6 -8 L21 -7 L10 4 L13 19 L0 11 L-13 19 L-10 4 L-21 -7 L-6 -8Z', 'url(#gold)'), s, r)

def wet(x, y, s=1):
    return at(x, y, el(0, 0, 17, 21, '#1E0750') + el(0, 11, 12, 7, '#7C4DFF', 'opacity="0.8"') + el(6, -9, 7, 7, WHITE) + el(-6, 5, 3.5, 3.5, WHITE), s)
def dot(x, y, rx=9, ry=12): return el(x, y, rx, ry, INK) + el(x + 3, y - 5, 3.5, 3.5, WHITE)
eyes = dot(-22, -9) + dot(22, -9)
happy_eyes = line('M-37 -6 Q-23 -24 -9 -6 M9 -6 Q23 -24 37 -6', 7)
shut_eyes = line('M-38 -9 Q-23 5 -8 -9 M8 -9 Q23 5 38 -9', 7)
squeeze = line('M-39 -22 L-13 -10 L-39 1 M39 -22 L13 -10 L39 1', 8)
sad_brows = line('M-40 -26 Q-26 -30 -11 -42 M40 -26 Q26 -30 11 -42', 5)
joy_brows = line('M-35 -34 Q-21 -46 -8 -35 M8 -35 Q21 -46 35 -34', 5)
angry_brows = line('M-42 -32 L-9 -15 M42 -32 L9 -15', 9)
smile = line('M-30 18 Q0 46 30 18', 7)
small_smile = line('M-18 24 Q0 40 18 24', 6)
frown = line('M-22 42 Q0 22 22 42', 7)
grin = path('M-34 16 H34 Q28 56 0 56 Q-28 56 -34 16Z', INK) + path('M-28 21 H28 L24 30 H-24Z', WHITE) + path('M-17 49 Q0 34 17 49 Q0 60 -17 49Z', PINK)
open_o = el(0, 35, 14, 18, INK) + el(0, 44, 8, 6, PINK)
tongue = path('M-13 30 Q-13 60 2 60 Q17 60 14 30Z', PINK) + line('M1 34 V50', 3, '#D63D73') + line('M-28 26 Q0 40 28 24', 6)
waterfall = (path('M-34 0 C-44 20 -54 40 -50 62 Q-38 72 -24 62 C-12 42 -14 20 -13 0 Q-23 8 -34 0Z M34 0 C44 20 54 40 50 62 Q38 72 24 62 C12 42 14 20 13 0 Q23 8 34 0Z', 'url(#water)')
             + line('M-30 12 Q-38 30 -38 50 M30 12 Q38 30 38 50', 4, WHITE))
glasses = (path('M-50 -22 H-6 Q-6 12 -28 12 Q-50 12 -50 -22Z M6 -22 H50 Q50 12 28 12 Q6 12 6 -22Z', INK) + line('M-8 -18 H8 M-50 -20 L-63 -24 M50 -20 L63 -24', 5)
           + line('M-41 -14 L-32 -4 M15 -14 L24 -4', 4, WHITE))

# Order is the order in the picker. Codepoints follow it, so only ever add at the end.
EMOJI = [
    ('smile', 'face', eyes + smile),
    ('happy', 'face', joy_brows + eyes + grin),
    ('laugh', 'face', squeeze + grin),
    ('joy', 'face', squeeze + grin + drop(-60, 6, 1.3, 48) + drop(60, 6, 1.3, -48)),
    ('wink', 'face', dot(-22, -9, 11, 15) + line('M9 -7 Q22 -24 36 -7', 7) + tongue),
    ('tongue', 'face', happy_eyes + tongue),
    ('blush', 'face', happy_eyes + small_smile),
    ('love', 'face', heart(-23, -11, 1.4, -9) + heart(23, -11, 1.4, 9) + grin + heart(52, -48, .7, 20) + heart(-56, -44, .5, -22)),
    ('adore', 'face', line('M-40 -34 Q-28 -48 -10 -44 M40 -34 Q28 -48 10 -44', 5) + wet(-23, -7) + wet(23, -7) + small_smile),
    ('kiss', 'face', line('M-37 -12 Q-23 -26 -9 -12', 7) + wet(23, -10, .85) + line('M-6 18 Q14 20 2 29 Q16 36 -6 42', 6) + heart(40, 34, 1.35, 14)),
    ('cool', 'face', glasses + line('M-22 28 Q4 46 28 22', 7)),
    ('star', 'face', star(-23, -10, 1.15) + star(23, -10, 1.15) + grin),
    ('party', 'face', happy_eyes + grin + path('M-6 -70 L44 -58 L30 -28Z', 'url(#gold)') + el(33, -58, 7, 7, PINK) + el(-52, -40, 5, 5, '#5CCBFF') + el(56, 2, 5, 5, '#FFC531') + el(-58, 30, 4, 4, PINK)),
    ('think', 'face', line('M-36 -30 Q-22 -34 -8 -28 M8 -36 Q22 -50 36 -40', 5) + eyes + line('M-14 34 Q4 28 22 32', 6)),
    ('hmm', 'face', line('M-36 -12 H-9 M9 -12 H36', 6) + dot(-19, -4, 7, 8) + dot(26, -4, 7, 8) + line('M-18 32 H18', 6)),
    ('wow', 'face', joy_brows + eyes + open_o),
    ('shock', 'face', line('M-38 -40 Q-24 -52 -9 -42 M9 -42 Q24 -52 38 -40', 5) + el(-22, -10, 15, 18, WHITE) + el(22, -10, 15, 18, WHITE) + el(-22, -9, 5, 6, INK) + el(22, -9, 5, 6, INK) + el(0, 36, 16, 22, INK)),
    ('shy', 'face', sad_brows + dot(-20, -6, 8, 10) + dot(24, -6, 8, 10) + line('M-12 30 Q-6 24 0 30 Q6 36 12 30', 5) + el(-38, 14, 10, 6, PINK) + el(38, 14, 10, 6, PINK)),
    ('sleep', 'face', shut_eyes + el(0, 33, 10, 12, INK) + line('M30 -58 H46 L30 -42 H46', 5, WHITE) + line('M52 -38 H62 L52 -28 H62', 4, WHITE)),
    ('sad', 'face', sad_brows + eyes + frown),
    ('tear', 'face', sad_brows + wet(-23, -6, .85) + wet(23, -6, .85) + frown + drop(-34, 30, 1.15)),
    ('cry', 'face', sad_brows + shut_eyes + waterfall + path('M-22 52 Q-26 18 0 18 Q26 18 22 52 Q0 40 -22 52Z', INK)),
    ('plead', 'face', sad_brows + wet(-24, -5, 1.15) + wet(24, -5, 1.15) + line('M-10 42 Q0 34 10 42', 5)),
    ('angry', 'mad', angry_brows + dot(-21, -4) + dot(21, -4) + el(0, 34, 27, 12, INK) + line('M-20 34 H20 M-9 27 V41 M9 27 V41', 4, WHITE)),
    ('annoyed', 'face', angry_brows + dot(-21, -3, 8, 9) + dot(21, -3, 8, 9) + line('M-22 40 Q0 26 22 40', 6)),
    ('sick', 'sick', sad_brows + squeeze + line('M-26 36 Q-17 26 -8 36 Q0 46 9 36 Q17 26 26 36', 6) + drop(48, -34, .9)),
    ('sweat', 'face', happy_eyes + grin + drop(46, -38, 1.2, 24)),
    ('heart', None, heart(0, 8, 2.9)),
    ('broken', None, at(0, 8, path('M-4 19 C-32 -2 -23 -30 -2 -14 L-9 -5 L1 2 L-7 10Z', 'url(#red)'), 2.9, -6) + at(10, 8, path('M0 19 C32 -2 23 -30 -1 -13 L-6 -5 L4 2 L-4 10Z', 'url(#red)'), 2.9, 6)),
    ('fire', None, path('M4 -66 C10 -36 52 -24 50 18 C48 50 24 66 0 66 C-28 66 -50 46 -48 16 C-47 -4 -34 -18 -26 -24 C-26 -10 -18 -4 -12 -4 C-22 -30 -8 -54 4 -66Z', 'url(#face)')
                  + path('M2 -8 C6 10 28 18 26 40 C25 56 12 64 0 64 C-16 64 -28 54 -26 38 C-25 24 -10 14 2 -8Z', 'url(#red)') + path('M0 28 C4 38 14 42 12 52 C10 62 -10 62 -12 52 C-13 44 -4 38 0 28Z', 'url(#gold)')),
    ('sparkle', None, ''.join(at(x, y, path('M0 -40 Q6 -6 40 0 Q6 6 0 40 Q-6 6 -40 0 Q-6 -6 0 -40Z', 'url(#gold)'), s) for x, y, s in ((-12, 10, 1.3), (38, -34, .65), (42, 40, .45)))),
    ('like', None, path('M-22 -8 L-4 -42 Q0 -64 14 -60 Q28 -54 20 -28 L16 -14 H46 Q62 -12 58 4 Q66 14 54 24 Q60 36 46 42 Q50 58 32 60 H-2 Q-14 60 -22 52Z', 'url(#face)')
                  + path('M-56 -10 H-30 V58 H-56Z', 'url(#mad)') + line('M20 6 H52 M22 24 H48 M24 42 H42', 4, '#4C1D95')),
]

def svg(skin, body):
    body = (face(skin, skin == 'face') if skin else '') + body
    every = dict(DEFS, water=WATER, gold=GOLD)
    defs = ''.join(v for k, v in every.items() if f'url(#{k})' in body)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 152 152"><defs>{defs}</defs><g transform="translate(76 76)">{body}</g></svg>'

def everything():
    from more import MORE
    from hands import HANDS
    from later import LATER
    return EMOJI + MORE + HANDS + LATER

if __name__ == '__main__':
    out = Path(__file__).parent / 'svg'
    out.mkdir(exist_ok=True)
    for index, (name, skin, body) in enumerate(everything()):
        (out / f'emoji_u{0xF4E00 + index:x}.svg').write_text(svg(skin, body))
    print(len(everything()), 'emoji written')

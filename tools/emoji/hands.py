"""Hand gestures: rounded fingers on a palm, each with a dark edge so they read apart."""
import math
from make_svgs import *

EDGE, SKIN, LIGHT = '#3B0D8A', '#9466FF', '#C9A6FF'

def finger(x1, y1, x2, y2, w=22):
    d = f'M{x1} {y1} L{x2} {y2}'
    a = math.hypot(x2 - x1, y2 - y1) or 1
    ux, uy = (x2 - x1) / a, (y2 - y1) / a
    shine = f'M{x1 + ux * a * .35 - 4:.1f} {y1 + uy * a * .35:.1f} L{x2 - 4:.1f} {y2:.1f}'
    return line(d, w + 6, EDGE) + line(d, w, SKIN) + line(shine, w // 4, LIGHT)

def palm(cx, cy, rx, ry):
    return el(cx, cy, rx + 3, ry + 3, EDGE) + el(cx, cy, rx, ry, 'url(#face)')

def cuff(x=-24, y=52, w=48): return line(f'M{x} {y + 10} H{x + w}', 16, '#C2255C')

open_hand = (finger(-30, 6, -36, -34, 19) + finger(-10, 2, -12, -52, 20) + finger(12, 2, 14, -52, 20) + finger(32, 8, 40, -34, 19)
             + finger(-30, 36, -58, 10, 20) + palm(0, 24, 40, 34))
victory = finger(-10, 10, -28, -52) + finger(10, 10, 28, -52) + palm(0, 26, 34, 32) + finger(16, 16, 20, 30, 20) + finger(30, 20, 32, 34, 18) + finger(-30, 30, 6, 30, 20)
point_up = finger(-14, 16, -14, -56, 24) + palm(2, 28, 36, 30) + finger(8, 4, 12, 24) + finger(26, 10, 28, 30) + finger(-32, 28, 4, 34, 22)
fist = palm(0, 14, 44, 36) + ''.join(finger(x, -14, x, 12) for x in (-30, -10, 10, 30)) + finger(-38, 30, 14, 34, 22)
horns_hand = finger(-28, 14, -36, -48) + finger(30, 14, 38, -44, 20) + palm(0, 26, 36, 30) + finger(-10, 0, -10, 22) + finger(12, 0, 12, 22) + finger(-30, 34, 8, 38, 20)
ok = finger(6, 2, 12, -52, 20) + finger(24, 8, 36, -44, 19) + finger(38, 20, 54, -24, 18) + palm(8, 26, 34, 30) + '<circle cx="-24" cy="0" r="21" fill="none" stroke="#3B0D8A" stroke-width="22"/><circle cx="-24" cy="0" r="21" fill="none" stroke="#9466FF" stroke-width="16"/>'
thumb_down = None
spark = line('M-58 -40 L-46 -30 M-50 -60 L-42 -46 M58 -40 L46 -30', 6, '#FFC531')

def point(angle): return at(0, 0, point_up, 1, angle)

HANDS = [
    ('dislike', None, at(0, 0, next(b for n, _, b in EMOJI if n == 'like'), 1, 180)),
    ('open-hand', None, open_hand),
    ('wave', None, at(4, 4, open_hand, .92, 22) + line('M-60 -20 Q-52 -48 -28 -60 M-64 6 Q-66 -2 -62 -8', 5, '#C9A6FF')),
    ('punch', None, fist + line('M-62 -34 L-48 -26 M62 -34 L48 -26 M0 -52 V-38', 6, '#FFC531')),
    ('raised-fist', None, fist + cuff()),
    ('ok', None, ok),
    ('point-up', None, point(0)),
    ('index-up', None, point_up + cuff()),
    ('point-down', None, point(180)),
    ('point-left', None, point(-90)),
    ('point-right', None, point(90)),
    ('clap', None, at(-14, 8, open_hand, .72, -28) + at(16, 10, open_hand, .72, 14) + spark),
    ('raised-hands', None, at(-32, 8, open_hand, .62, -18) + at(32, 8, open_hand, .62, 18) + spark),
    ('pray', None, finger(-10, 30, -5, -48, 24) + finger(10, 30, 5, -48, 24) + finger(-22, 40, -12, -8, 20) + finger(22, 40, 12, -8, 20) + finger(-34, 58, -14, 30, 28) + finger(34, 58, 14, 30, 28) + spark),
    ('victory', None, victory),
    ('fingers-crossed', None, finger(-12, 10, 14, -52) + finger(10, 10, -8, -50) + palm(0, 26, 34, 32) + finger(16, 16, 20, 32, 20) + finger(30, 22, 32, 36, 18) + finger(-30, 30, 6, 30, 20)),
    ('handshake', None, finger(-56, 26, -10, 6, 34) + finger(56, 26, 10, 6, 34) + palm(0, 6, 28, 24) + ''.join(finger(x, 14, x + 12, 34, 16) for x in (-24, -10, 4)) + finger(-6, -8, 22, 2, 18) + cuff(-68, 16, 14) + cuff(54, 16, 14)),
    ('call-me', None, finger(-20, 4, -52, -30, 23) + finger(24, 16, 56, -6, 20) + palm(0, 24, 34, 32) + ''.join(finger(x, 2, x, 24, 19) for x in (-14, 6, 22))),
    ('rock', None, horns_hand),
    ('love-you', None, finger(-30, 36, -60, 2, 22) + horns_hand),
    ('vulcan', None, finger(-14, 6, -40, -46, 19) + finger(-6, 2, -20, -52, 19) + finger(6, 2, 20, -52, 19) + finger(14, 6, 40, -46, 19) + finger(-26, 36, -56, 16, 20) + palm(0, 26, 34, 32)),
    ('open-hands', None, at(-30, 6, open_hand, .64, -40) + at(30, 6, open_hand, .64, 40)),
]

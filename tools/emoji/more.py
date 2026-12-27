"""The second batch, built from the same parts. Appended after the first 32, never in front."""
from make_svgs import *

flat_eyes = line('M-32 -9 H-12 M12 -9 H32', 7)
small_eyes = dot(-21, -8, 7, 9) + dot(21, -8, 7, 9)
brows_up = line('M-36 -33 Q-22 -42 -9 -34 M9 -34 Q22 -42 36 -33', 5)
flat_mouth = line('M-22 30 H22', 7)
wavy = line('M-26 34 Q-17 24 -8 34 Q0 44 9 34 Q17 24 26 34', 6)
pucker = line('M-5 20 Q14 24 0 31 Q14 37 -5 44', 6)
kiss_heart_free = pucker
teeth = el(0, 34, 27, 13, INK) + line('M-20 34 H20 M-9 27 V41 M9 27 V41', 4, WHITE)
big_teeth = path('M-36 16 H36 Q32 52 0 52 Q-32 52 -36 16Z', INK) + path('M-30 21 H30 L27 31 H-27Z M-26 38 H26 L20 46 H-20Z', WHITE)
open_smile = path('M-28 18 H28 Q22 50 0 50 Q-22 50 -28 18Z', INK) + path('M-13 43 Q0 31 13 43 Q0 53 -13 43Z', PINK)
open_frown = path('M-22 46 Q-24 18 0 18 Q24 18 22 46 Q0 36 -22 46Z', INK)
side_eyes = ''.join(el(x, -9, 13, 14, WHITE) + el(x + 6, -9, 6, 8, INK) for x in (-22, 22))
up_eyes = ''.join(el(x, -9, 13, 15, WHITE) + el(x + 2, -17, 6, 7, INK) for x in (-22, 22))
wide_eyes = ''.join(el(x, -10, 14, 17, WHITE) + el(x, -9, 5, 6, INK) for x in (-22, 22))
x_eyes = line('M-32 -18 L-12 0 M-12 -18 L-32 0 M12 -18 L32 0 M32 -18 L12 0', 6)
halo = '<ellipse cx="0" cy="-64" rx="30" ry="8" fill="none" stroke="#FFC531" stroke-width="7"/>'
horns = path('M-58 -30 L-62 -70 L-32 -56Z M58 -30 L62 -70 L32 -56Z', 'url(#mad)')
mask = path('M-38 14 Q0 2 38 14 L34 42 Q0 66 -34 42Z', '#EDEBFF') + line('M-26 24 H26 M-26 36 H26', 3, '#B9B3E6') + line('M-38 16 L-62 2 M38 16 L62 2', 4, '#EDEBFF')
def hat(color, band): return path('M-34 -44 Q-34 -74 0 -68 Q34 -74 34 -44Z', color) + el(0, -44, 62, 10, color) + path('M-33 -53 H33 L34 -46 H-34Z', band)
def circle_glass(x): return f'<circle cx="{x}" cy="-9" r="19" fill="none" stroke="{WHITE}" stroke-width="5"/>'
def mini(x, y, s=1, r=0):  # a small hand used on faces
    return at(x, y, el(0, 0, 19, 15, INK) + el(0, 0, 16, 12, '#C9A6FF') + line('M-6 -3 V8 M3 -3 V9', 3, INK), s, r)
skull = (path('M-52 -8 C-52 -48 -28 -62 0 -62 C28 -62 52 -48 52 -8 C52 10 44 22 32 28 L30 52 Q0 62 -30 52 L-32 28 C-44 22 -52 10 -52 -8Z', 'url(#bone)')
         + el(-21, -6, 15, 17, INK) + el(21, -6, 15, 17, INK) + path('M0 8 L-8 24 H8Z', INK) + line('M-14 38 V52 M0 40 V55 M14 38 V52', 4))

F, M, S = 'face', 'mad', 'sick'
MORE = [
    ('grinning', F, eyes + open_smile),
    ('beaming', F, happy_eyes + big_teeth),
    ('rofl', None, at(0, 0, face() + squeeze + grin + drop(-45, 10, 1.0, 45) + drop(45, 10, 1.0, -45), 1, -28)),
    ('smiley', F, brows_up + eyes + grin),
    ('winking', F, dot(-22, -9, 11, 15) + line('M9 -7 Q22 -24 36 -7', 7) + smile),
    ('whistle', F, eyes + pucker),
    ('kissing-smile', F, happy_eyes + pucker),
    ('kissing-closed', F, shut_eyes + pucker),
    ('relaxed', F, happy_eyes + smile + el(-38, 15, 13, 8, PINK) + el(38, 15, 13, 8, PINK)),
    ('hug', F, happy_eyes + open_smile + mini(-44, 46, 1.25, 30) + mini(44, 46, 1.25, -30)),
    ('raised-brow', F, line('M-36 -28 H-9 M9 -36 Q22 -52 37 -40', 5) + eyes + flat_mouth),
    ('neutral', F, small_eyes + flat_mouth),
    ('no-mouth', F, small_eyes),
    ('eyeroll', F, up_eyes + flat_mouth),
    ('smirk', F, line('M-37 -14 H-9 M9 -14 H37', 5) + dot(-18, -6, 7, 8) + dot(27, -6, 7, 8) + line('M-20 32 Q8 40 28 18', 6)),
    ('persevere', F, sad_brows + squeeze + wavy),
    ('sad-relieved', F, sad_brows + eyes + frown + drop(48, -36, .9, 20)),
    ('zipper', F, eyes + line('M-30 32 H30', 6) + line('M-22 25 V39 M-10 25 V39 M2 25 V39 M14 25 V39', 4) + el(34, 40, 6, 9, 'url(#gold)')),
    ('hushed', F, brows_up + eyes + el(0, 33, 10, 12, INK)),
    ('sleepy', F, shut_eyes + small_smile + el(34, 30, 14, 17, 'url(#water)') + el(30, 25, 4, 6, WHITE)),
    ('tired', F, sad_brows + squeeze + open_frown),
    ('yawn', F, shut_eyes + el(0, 32, 17, 22, INK) + el(0, 43, 9, 7, PINK) + mini(30, 46, 1.2, -25)),
    ('relieved', F, shut_eyes + small_smile),
    ('tongue-out', F, eyes + tongue),
    ('squint-tongue', F, squeeze + tongue),
    ('drool', F, shut_eyes + open_smile + drop(30, 46, .8)),
    ('downcast', F, sad_brows + shut_eyes + frown + drop(-46, -34, 1, -20)),
    ('pensive', F, sad_brows + shut_eyes + line('M-14 36 Q0 28 14 36', 6)),
    ('confused', F, eyes + line('M-22 36 Q0 24 24 24', 7)),
    ('upside-down', None, at(0, 0, face() + eyes + smile, 1, 180)),
    ('frowning', F, eyes + frown),
    ('confounded', F, sad_brows + squeeze + line('M-24 40 L-12 28 L0 40 L12 28 L24 40', 6)),
    ('disappointed', F, shut_eyes + frown),
    ('worried', F, sad_brows + eyes + open_frown),
    ('triumph', F, angry_brows + line('M-35 -7 Q-23 3 -11 -7 M11 -7 Q23 3 35 -7', 7) + el(-5, 12, 3, 4, INK) + el(5, 12, 3, 4, INK) + line('M-22 49 Q0 30 22 49', 7)
     + ''.join(f'<g transform="scale({s} 1)">' + el(20, 24, 8, 7, '#EDEBFF') + el(32, 30, 11, 10, '#EDEBFF') + el(46, 35, 13, 11, '#EDEBFF') + '</g>' for s in (1, -1))),
    ('fearful', F, sad_brows + wide_eyes + open_o),
    ('weary', F, sad_brows + shut_eyes + open_frown),
    ('mind-blown', F, wide_eyes + open_o + ''.join(el(x, y, r, r, 'url(#gold)') for x, y, r in ((0, -57, 17), (-28, -55, 12), (28, -55, 12), (-46, -46, 7), (46, -46, 7))) + el(0, -54, 10, 10, PINK)),
    ('grimace', F, eyes + big_teeth),
    ('scream', F, brows_up + el(-22, -10, 13, 16, WHITE) + el(22, -10, 13, 16, WHITE) + el(0, 34, 16, 24, INK) + mini(-48, 28, 1.2, 70) + mini(48, 28, 1.2, -70)),
    ('hot', M, sad_brows + eyes + tongue + drop(-50, -30, .9, -20) + drop(50, -26, .9, 20)),
    ('cold', None, f'<circle cx="0" cy="0" r="66" fill="url(#water)"/>' + el(-24, -43, 18, 9, WHITE) + sad_brows + wide_eyes + big_teeth + path('M-30 -62 L-22 -40 L-16 -64Z M18 -65 L24 -44 L32 -60Z', WHITE)),
    ('zany', F, el(-22, -12, 16, 19, WHITE) + el(-20, -10, 8, 9, INK) + el(24, -6, 9, 11, WHITE) + el(24, -6, 4, 5, INK) + tongue),
    ('dizzy', F, x_eyes + open_o),
    ('woozy', F, line('M-36 -10 Q-22 -20 -8 -8', 7) + dot(22, -8) + wavy),
    ('unamused', F, line('M-40 -34 L-9 -27 M9 -27 L40 -34', 5)
     + ''.join(path(f'M{x - 17} -13 H{x + 17} Q{x + 16} 10 {x} 10 Q{x - 16} 10 {x - 17} -13Z', WHITE) + el(x - 7, -4, 7, 8, INK) + line(f'M{x - 18} -13 H{x + 18}', 7) for x in (-22, 22))
     + line('M-20 39 Q2 24 24 33', 7)),
    ('mask', F, happy_eyes + mask),
    ('thermometer', F, sad_brows + shut_eyes + flat_mouth + line('M4 32 L44 54', 9, WHITE) + el(46, 55, 8, 8, '#FF4F86')),
    ('bandage', F, sad_brows + eyes + frown + path('M-60 -46 Q0 -74 60 -46 L56 -30 Q0 -56 -56 -30Z', '#EDEBFF')),
    ('vomit', S, sad_brows + squeeze + el(0, 30, 24, 14, INK) + path('M-18 32 Q0 24 18 32 L24 64 Q0 74 -24 64Z', '#8BD24A')),
    ('sneeze', F, sad_brows + squeeze + path('M-30 24 Q0 10 30 24 L36 54 Q0 66 -36 54Z', '#EDEBFF') + mini(34, 50, 1.1, -20)),
    ('halo', F, happy_eyes + smile + halo),
    ('cowboy', F, eyes + grin + hat('#8A4B23', '#FFC531')),
    ('clown', F, eyes + grin + el(0, 8, 13, 13, 'url(#red)') + el(-56, -34, 18, 18, '#FF8A3D') + el(56, -34, 18, 18, '#FF8A3D')),
    ('lying', F, side_eyes + small_smile + path('M-4 4 H58 Q66 10 58 16 H-4Z', 'url(#mad)')),
    ('shush', F, eyes + el(0, 34, 8, 9, INK) + line('M0 62 V26', 17) + line('M0 62 V26', 12, '#C9A6FF')),
    ('giggle', F, happy_eyes + open_smile + mini(8, 46, 1.7, -10)),
    ('monocle', F, line('M-36 -28 H-10', 5) + dot(-22, -8) + el(22, -9, 17, 17, WHITE) + dot(22, -9, 8, 10) + circle_glass(22) + line('M38 4 L48 44', 4, WHITE) + line('M-18 36 Q0 28 18 36', 6)),
    ('nerd', F, dot(-22, -9) + dot(22, -9) + circle_glass(-22) + circle_glass(22) + line('M-4 -12 H4', 5, WHITE) + big_teeth),
    ('devil', M, horns + angry_brows + dot(-21, -4) + dot(21, -4) + grin),
    ('devil-angry', M, horns + angry_brows + dot(-21, -4) + dot(21, -4) + frown),
    ('skull', None, skull),
    ('crossbones', None, line('M-52 26 L52 62 M52 26 L-52 62', 14, '#E4D9FF') + at(0, -10, skull, .85)),
    ('alien', None, path('M0 -66 C46 -66 64 -36 60 -8 C54 30 22 66 0 66 C-22 66 -54 30 -60 -8 C-64 -36 -46 -66 0 -66Z', 'url(#face)') + el(-25, -6, 15, 24, INK, 'transform="translate(-10 0) rotate(-6)"') + el(25, -6, 15, 24, INK, 'transform="translate(10 0) rotate(6)"') + el(-32, -16, 5, 8, WHITE) + el(32, -16, 5, 8, WHITE) + small_smile.replace('24 Q0 40 18 24', '38 Q0 46 18 38').replace('M-18 ', 'M-18 ')),
    ('poop', None, path('M-56 44 Q-64 20 -38 16 Q-48 -8 -18 -14 Q-28 -40 6 -62 Q8 -42 26 -34 Q44 -24 34 -10 Q58 -6 46 18 Q66 26 56 46 Q46 62 0 62 Q-46 62 -56 44Z', 'url(#face)') + el(-17, 14, 12, 13, WHITE) + el(17, 14, 12, 13, WHITE) + el(-15, 16, 5, 6, INK) + el(15, 16, 5, 6, INK) + path('M-20 36 H20 Q14 54 0 54 Q-14 54 -20 36Z', INK)),
]

"""Added afterwards. Always at the very end, so earlier codepoints never move."""
from make_svgs import *
from more import angry_brows

LATER = [
    ('swearing', 'mad', angry_brows + dot(-21, -5) + dot(21, -5) + path('M-48 18 H48 V46 H-48Z', INK)
     + line('M-38 26 L-28 38 M-28 26 L-38 38', 4, '#fff') + line('M-18 27 H-6 M-18 37 H-6 M-15 23 V41 M-9 23 V41', 3, '#FFC531')
     + line('M8 24 V34 M8 40 V41', 5, '#FF6B9A') + '<circle cx="30" cy="32" r="8" fill="none" stroke="#5CCBFF" stroke-width="4"/>'),
]

# Third-party notices

## Noto Color Emoji

Hopomo shows emoji with Google's [Noto Color Emoji](https://github.com/googlefonts/noto-emoji) font (SIL Open Font License 1.1), packaged by [Fontsource](https://fontsource.org) as `@fontsource/noto-color-emoji` and served by the app itself. On devices that cannot display this font format, the device's own emoji are shown.

Noto is a Google project. Hopomo is not affiliated with or endorsed by Google.

## Hopomo Emoji
Hopomo's own artwork, drawn in `tools/emoji/make_svgs.py`. The font is built with nanoemoji:
`nanoemoji --color_format glyf_colr_1 svg/*.svg`, then `maximum_color` to add the SVG table for Safari, saved as WOFF.

# League badges

`make.js` draws the roundel (header, browser tab, phone icon) and the shield (link preview card).

    node tools/badge/make.js icons /tmp

Writes the `icons/` PNGs, plus `sloots-badge.png`, `sloots-shield.png` and `header.svg` (the inline badge in `index.html`) to the second folder.
Needs Playwright and the `@fontsource/archivo` and `@fontsource/inter` fonts; paths are at the top of the script.
Colors are in `PAL` (`white` is the one in use). When an icon changes, raise the `?v=` number in `index.html` and `site.webmanifest`.

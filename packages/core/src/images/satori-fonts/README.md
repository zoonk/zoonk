# Fonts for pictures `next/og` draws

Satori, the engine inside `next/og`, sets the words of every share card and a certificate's own words with these fonts (`../satori-fonts.ts`). It downloads any letter they lack from Google as it draws, and when that fails the picture is kept without the letter and nothing says so. So **a language in a script that isn't here gets its font here first**. All are under the SIL Open Font License (`OFL.txt`).

Satori takes no variable fonts, so each weight is a static instance, and the Satori inside `next/og` leaves a wide gap after every word it kerns ([vercel/next.js#101100](https://github.com/vercel/next.js/issues/101100)), so the Geist copies have no `GPOS` table.

| File                       | From                                                | How                                                                                                             |
| -------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Geist-{400,500,640}.ttf`  | google/fonts `ofl/geist/Geist[wght].ttf`            | `fonttools varLib.instancer … wght=<weight>`, then `GPOS` removed                                               |
| `NotoSans-{400,640}.ttf`   | google/fonts `ofl/notosans/NotoSans[wdth,wght].ttf` | instanced at each weight and `wdth=100`, subset to the characters Geist lacks (Greek, rarer Latin and Cyrillic) |
| `NotoSansJP-{400,640}.ttf` | google/fonts `ofl/notosansjp/NotoSansJP[wght].ttf`  | instanced at each weight, whole: names and titles carry characters no standard set holds (髙﨑, 𠮷野)           |
| `NotoSansKR-{400,640}.ttf` | google/fonts `ofl/notosanskr/NotoSansKR[wght].ttf`  | instanced at each weight, subset to every Hangul syllable, jamo and the signs a Korean keyboard writes (㈜, Ⅱ)  |

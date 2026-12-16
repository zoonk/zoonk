# Certificate fonts

The certificate renderer (`../certificate-image.tsx`) bundles its fonts so a render never fetches one. All are under the SIL Open Font License (`OFL.txt`).

## Satori (this folder)

Satori draws the certificate's own words. It takes no variable fonts, so each weight is a static instance, and the Satori inside `next/og` leaves a wide gap after every word it kerns ([vercel/next.js#101100](https://github.com/vercel/next.js/issues/101100)), so the Geist copies have no `GPOS` table.

| File                              | From                                                | How                                                                                                      |
| --------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `Geist-{400,500,560,620,640}.ttf` | google/fonts `ofl/geist/Geist[wght].ttf`            | `fonttools varLib.instancer … wght=<weight>`, then `GPOS` removed                                        |
| `GeistMono-{400,500,600}.ttf`     | google/fonts `ofl/geistmono/GeistMono[wght].ttf`    | same                                                                                                     |
| `NotoSans-400.ttf`                | google/fonts `ofl/notosans/NotoSans[wdth,wght].ttf` | instanced at `wght=400 wdth=100`, subset to the characters Geist lacks (Greek, rarer Latin and Cyrillic) |
| `NotoSansJP-400.ttf`              | google/fonts `ofl/notosansjp/NotoSansJP[wght].ttf`  | instanced at 400, subset to JIS X 0208, kana and punctuation                                             |
| `NotoSansKR-400.ttf`              | google/fonts `ofl/notosanskr/NotoSansKR[wght].ttf`  | instanced at 400, subset to every Hangul syllable, jamo and punctuation                                  |

A character missing from the Japanese or Korean subsets falls back to `next/og`'s Google Fonts fetch.

## Pango

Names and titles, which can be in any script, are shaped by Pango through `sharp`, with the fonts Core shares with every picture whose text we set ([their README](../../../../../../packages/core/src/images/fonts/README.md)).

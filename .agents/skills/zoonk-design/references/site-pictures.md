# Site pictures

The pictures on [the public site](public-site.md): what they show and how they're made.

- **A real screen.** Capture a reachable product state in the [local studio](../../../../scripts/marketing/studio/): one capture per screen, at a phone's width and three times its pixels, in every language, light and dark (`pieces.ts`). Only the things to touch ship product JavaScript.
- **It agrees with the page.** A picture's subject, course, language and exam are those of the words beside it, and it appears once on a page.
- **A phone only where the page is about the phone.** The download page draws one around whole screens (`Piece`'s `device`); everywhere else a screen is a card.
- **Clean edges.** A capture ends on a whole line (`through`, `part` or `cut` in `pieces.ts`), never on half a row or an orphan divider.
- **One command.** `pnpm --filter studio marketing:stills --base http://127.0.0.1:5199`, against `pnpm --filter studio studio`, regenerates every piece, the lesson tools and the cast with no model call, and `marketing:site-stills --site <brands|schools|teams>` those sites' pictures and share cards; `--piece` and `--locale` narrow it. Set `ZOONK_STILLS_ROOT` to an empty external directory to compare a fresh capture with the checked-in set. `--piece drawings` takes the lessons' drawings without their words, one picture for every language. A new picture is an entry in `pieces.ts` and a run.

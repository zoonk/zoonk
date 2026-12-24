# Paper scan

Reads two kinds of paper with a phone's camera: cards students hold up to answer, and answer sheets they mark. It's plain functions over pixels, with no dependencies and no DOM, so the native apps can port them line by line and no picture has to leave the phone.

**A doubt is fine and a wrong answer is not.** Every step that isn't sure returns nothing or asks. Keep it that way: a change that reads more cards and gets one wrong is worse.

## Use it

```ts
import { toGray } from "@zoonk/paper-scan/gray-image";
import { readCards } from "@zoonk/paper-scan/read-cards";
import { trackCards } from "@zoonk/paper-scan/track-cards";

const cards = readCards(toGray(context.getImageData(0, 0, width, height)));
const tracked = trackCards({ at: performance.now(), cards, tracked: before });
```

- **Cards:** `drawCard` draws one, `readCards` reads every card in a frame, and `trackCards` keeps an answer once three frames agree. Start each question with an empty `tracked`. Leave out numbers that aren't in the class, and students marked absent: a poster drawn like a card can read as one.
- **Sheets:** `layoutSheet` places questions on A4 or Letter, `drawSheet` draws a page, `findSheet` says whose sheet is in the picture and `readSheet` reads its bubbles and cuts out its written boxes. Whoever prints and whoever reads lay out the same questions, so store them with the test. `hasInk` says whether anyone wrote in a cut-out box, and says no only to a clean one. While a sheet has a doubt, look again up to three times and keep the picture with the fewest, then ask.
- Run the reading in a worker, so the camera's picture stays smooth.
- A sheet's code holds numbers only. Never print a name into it.

## Change it

Android's reader (`apps/android/schools/paper`) is this one line by line and is tested on `test/pictures`, so a change here goes there too. `printed-*.png` are for it: sheets this package drew, blank, with a few marks and with an answer to each question.

`pnpm --filter @zoonk/paper-scan bench` renders classrooms and filled sheets with Blender, adds a phone camera's faults and counts what was read, missed and wrong. Tune on some seeds and report on others. `test/pictures` holds the photos that once read wrong, or would show a break first: when a real photo reads wrong, crop it there with no face in it, and fix the reader against it.

Cards are numbered by their place in `CARD_PATTERNS`, and schools keep printed cards for years, so that list and the sheet's layout never change once printed.

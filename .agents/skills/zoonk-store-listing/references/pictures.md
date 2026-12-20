# Screenshots and the Play feature graphic

Someone who sees only the first three pictures should understand the whole offer. Show a local goal beside the plan it produced, a short lesson with an answer and feedback, then the tutor explaining that same problem. This shows why the plan is more than a calendar and what the tutor actually does. Follow with speaking practice, a mistake returning for review, a timed mock exam, a mind map and learning from notes.

Most leading apps sampled skipped preview video. Start with stills. A clip is worth testing when sound or motion adds something, such as a spoken exchange.

## Make the pictures

[Frame order](../../../../apps/main/src/lib/public/store-frames.ts) pairs each frame with its product screen. Main's [store page](../../../../apps/main/src/app/[lang]/demo/store/page.tsx) and [styles](../../../../apps/main/src/app/[lang]/demo/store/store.css) compose the pictures. Captions live in Main's marketing messages in [the catalog](../../../../apps/main/messages/) and follow the [translation guide](../../../guides/translations.md).

- Use the real localized `/demo/[screen]` with sample data and no OS chrome. A frame selling a Plus feature says “Requires Zoonk Plus” in the picture's language, including on tablets.
- Write each caption in sentence case. Aim for one benefit in two short lines, about 3–6 English words. End with one unbroken accent phrase in `<em>…</em>`, including any final punctuation. It forms the second line except on the plan, where the first sentence ends in `.` or `。` and the second ends with the accent. Shorten a long translation before shrinking the type.
- On Play phones keep the tagline within 20% of the image. Omit marketing captions on both Play tablets so the UI fills the space. The Play feature graphic has the mark and one short line ending in the accent phrase. Keep both central so a crop preserves them.

Start Main with `ZOONK_NO_AI_SPEND=1 pnpm start main`. In another terminal use the Main URL it prints and an absolute output folder outside the repository.

```sh
pnpm --filter main store:screenshots --base <Main URL> --out <folder>
```

The [capture script](../../../../scripts/marketing/capture-store-screenshots.mts) writes opaque PNGs for every size to `<folder>/<apple|play>/<lang>/<device>/`. Narrow a retake with `--locale ja --device tablet-10` or `--frame exams`. The locale is the app language, so both `pt-BR` and `pt-PT` use `pt`.

## Check every size

These are the slots Zoonk's consoles require and the sizes we export. [Apple](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) and [Play](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) accept other screenshot sizes too.

| Store slot                         | Device                | Export in pixels | Slot limits                    |
| ---------------------------------- | --------------------- | ---------------- | ------------------------------ |
| iPhone with Dynamic Island, medium | `iphone`              | 1206 × 2622      | 1–10, also accepts 1179 × 2556 |
| iPad 13-inch                       | `ipad`                | 2064 × 2752      | 1–10, also accepts 2048 × 2732 |
| Play phone                         | `phone`               | 1440 × 2560      | 2–8, up to 8 MB each           |
| Play 7-inch tablet                 | `tablet-7`            | 1440 × 2560      | Up to 8, 8 MB each             |
| Play 10-inch tablet                | `tablet-10`           | 2560 × 1440      | Up to 8, 8 MB each             |
| Play feature graphic               | `feature`             | 1024 × 500       | One, up to 15 MB               |
| Play app icon                      | Separate from capture | 512 × 512        | One, up to 1 MB                |

Read the first three at store thumbnail size. Then open every export at full size. Check that the screen, goal, answers, caption and Plus label all match the listing language. Look for a clipped word, row or answer, a blank band, or soft text. Fix the source or crop and capture again. A contact sheet can hide these faults.

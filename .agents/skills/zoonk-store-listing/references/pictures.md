# Store pictures and video

Before making pictures, open every device tab and asset section in both consoles. List the maximum count and accepted sizes for every slot a learner can see. Fill each set to its maximum with distinct examples, including optional placements such as app previews and the Play video. Record why any slot stays empty.

## Show the product in action

The first three screenshots should tell the story on their own. Show a local goal becoming a plan, a short lesson in progress and the tutor helping with that problem. A newcomer can see what they'll actually do next. Show different interactive lesson templates and tools mid-use, with the learner's action and the app's response visible together. A gallery of summary cards hides how studying works.

Most leading apps sampled skipped preview video. Use each clip to show something a still can't, such as an answer changing the explanation. Capture the app itself for [Apple previews](https://developer.apple.com/app-store/app-previews/). Choose a readable poster frame and make the action clear with sound off.

## Make the screenshots and feature graphic

Extend the [frame list](../../../../apps/main/src/lib/public/store-frames.ts) and capture script to cover any missing screenshots. Select the frames for each store separately so Play's limit never cuts Apple's set short. Main's [store page](../../../../apps/main/src/app/[lang]/demo/store/page.tsx) and [styles](../../../../apps/main/src/app/[lang]/demo/store/store.css) compose the pictures. Captions live in Main's marketing messages in [the catalog](../../../../apps/main/messages/) and follow the [translation guide](../../../guides/translations.md).

- Use the real localized `/demo/[screen]` with sample data and no OS chrome. A frame selling a Plus feature says “Requires Zoonk Plus” in the picture's language, including on tablets.
- Write each caption in sentence case. Aim for one benefit in two short lines, about 3–6 English words. End with one unbroken accent phrase in `<em>…</em>`, including any final punctuation. It forms the second line except on the plan, where the first sentence ends in `.` or `。` and the second ends with the accent. Shorten a long translation before shrinking the type.
- On Play phones keep the tagline within 20% of the image. Omit marketing captions on both Play tablets so the UI fills the space. The Play feature graphic has the mark and one short line ending in the accent phrase. Keep both central so a crop preserves them.

Start Main with `ZOONK_NO_AI_SPEND=1 pnpm start main`. In another terminal use the Main URL it prints and an absolute output folder outside the repository.

```sh
pnpm --filter main store:screenshots --base <Main URL> --out <folder>
```

The [capture script](../../../../scripts/marketing/capture-store-screenshots.mts) writes opaque PNGs for its supported sizes to `<folder>/<apple|play>/<lang>/<device>/`. Narrow a retake with `--locale ja --device tablet-10` or `--frame <id>`. The locale is the app language, so both `pt-BR` and `pt-PT` use `pt`.

## Sizes and counts

Check [Apple screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), [app previews](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications/), [creative assets](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/) and [Play assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) against the consoles. The table gives the maximum to deliver per localization for each device and placement. For Apple screenshots and app previews, reverse the dimensions for landscape.

| Slot                                          | Pixels                                                    | Delivery target                                                       |
| --------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------- |
| iPhone with Dynamic Island, medium (`iphone`) | 1206 × 2622 or 1179 × 2556                                | 10 screenshots                                                        |
| iPhone Duo                                    | 2007 × 2853 or 1398 × 2034                                | 10 screenshots                                                        |
| iPad 13-inch (`ipad`)                         | 2064 × 2752 or 2048 × 2732                                | 10 screenshots                                                        |
| App previews                                  | iPhone including Duo 886 × 1920, iPad 13-inch 1200 × 1600 | 3 per device size, 15–30 seconds each                                 |
| Apple product page header                     | 3840 × 1646 (21:9)                                        | One, safe area 1646 × 661 at (1097, 493)                              |
| Apple search results                          | 1920 × 1280 to 3840 × 2560 (3:2)                          | One, safe area 2168 × 1030 at (836, 765) on the largest canvas        |
| Apple universal artwork                       | 5244 × 2950                                               | One PNG can fill both placements, safe area 1402 × 962 at (1921, 660) |
| Play phone (`phone`)                          | 1440 × 2560                                               | 8 screenshots, up to 8 MB each                                        |
| Play 7-inch tablet (`tablet-7`)               | 1440 × 2560                                               | 8 screenshots, up to 8 MB each                                        |
| Play 10-inch tablet (`tablet-10`)             | 2560 × 1440                                               | 8 screenshots, up to 8 MB each                                        |
| Play feature graphic (`feature`)              | 1024 × 500                                                | One, up to 15 MB                                                      |
| Play video                                    | YouTube URL                                               | One public or unlisted video, embeddable, ads off, no age restriction |
| Play app icon                                 | 512 × 512                                                 | One, up to 1 MB                                                       |

In **Header and Search Results** on iOS and iPadOS 27 and later, the [search artwork](https://developer.apple.com/app-store/asset-best-practices/) replaces screenshots in the search card. It needs to convey what Zoonk does on its own. For stills, use opaque PNGs without an alpha channel. Safe area coordinates are (x, y) from the top left. Preview both crops on each device.

## Read the set before upload

Read the first three at store thumbnail size. Then open every export at full size. Check that the screen, goal, answers, caption and Plus label all match the listing language. Look for a clipped word, row or answer, a blank band, or soft text. Fix the source or crop and capture again. A contact sheet can hide these faults.

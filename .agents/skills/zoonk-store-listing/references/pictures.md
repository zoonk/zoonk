# Store pictures and video

Before making pictures, open every device tab and asset section in both consoles. List the maximum count and accepted sizes for every slot a learner can see. Fill each set to its maximum with distinct examples, including optional placements such as app previews and the Play video. Record why any slot stays empty.

## Show the product in action

Make the first three pictures one story across different subjects. A goal becomes a plan, the learner tries a lesson, and the tutor helps when they get stuck. A first swipe through algebra, a chord and a chemistry question shows the range. In pictures 4–6 name real problems people in that market search for. Show a local exam, a second need such as concursos in Brazil or SQL for work in the US, then a speaking task. Show preparation without promising a pass. Custom pages start with the matching task.

Let the tool fill the frame. Catch a real action and response together, such as a pressed piano key and the changed chord. Use a bold brand background, Zu reacting beside the work, and a short two-line sentence-case caption with its second line in the accent color. In the translated message mark that line with `<em>…</em>` and keep punctuation inside. Shorten the translation before shrinking the type. Avoid a row of summary cards on pale backgrounds.

- Use sample data and the shipping controls without OS chrome. Check each pictured interaction in both release builds. A Plus feature carries the localized “Requires Zoonk Plus” even where other captions are omitted.
- Keep the Play phone caption within the top fifth. On Play tablets and Chromebook omit promotional text. On wide screens pair two related moments large enough to read, such as a query and its result. Keep one caption scale per foldable aspect.
- Compose the Apple header from real tools around Zu, without a headline. Keep the subject clear of Apple's controls and icon. The search crop needs a short promise, the typed goal and the actual interactive step. Keep the Play feature graphic’s center clear for its play button.
- Use video for changes a still cannot show. Capture the app itself for [Apple previews](https://developer.apple.com/app-store/app-previews/). Pick a readable poster frame and make the action clear with sound off.

## Make the screenshots and artwork

Choose the story and order in [frames.mts](../../../../scripts/marketing/store/frames.mts) and the supported markets and screens in [store-frames.ts](../../../../apps/main/src/lib/public/store-frames.ts). The [store page](../../../../apps/main/src/app/[lang]/demo/store/page.tsx) renders the player, calls, tutor and onboarding with [translated examples](../../../../apps/main/src/lib/public/examples/store/) and [market fixtures](../../../../apps/main/src/lib/public/store-markets.ts). Use the [Main catalogs](../../../../apps/main/messages/) for shared captions and the [translation guide](../../../guides/translations.md) for new copy.

The [capture script](../../../../scripts/marketing/capture-store-screenshots.mts) uses [the store modules](../../../../scripts/marketing/store/) to operate those scenes and existing `/demo/[screen]` views, compose the crops with [store.css](../../../../apps/main/src/app/[lang]/demo/store/store.css) and write opaque PNGs. Change the piece in `composition.mts`, the device layout in `portrait.mts` or `landscape.mts`, and the dimensions and placements in `galleries.mts`. Update `alternatives.mts` with each Play action in 140 characters or fewer.

Start Main with `ZOONK_NO_AI_SPEND=1 pnpm start main`. In another terminal use its URL and an absolute folder outside the repository.

```sh
pnpm --filter main store:screenshots --base <Main URL> --out <folder>
```

Find pictures in `<folder>/<apple|play>/<store locale>/<listing>/<device>/`. Narrow a retake with `--store play --locale fr-CA --listing default --device tablet-10 --frame lesson`. A language such as `pt` selects all matching markets. Render the complete listing to refresh its Play alt text. A full run also writes the shared Apple subscription images.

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
| Play Foldable (`foldable`)                    | 1440 × 2304 folded, 1920 × 1920 and 2048 × 1536 unfolded  | 8 total covering all three shapes, up to 8 MB each                    |
| Play Desktop (`desktop`)                      | 2560 × 1440                                               | 8 screenshots, up to 8 MB each                                        |
| Play phone immersive header                   | Check the available slot in Play Console                  | Five square working drafts, confirm eligibility and size before use   |
| Apple subscription promotion                  | 1024 × 1024                                               | One original image per promoted product                               |
| Play feature graphic (`feature`)              | 1024 × 500                                                | One, up to 15 MB                                                      |
| Play video                                    | YouTube URL                                               | One public or unlisted video, embeddable, ads off, no age restriction |
| Play app icon                                 | 512 × 512                                                 | One, up to 1 MB                                                       |

In **Header and Search Results** on iOS and iPadOS 27 and later, the [search artwork](https://developer.apple.com/app-store/asset-best-practices/) replaces screenshots in the search card. It needs to convey what Zoonk does on its own. For stills, use opaque PNGs without an alpha channel. Safe area coordinates are (x, y) from the top left. Preview both crops on each device.

## Read the set before upload

Read the first three at store thumbnail size. Then open every export at full size. Check that the screen, goal, answers, caption and Plus label all match the listing language. Look for a clipped word, row or answer, a blank band, or soft text. Fix the source or crop and capture again. A contact sheet can hide these faults.

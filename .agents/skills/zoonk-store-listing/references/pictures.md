# Store pictures

Check all device tabs and assets in both consoles. Record sizes and counts. Fill slots with distinct examples and explain gaps.

## Show the product in action

Neither listing has a video: leave App Store previews and Google Play’s Video field empty.

Tell one story across subjects. Start with an algebra goal becoming a plan, a chord to play and a finished stage with how much of the goal it makes. Then show the tutor helping with chemistry, a local exam, another local need (concursos in Brazil, SQL for work in the US) and a speaking task. Never promise a pass. Custom pages lead with the matching task.

Fill the frame with an action and response, such as a pressed key and the changed chord. Use bold brand backgrounds and Zu reacting. Write two short sentence-case lines. Put the second line and its punctuation in `<em>…</em>` for the accent color. It comes last in every language, or the picture shows it twice. Shorten translations before shrinking type.

- Use sample data and the shipping controls without OS chrome. Check each pictured interaction in both release builds. A Plus feature carries the localized “Requires Zoonk Plus” even where other captions are omitted.
- Inspect each device first. Capture its own layout. Keep the full iPad working width and the 7-inch tablet’s wider column. Show Duo’s stacked cover and open task split across the hinge in one set. Show the 10-inch tablet and Chromebook in landscape and all three foldable shapes. Never enlarge a phone capture.
- Keep the Play phone caption within the top fifth. On Play tablets and Chromebook omit promotional text. On wide screens pair two related moments large enough to read, such as a query and its result. Keep one caption scale per foldable aspect.
- Compose the Apple header from real tools around Zu, without a headline. Keep the subject clear of Apple's controls and icon. The search crop needs a short promise, the typed goal and the actual interactive step.

## Make the screenshots and artwork

[Frames](../../../../scripts/marketing/store/frames.mts) set the order. The [studio](../../../../scripts/marketing/studio/src/app/[lang]/demo/store/) renders real controls with [market examples](../../../../scripts/marketing/studio/src/store/). [Translate](../../../guides/translations.md) captions in the [studio catalogs](../../../../scripts/marketing/studio/messages/).

The [capture script](../../../../scripts/marketing/capture-store-screenshots.mts) writes opaque PNGs. [Store](../../../../scripts/marketing/store/) owns framing and sizes.

Capture open questions [natively](../../../../scripts/marketing/store/native.mts) with the [sample data](#run-the-apps-on-sample-data) and studio running. Use Duo landscape or Pixel Fold portrait, flat. Save full screens in `<native>/<language>/` as `{duo,foldable}.{lesson,earth,mock,duel}.png` (`balance` gives `lesson`) and `{duo,foldable}.{exam,retry,work}.<market>.png`. Capture `chart` before and after checking the first wrong answer for exam and retry. Match all three on `earth` first: a half-done board reads as a wrong answer. Relaunch Android first, or a leak notice can cover a capture. Trim Duo's 2853 × 2007 to 2852 × 2006. Hold missing slots.

Use web controls for phones, covers (including calls), portrait tablets, plans, tutor, results and artwork. Chromebook shows the Android app in the same touch landscape layout as the 10-inch tablet. Use the same web captures for both and check against Android. Never inject layout CSS.

Run `pnpm --filter studio studio` locally. In another terminal, write outside the repo.

```sh
pnpm --filter studio store:screenshots --base http://127.0.0.1:5199 --out <folder> --native <native>
```

Find pictures in `<folder>/<apple|play>/<store locale>/<listing>/<device>/`. Narrow a retake with `--store play --locale fr-CA --listing default --device tablet-10 --frame lesson`. A language such as `pt` selects all matching markets. A full run also writes the shared Apple subscription images.

## Run the apps on sample data

Run `pnpm --filter studio store:fixtures en-US` for the market, and match the app language. Point debug builds at `http://localhost:47638` (Apple `ZOONK_API_BASE_URL`, Android `apiBaseUrl` in `local-development.properties` with port 47638 reversed). Sign in with `alex@zoonk.test` and `123456`. Open the printed paths via `-ZOONK_DEBUG_LINK` or Android links on www.zoonk.com. The [server](../../../../scripts/marketing/store/fixtures/server.mts) grades locally. Restore settings and stop the server afterward.

## Sizes and counts

Check [Apple screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), [creative assets](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/) and [Play assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) against the consoles. The table gives the maximum to deliver per localization for each device and placement. For Apple screenshots, reverse the dimensions for landscape.

| Slot                                          | Pixels                                                   | Delivery target                                                       |
| --------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------- |
| iPhone with Dynamic Island, medium (`iphone`) | 1206 × 2622 or 1179 × 2556                               | 10 screenshots                                                        |
| iPhone Duo                                    | 2007 × 2853 or 1398 × 2034                               | 10 screenshots                                                        |
| iPad 13-inch (`ipad`)                         | 2064 × 2752 or 2048 × 2732                               | 10 screenshots                                                        |
| Apple product page header                     | 3840 × 1646 (21:9)                                       | One, safe area 1646 × 661 at (1097, 493)                              |
| Apple search results                          | 1920 × 1280 to 3840 × 2560 (3:2)                         | One, safe area 2168 × 1030 at (836, 765) on the largest canvas        |
| Apple universal artwork                       | 5244 × 2950                                              | One PNG can fill both placements, safe area 1402 × 962 at (1921, 660) |
| Play phone (`phone`)                          | 1440 × 2560                                              | 8 screenshots, up to 8 MB each                                        |
| Play 7-inch tablet (`tablet-7`)               | 1440 × 2560                                              | 8 screenshots, up to 8 MB each                                        |
| Play 10-inch tablet (`tablet-10`)             | 2560 × 1440                                              | 8 screenshots, up to 8 MB each                                        |
| Play Foldable (`foldable`)                    | 1440 × 2304 folded, 1920 × 1920 and 2048 × 1536 unfolded | 8 total covering all three shapes, up to 8 MB each                    |
| Play Desktop (`desktop`)                      | 2560 × 1440                                              | 8 screenshots, up to 8 MB each                                        |
| Apple subscription promotion                  | 1024 × 1024                                              | One original image per promoted product                               |
| Play feature graphic (`feature`)              | 1024 × 500                                               | One, up to 15 MB                                                      |
| Play app icon                                 | 512 × 512                                                | One, up to 1 MB                                                       |

Play Console offers neither a phone immersive header nor an alt text field on Zoonk’s default listing.

In **Header and Search Results** on iOS and iPadOS 27 and later, the [search artwork](https://developer.apple.com/app-store/asset-best-practices/) replaces screenshots in the search card. It needs to convey what Zoonk does on its own. For stills, use opaque PNGs without an alpha channel. Safe area coordinates are (x, y) from the top left. Preview both crops on each device.

## Read the set before upload

Read the first three at store thumbnail size. Then open every export at full size. Check that the screen, goal, answers, caption and Plus label all match the listing language. Look for a clipped word, row or answer, a blank band, or soft text. Fix the source or crop and capture again. A contact sheet can hide these faults.

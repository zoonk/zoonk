# Android screens without an emulator

How to look at the Android app's screens and measure their layout on the JVM, with no emulator. What only a running app shows (system bars, timing, TalkBack, requests, memory) is in [measuring the Android app](android.md).

## Picture a screen

`pnpm android:capture` opens pages of the real app on the JVM, signed in as a seeded learner, against this checkout's running API, as `pnpm pr:capture` does on the web. A screen needs no code: name main's path and what to tap. The path is one the app links to, and a tab without one, such as Search, is a tap from Today.

```sh
ZOONK_NO_AI_SPEND=1 pnpm start main api     # once, in another terminal
pnpm dev:persona ana                        # prints the learner's email
pnpm android:capture /today "/plan > Adjust plan" --email <learner>@zoonk.test --out <folder>
```

- **Sizes:** `--looks phone,tablet` by default; also `book` (an open foldable, its fold published), `phone-sideways`, `tablet-portrait`, `large-text` (200%), `dark-phone` and `dark-tablet`. Check every window size, dark and large text before opening an emulator.
- **Taps:** each text after `>` is tapped, scrolled to first, and drawn once the screen holds still. `Your answer=a cloud` types into the field that says "Your answer". A path the app doesn't open fails, and so does a text nothing says, with what the screen does say.
- **A state no learner has** (a failure, a limit, an empty list): `--answers <file>`, whose default export answers the requests it names and leaves the rest to the API.
- **A translated screen:** `--locale de` or `pt-rBR`.
- **A shared piece or an activity's board:** the gallery and `ActivityScreenshots`, which draw every one from fixtures: `./gradlew :app:testDebugUnitTest --tests '*GalleryScreenshots*' --rerun -Pzoonk.shots=<folder>`, `:feature:player:testDebugUnitTest --tests '*ActivityScreenshots*'` for the boards.
- **A state only code can hold,** such as a recording or a call in progress: draw it from a class like `GalleryScreenshots`, named `*Screenshots`, and leave it out of the commit. Use `captureRender()` on one selected Compose root, tagged node or dialog, and `tapForRender()` to open something, which leaves no ripple in the picture. `captureToImage()` alone can copy an empty first frame on SDK 37 even after `waitForIdle()`.

A render that throws fails, and so does one of `captureRender()` that draws a load failure, unless it passes `showsFailure = true`. When one test goes five minutes without a new picture, the run ends with that test's name and every thread's stack. CI runs none of these: the build skips `*Screenshots` classes unless `-Pzoonk.shots` is set.

Tests find the app's text with `appString(R.string.…)`, `appPlural(R.plurals.…)` and the screen's own formatters with `appLocale()`, never its English, so the whole suite passes in any shipped language (`-Pzoonk.locale=<code>` runs it in one); `apps/android/scripts/english-lookups.test.mts` fails on an English lookup. Text a fixture or the test itself hands the screen stays a literal.

Read the PNGs. Images aren't committed. A render shows layout, color and type; it doesn't show system bars, timing or TalkBack, so the emulator check still follows for runtime behavior.

## Layout capture

Each picture `pnpm android:capture` saves, like any render taken with `captureRender()` and saved with `writeRender()`, comes with its layout beside it as `<name>.json`, so the [alignment check](alignment.md) judges Android's screens by the web's rules: run `pnpm verify:alignment <folder>`. With the web's capture of the screen's page beside a render (`pnpm pr:capture`, in English), it also measures the render's spacing against main's (`web-gaps`).

The capture reads the unmerged semantics tree of the frame `captureRender()` copied, in dp from the picture's top start: each part's bounds; a text's first baseline, its capitals from the font file's own cap height, its line bounds, line count and type (`Geist 14 500 20`); ink from the picture's pixels; how many descriptions a row drew; each filled action and its surface (a dialog's window is its own); and the size, locale, font scale and night mode. It also records each text's lines and role, each control's frame, and text that overflows or scrolls sideways without `fadingHorizontalScroll`'s Debug marker, leaving out text a scroller, `maxLines` or an ellipsis cuts on purpose. It declares every [page rule](alignment.md#page-rules) measured, so an old capture fails. What the tree or the picture can't give is written "not measured", never estimated, and fails the check. Pass `captureRender(scenario = "<id>")` to name the state.

A page's text is judged against the column of the nearest container that declares its margin with `Modifier.layoutPageMargin` (`PageScaffold`, `TabRootScaffold`, `taskColumn()`, `Stage`, a supporting pane): a container that lays out a margin of its own declares it there, or its text isn't judged.

A shared piece names its parts with `Modifier.layoutPart(piece, part)` (`LayoutParts.kt`, debug builds only), with the piece's name from the table (`LayoutPart.LIST`, `CHOICES`, `NAVIGATION`, `WAIT`, `GENERATION_WAIT`), and gives the group's `gap` and a row's `endInset` where its layout has them. `ListRow` records a text lead as `lead` and an icon as `mark`. A new piece is declared in `alignment-table.mts` first (a piece with no `web` when the web has no twin). Rows no piece frames are grouped by the stack that holds them, and their findings are discovery leads, never failures: frame them with the list piece to make them count.

A dialog or a sheet is a window of its own: with one open, `onRoot()` fails on two roots, so capture `onNode(isDialog())` or the last root (`onAllNodes(isRoot()).onLast()`). The picture is that window alone, without the page and the dim behind it, and its capture counts filled actions on its own surface. Robolectric's PixelCopy of a dialog's window returns the page behind it, cut to the dialog's bounds, so `captureRender()` draws a dialog's window root itself: the picture is the dialog's surface on a transparent corner. A picture that must show the sheet over its page comes from an emulator running this checkout's Debug build: `agent-device screenshot <file>`.

The pictures go in a PR like the web's: they hold the whole app, so the capture's `frame` is `app`, and `pnpm pr:compare` refuses a `content` render, a piece drawn without it. Capture each side into its own `before` and `after` folder, the base from its own checkout, and `pnpm pr:read-sheet <after folder>` lays them out for the [read](../../zoonk-commit/references/picture-read.md) with their numbers and their befores.

What it can't measure, as the capture states:

- A text whose own semantics were cleared (`clearAndSetSemantics`, so TalkBack does not repeat the chart summary): its layout action is unavailable and is recorded as an `unmeasured` area with a reason. Unmerged descendants below a cleared container are still read; this recovers chart legends and list-row parts. Missing metrics inside a declared alignment group still fail that group.
- The middle of text a fallback font drew with no capitals and no ideographic face (Arabic in a Geist style, or a span in another family), so that row's line isn't measured. Japanese and Korean are measured by their ideographic face.
- Ink of text that is clipped, covered (wholly, partly or by a gradient), drawn with a brush, or dimmed by its parent so no pixel is its own color; and of a dimmed part whose faint edge doesn't reach its box, such as a disabled outline button.
- Lazy rows that weren't composed.
- A picture that isn't the one frame `captureRender()` copied (a copy, several windows drawn together): its file says so and holds no parts.
- A scheme a test passes its theme itself: only the configuration's night mode is recorded. The pointer is always touch.

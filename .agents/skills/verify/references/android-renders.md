# Android screens without an emulator

How to look at the Android app's screens and measure their layout on the JVM, with no emulator. What only a running app shows (system bars, timing, TalkBack, requests, memory) is in [measuring the Android app](android.md).

## Render a screen

Robolectric renders real screens on the JVM in seconds. Use it to check every window size, dark theme, more contrast and large text before opening an emulator. `app/src/testDebug/kotlin/com/zoonk/android/gallery/GalleryScreenshots.kt` is the pattern: `@GraphicsMode(NATIVE)`, Compose UI test v2's `createAndroidComposeRule`, one test per `@Config(qualifiers = "w411dp-h891dp-xxhdpi")` size (`-night` for dark, `RuntimeEnvironment.setFontScale(2f)` for 200%), and the shared `com.zoonk.android.ui.testing.captureRender` from `:core:designsystem` test fixtures, written to a folder only when one is passed:

```sh
./gradlew :feature:today:testDebugUnitTest --tests '*Screenshots*' --rerun -Pzoonk.shots=/path/to/folder
```

Each module writes to its own folder inside that one, so this run's pictures are in `/path/to/folder/feature/today`.

To render the whole app, run `./gradlew --continue testDebugUnitTest --tests '*Screenshots*' --tests '*Shots*' -Pzoonk.shots=/path/to/folder` (about nine minutes). It ends with "No tests found for given includes" for each module without renders, such as `:core:data`; any other failure is a broken render.

Use `captureRender()` on one selected Compose root, tagged node, or dialog for JVM captures. When several roots are open, select the intended root explicitly. It settles composition and layout, invalidates the selected Compose view, then lets Compose’s capture idle pass draw before PixelCopy reads the window surface. `captureToImage()` alone can copy an empty first frame on SDK 37 even after `waitForIdle()`; extra waits and repeated captures do not establish that a new frame was drawn.

Use `tapForRender()` from `com.zoonk.android.ui.testing` to open or select something in a `*Screenshots*.kt` file. It invokes the click semantics and avoids capturing a ripple that changes between runs. Keep pointer clicks and touch gestures in behavior tests.

An unchanged screen draws the same picture on every run, so a review carries over. A fixture that shows a time takes it from the `LocalClock` its render provides, never the machine's clock, and a render waits for work off the main thread, such as a clip that loads, to end. When one test goes five minutes without a new picture, the run ends with that test's name and every thread's stack.

Run the test task of the module that owns the screen (`:app` for the gallery and the shell); each module writes its reports under its own `build/`.

To check a translated screen, add `-Pzoonk.locale=<code>` (`de`, `pt-rBR`): every Robolectric test then runs in that language, except one whose qualifiers name their own locale. Tests find the app's text with `appString(R.string.…)`, `appPlural(R.plurals.…)` and the screen's own formatters with `appLocale()`, never its English, so the whole suite passes in any shipped language; `apps/android/scripts/english-lookups.test.mts` fails on an English lookup. Text a fixture or the test itself hands the screen stays a literal.

Renders draw API fixtures from `:core:data` test fixtures (`fixture("<name>")`). To review a screen with a real response instead, a render may read one saved in its module's shots folder: the Logbook renders use `feature/today/recap.json` (`GET /v1/me/weekly-recap`) there in place of the `weekly-recap` fixture.

CI doesn't run the renders: the build skips `*Screenshots` and `*Shots` classes unless `-Pzoonk.shots` is set. A render that throws fails when you run it, and so does one that draws a load failure (the shared pieces mark it with `LoadFailed`), which a fake answer that no longer decodes draws in place of the screen; a render of a failure on purpose passes `captureRender(showsFailure = true)`.

Read the PNGs. Images aren't committed. A render shows layout, color and type; it doesn't show system bars, timing or TalkBack, so the emulator check still follows for runtime behavior.

## Layout capture

With `-Pzoonk.shots=<folder>`, each render taken with `captureRender()` and saved with `writeRender()` also writes its layout beside the picture as `<name>.json`, so the [alignment check](alignment.md) judges Android's screens by the web's rules: run `pnpm verify:alignment <folder>`. With the web's capture of the screen's page beside a render (`pnpm pr:capture`, in English), it also measures the render's spacing against main's (`web-gaps`). Without the flag, nothing is measured or written.

The capture reads the unmerged semantics tree of the frame `captureRender()` copied, in dp from the picture's top start: each part's bounds; a text's first baseline, its capitals from the font file's own cap height, its line bounds, line count and type (`Geist 14 500 20`); ink from the picture's pixels; how many descriptions a row drew; each filled action and its surface (a dialog's window is its own); and the size, locale, font scale and night mode. It also records each text's lines and role, each control's frame, and text that overflows or scrolls sideways without `fadingHorizontalScroll`'s Debug marker, leaving out text a scroller, `maxLines` or an ellipsis cuts on purpose. It declares every [page rule](alignment.md#page-rules) measured, so an old capture fails. What the tree or the picture can't give is written "not measured", never estimated, and fails the check. Pass `captureRender(scenario = "<id>")` to name the state.

A page's text is judged against the column of the nearest container that declares its margin with `Modifier.layoutPageMargin` (`PageScaffold`, `TabRootScaffold`, `taskColumn()`, `Stage`, a supporting pane): a container that lays out a margin of its own declares it there, or its text isn't judged.

A shared piece names its parts with `Modifier.layoutPart(piece, part)` (`LayoutParts.kt`, debug builds only), with the piece's name from the table (`LayoutPart.LIST`, `CHOICES`, `NAVIGATION`, `WAIT`, `GENERATION_WAIT`), and gives the group's `gap` and a row's `endInset` where its layout has them. `ListRow` records a text lead as `lead` and an icon as `mark`. A new piece is declared in `alignment-table.mts` first (a piece with no `web` when the web has no twin). Rows no piece frames are grouped by the stack that holds them, and their findings are discovery leads, never failures: frame them with the list piece to make them count.

A dialog or a sheet is a window of its own: with one open, `onRoot()` fails on two roots, so capture `onNode(isDialog())` or the last root (`onAllNodes(isRoot()).onLast()`). The picture is that window alone, without the page and the dim behind it, and its capture counts filled actions on its own surface. Robolectric's PixelCopy of a dialog's window returns the page behind it, cut to the dialog's bounds, so `captureRender()` draws a dialog's window root itself: the picture is the dialog's surface on a transparent corner. A picture that must show the sheet over its page comes from an emulator running this checkout's Debug build: `agent-device screenshot <file>`.

Renders go in a PR like the web's pictures, drawn inside `AppShell` on their route: the capture's `frame` is `app` only then, and `pnpm pr:compare` refuses a `content` render. Render each side into its own `before` and `after` folder, and `pnpm pr:read-sheet <after folder>` lays them out for the [read](../../zoonk-commit/references/picture-read.md) with their numbers and their befores.

What it can't measure, as the capture states:

- A text whose own semantics were cleared (`clearAndSetSemantics`, so TalkBack does not repeat the chart summary): its layout action is unavailable and is recorded as an `unmeasured` area with a reason. Unmerged descendants below a cleared container are still read; this recovers chart legends and list-row parts. Missing metrics inside a declared alignment group still fail that group.
- The middle of text a fallback font drew with no capitals and no ideographic face (Arabic in a Geist style, or a span in another family), so that row's line isn't measured. Japanese and Korean are measured by their ideographic face.
- Ink of text that is clipped, covered (wholly, partly or by a gradient), drawn with a brush, or dimmed by its parent so no pixel is its own color; and of a dimmed part whose faint edge doesn't reach its box, such as a disabled outline button.
- Lazy rows that weren't composed.
- A picture that isn't the one frame `captureRender()` copied (a copy, several windows drawn together): its file says so and holds no parts.
- A scheme a test passes its theme itself: only the configuration's night mode is recorded. The pointer is always touch.

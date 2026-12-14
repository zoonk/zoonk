# Capturing screens and videos

How to take the proof a PR shows ([show the change](show-the-change.md)): both sides, run the same way by one command.

## Both sides from one command

`pnpm pr:prove` runs the same test, capture or measurement on the base (the merge base with `origin/main`) and on this branch's commit, then writes `tmp/pr-media/media.md`, ready to paste under **Proof**. Nothing is taken by hand, so it works before or after you edit. Commit the change first, since the proof names the commit each side ran. The base runs in a checkout the command keeps warm for its next run; the first run sets it up, which takes a few minutes.

```sh
pnpm pr:prove --test apps/main/e2e/answers.test.ts -t "keeps the fourth answer" --assert-line 42   # a bug fix
pnpm pr:prove /today /plan --email <learner>@zoonk.test                                            # a screen
pnpm pr:prove --test <file> --steps tmp/pr-media/steps.mts --video --viewports phone               # both
pnpm pr:prove --measure /today --email <learner>@zoonk.test                                        # page numbers
```

- **A bug fix:** name the test that shows the bug: an E2E test, a player browser test, or a database or unit test. It's proof when the line that checks the bug fails on the base and the whole test passes on this branch, and the section opens with that line and what its matcher saw there. The test and the test helpers the branch changed are copied onto the base, committed or not, so a one-off test you won't keep ([the keep bar](../../zoonk-testing/SKILL.md#the-keep-bar)) proves the fix too. Assert the bug in a straight line of the test's body, since a pass must show the line ran, and name that line with `--assert-line` when the test has other expects. When a run isn't proof, its exit code and message say why (`pnpm pr:prove --help`).
- **A screen:** paths or `--steps`, captured by `pr:capture`'s engine from a `pnpm start` build of each side that the command starts with paid AI blocked, and stops after; it refuses while your own stack serves this checkout, so stop that first. Steps that change what the learner has take `--persona "<dev:persona args>"`, which makes the same learner on each side. It exits 1 when no pair differs.
- **Numbers:** `--measure` runs `verify:pages` on each side back to back and puts its comparison of this branch with the base in the section ([measuring pages](../../verify/references/pages.md)).
- **A later commit or merge** keeps the pictures, the test's verdict and the measurement, each naming the commit it ran on. Prove again only when the PR's own later change alters what one shows.
- **Apple and Android:** their pictures come from the layout captures below. `pnpm pr:prove base` sets up the base checkout and prints its path, where the before side builds.

## One side at a time

`pnpm pr:capture` captures Main (`--app api` or `--app admin` another app) the same way on both sides and measures each screen it shoots into the side's `alignment.json`; on the after side it prints what the [alignment check](../../verify/references/pages.md#alignment) fails and exits 1. Run it on `pnpm start` serving this checkout: `pnpm dev` adds its own overlay and loading states learners never see. A page a command writes, such as `eval:comparison page` or `eval:listen`, needs no server: pass its folder as `--url file:///<folder>/` with `--app evals` and capture its `-portable.html` file, since the other file's separate PNG doesn't load over `file://`.

`pr:prove` runs it on both sides; run it yourself to retake one side, such as the after side once a read's finding is fixed. A run replaces the whole side, so a retake passes the same paths or steps and learner as the first run:

```sh
pnpm pr:capture after /today /plan --email <learner>@zoonk.test
```

Each run shoots every path on a phone and a laptop in light mode (`--viewports`; `--schemes light,dark` when colors change), replaces `tmp/pr-media/<side>/` and rewrites `tmp/pr-media/media.md`: a collapsed panel per screen that opens with a sheet of what changed in each pair (made in `tmp/pr-media/changes/`), then the whole screens with those places outlined, then a panel per video. For a screen behind taps, or a video (`--video`), write the steps once and pass them to both runs, such as `pnpm pr:capture after --steps tmp/pr-media/steps.mts --video --viewports phone`:

```ts
// tmp/pr-media/steps.mts
export default async function steps({ page, shot }) {
  await page.goto("/today");
  await shot("today");
  await page.getByRole("button", { name: "Start" }).click();
  await shot("first question");
}
```

- `shot(name, options)` waits until the page stops changing, or shoots at once with `settle: false` (a loading state), and takes Playwright's screenshot options (`fullPage`, `mask`). On a phone, a full-page shot ends touch emulation until the next load, so take it after the taps.
- The steps run on each screen and scheme in turn. When they change what the learner has (an answer, a finished lesson), capture one screen and give each side its own learner (`pnpm dev:persona`).
- Take every capture for one PR in one checkout that stays until the PR is ready, normally the PR owner's: removing a capture lane's worktree loses its `tmp/pr-media`.
- In a steps file, import types with `import type { Page } from "playwright"`: `import { type Page }` stays at runtime and fails to resolve from `tmp/`.
- A wait screen (a plan being built, a lesson being written) needs no model call: seed the goal or lesson with a made-up run id and `page.route` its `/v1/generations/<runId>` and `/events` requests as `apps/main/e2e/generation-run.ts` does. On `pnpm start` the API is another origin, so answer with CORS headers (the request's origin, credentials allowed, `204` to `OPTIONS`) and a `date` header listed in `access-control-expose-headers`.
- Take both sides on one calendar day: day counts and Today's lessons change overnight, so a side taken on another day differs where the change didn't.
- Any `page.route` turns off the context's HTTP cache, so route on both sides or neither. On a loaded machine one video per side misleads: record three per side on a warm server and show the middle one, saying so.
- `--video` saves each recording as an H.264 MP4 when FFmpeg is installed (on macOS, `brew install ffmpeg`), since apps on iPhone and iPad can't play WebM. Without FFmpeg it keeps Playwright's WebM and says so.
- A state no persona reaches, such as a question only a model would write, gets added to the seed or to `pnpm dev:persona --state` and captured from there. Every picture, on the web and in the native apps, is the real app's screen on the route its panel names, with the panes and actions that route shows together; seeded or offline data in it is fine. Never picture a component rendered on its own, which drops the page's frame (the pinned bar, the width, the top), or a layout only a preview or a test harness puts together, such as two screens side by side that never share a window: a reviewer reads the whole frame as what ships, so it misleads even when what it measures is right. Keep such a layout as local evidence and say what it measured in words.
- Look at every shot and video before you attach it: a path that fails stops the run, but a step that lands on the wrong screen still makes a picture of it.
- Attached files are public, like the repository: show seeded and `dev:persona` learners only, never a real learner's data or a secret.
- For the Apple app, take each screenshot with its [layout capture](../../verify/references/apple-layout-capture.md), and for Android from a JVM render with its [layout capture](../../verify/references/android-renders.md#layout-capture); both write the layout beside the picture for `pnpm verify:alignment`. A render for the PR draws the screen inside `AppShell` on its route, as `SettingsScreenshots.kt` does; a render of the screen's content alone leaves out the navigation and the width it takes, so it stays local evidence. A picture only a booted simulator or emulator can show, such as an Android sheet over its page, is `agent-device screenshot <file>` (on a simulator add `--pixel-density` with its scale, 3 on an iPhone, or it saves at 1×); nothing measures its layout, so its panel says so. Record a video with `agent-device record start <file.mp4> --scope device` and `agent-device record stop`, setting a foldable's pose before each. Run each pair through `pnpm pr:compare <before.png> <after.png>`, which writes its sheet of what changed and the outlined shots under `tmp/pr-media/pairs` and prints the panel to paste.

[Uploading them](../../zoonk-pull-request/references/pictures.md) happens when the PR's body goes up.

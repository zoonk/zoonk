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
- **A screen:** paths or `--steps`, captured by `pr:capture`'s engine from a `pnpm start` build of each side that the command starts with paid AI blocked, and stops after; it refuses while your own stack serves this checkout, so stop that first. Steps that change what the learner has take `--persona "<dev:persona args>"`, which makes the same learner on each side. It exits 4 until the after pictures are read ([the picture gate](picture-gate.md)), then `pnpm pr:media read` writes `media.md`; it exits 1 when no pair differs.
- **Numbers:** `--measure` runs `verify:pages` on each side back to back and puts its comparison of this branch with the base in the section ([measuring pages](../../verify/references/pages.md)).
- **A later commit or merge** keeps the pictures, the test's verdict and the measurement, each naming the commit it ran on. Prove again only when the PR's own later change alters what one shows; a verdict or measurement from a commit the branch no longer holds is dropped.
- **Apple and Android:** their pictures come from the layout captures below. `pnpm pr:prove base` sets up the base checkout and prints its path, where the before side builds.

## One side at a time

`pnpm pr:capture` captures Main (`--app api` or `--app admin` another app) the same way on both sides records each picture's bytes, build and screen in `capture.json` beside it, and measures each screen it shoots into the side's `alignment.json`. Run it on `pnpm start` serving this checkout, after you commit: `pnpm dev` adds its own overlay and loading states learners never see, and an after picture from it, from another checkout's server or from uncommitted changes can't pass the [picture gate](picture-gate.md). A page a command writes, such as `eval:comparison page` or `eval:listen`, needs no server: write it on this checkout, then pass its folder as `--url file:///<folder>/` with `--app evals` and capture its `-portable.html` file, since the other file's separate PNG doesn't load over `file://`. Once the page has rendered, it adds a `<meta name="zoonk-build">` that names the code that wrote it (`sourcesStamp` in `scripts/pr/provenance.mts`), which binds its pictures to that build; another command that writes a page adds the same meta.

`pr:prove` runs it on both sides; run it yourself to retake one side, such as the after side once a read's finding is fixed. A run replaces the whole side, so a retake passes the same paths or steps and learner as the first run; screens whose pixels didn't change keep their reads:

```sh
pnpm pr:capture after /today /plan --email <learner>@zoonk.test
```

Each run shoots every path on a phone and a laptop in light mode (`--viewports`; `--schemes light,dark` when colors change), replaces `tmp/pr-media/<side>/` and, once the gate passes, rewrites `tmp/pr-media/media.md`: a collapsed panel per screen pairing each screenshot with its other side, then a panel per video. For a screen behind taps, or a video (`--video`), write the steps once and pass them to both runs, such as `pnpm pr:capture after --steps tmp/pr-media/steps.mts --video --viewports phone`:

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
- Take every capture for one PR in one checkout that stays until the PR is ready, normally the PR owner's: `tmp/pr-media` holds the records and reads a retake keeps, and removing a capture lane's worktree loses them.
- In a steps file, import types with `import type { Page } from "playwright"`: `import { type Page }` stays at runtime and fails to resolve from `tmp/`.
- A wait screen (a plan being built, a lesson being written) needs no model call: seed the goal or lesson with a made-up run id and `page.route` its `/v1/generations/<runId>` and `/events` requests as `apps/main/e2e/generation-run.ts` does. On `pnpm start` the API is another origin, so answer with CORS headers (the request's origin, credentials allowed, `204` to `OPTIONS`) and a `date` header listed in `access-control-expose-headers`.
- A clean read survives a retake from the same build by the same steps as the same learner, even if a shuffled order or the date moved its pixels; a picture with an open finding, one taken as another learner, or one from a later build whose pixels changed, is read again. Take a side's captures on one calendar day: day counts and Today's lessons change overnight, so a retake on a later day redraws them and those pictures are read again.
- Any `page.route` turns off the context's HTTP cache, so route on both sides or neither. On a loaded machine one video per side misleads: record three per side on a warm server and show the middle one, saying so.
- `--video` saves each recording as an H.264 MP4 when FFmpeg is installed (on macOS, `brew install ffmpeg`), since apps on iPhone and iPad can't play WebM. Without FFmpeg it keeps Playwright's WebM and says so.
- A state no persona reaches, such as a question only a model would write, gets added to the seed or to `pnpm dev:persona --state` and captured from there. Never picture a component rendered on its own: it drops the page's frame (the pinned bar, the width, the top), so it shows a screen learners never get.
- Look at every shot and video before you attach it: a path that fails stops the run, but a step that lands on the wrong screen still makes a picture of it.
- Attached files are public, like the repository: show seeded and `dev:persona` learners only, never a real learner's data or a secret.
- For the Apple app, take each screenshot with its [layout capture](../../verify/references/apple-layout-capture.md), which records it as `pr:capture` does. For a screenshot test that writes a PNG and its measured JSON side by side, run `pnpm pr:media adopt <before|after> <render.json>...`. The tool checks the picture’s bytes and records its Debug build stamp. For Android, take them from a JVM render with its [layout capture](../../verify/references/android-renders.md#layout-capture) and adopt them (below); a sheet or dialog shown over its page comes from the emulator, taken at the device's native pixel density by [`pnpm pr:media device`](picture-gate.md). Open the app with `agent-device`, then use `agent-device record start <file.mp4> --scope device` and `agent-device record stop`. On a foldable, set the pose before starting each recording. Put them in the same panels.

[Uploading them](../../zoonk-pull-request/references/pictures.md) happens when the PR's body goes up.

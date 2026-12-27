# Lesson drawings

A lesson taught on one drawing: how it's made, kept and sent. How it should feel to learn from is in [zoonk-design](../../../../../.agents/skills/zoonk-design/references/drawn-lesson.md), and the players' side in each player's README.

## What's kept

- `lesson_drawings`: the program a model wrote, the book it was packed into, and the library icons it uses. A new version of a lesson brings its own drawing; one no screen names is deleted with the retired screens.
- **The book** (`drawing-contract.ts`): every picture the drawing can show as plain shapes, with day and night colors, and every place a learner can bring it to. A place says what can be touched there, where that leads, and the film that plays. An app draws, blends and compares numbers; it never runs the program.
- **The screens** (`drawn-contract.ts`): `drawn` on a step's content names places by index. Their words are derived from it (`words-of-drawn.ts`), so a fix edits `drawn`.

## How one is made

`apps/api/src/workflows/lessons/draw-lesson.ts`, one model call per step:

1. **Brief** (`lesson-brief`): the one idea, what's true about it, and whether a drawing can teach it. When it can't, the lesson is planned with screens.
2. **Three drawings at once** (`draw-lesson`), a few seconds apart so the long prompt is read from the cache. Each is a plan and a small program. One that doesn't work goes back with what's wrong, twice at most.
3. **An editor** (`edit-drawing`) sees all three as pictures, picks one and fixes it, then looks once more.
4. **The words** (`write-drawn-lesson`), checked against every place of the drawing by `check-drawn-lesson.ts`: what's broken stops the lesson, what's weak goes back once more and never does.
5. **A last read** (`read-drawn-lesson`) by somebody who knows the subject, while the small pictures are cropped (`crop-endings`).

If no drawing or no words come out whole, the same run plans the lesson with screens, so a learner never waits for nothing.

## Running what a model wrote

- The program runs in QuickJS with a time and memory limit and no access to anything (`program/`). Its markup is read outside that engine against one list of tags and attributes (`find-forbidden.ts`).
- It's laid out in Chromium with page scripts off, an empty environment, and every request answered by us or refused (`page/`). A page that takes too long loses its browser.
- On Vercel the browser is `@sparticuz/chromium`, which takes the workflows' function past 250 MB, so deployments ask for a large one (`scripts/deploy/config.mts`). Anywhere else it's Playwright's own: `pnpm exec playwright install chromium-headless-shell`.
- What it reads from disk is listed in `next-config.ts` for the app that makes lessons.

# Lesson drawings

A lesson taught on one drawing: how it's made, kept and sent. How it should feel to learn from is in [zoonk-design](../../../../../.agents/skills/zoonk-design/references/drawn-lesson.md), and the players' side in each player's README.

## What's kept

- `lesson_drawings`: the program a model wrote, the lesson's words as they were written (`words`), which parts of the drawing its small copies show (`parts`), the book it was packed into, and the library icons it uses. A new version of a lesson brings its own drawing; one that no screen and no fix names is deleted with the retired screens. `lookedAt` is when staff last read the lesson for what to fix.
- **The book** (`drawing-contract.ts`): every picture the drawing can show as plain shapes, with day and night colors, and every place a learner can bring it to. A place says what can be touched there, where that leads, and the film that plays. An app draws, blends and compares numbers; it never runs the program. Every picture a reader or staff look at is drawn from the book too (`book-picture.ts`), so a fault in how it was packed is seen there. What an app leaves out where the drawing is only looked at is in `plain-shapes.ts`, and the Apple and Android apps have the same rule.
- **The screens** (`drawn-contract.ts`): `drawn` on a step's content names places by index. Which rule or state led to a place isn't in them, so nothing goes back from the screens to the words: a fix edits `words` and `program`, and the screens are made again.

## How one is made

`apps/api/src/workflows/lessons/draw-lesson.ts`, one model call per step:

1. **Brief** (`lesson-brief`): the one idea, what's true about it, whether a drawing teaches it, and what the learner would do with their own hands on a tool. When a drawing can't teach it, the lesson is [on that tool](../tool-lessons/README.md). A company's lessons, languages, products and data tables have no brief: their screens are planned one by one (`startsFromBrief`).
2. **The drawing** (`draw-lesson`): a plan and a small program. One that doesn't work, or where a ruler finds words on top of each other, cut or too small, goes back with what's wrong, twice at most, and a change that makes it worse is dropped.
3. **The words** (`write-drawn-lesson`), checked against every place of the drawing by `check-drawn-lesson.ts`: what's broken stops the lesson, what's weak goes back once more and never does.
4. **A last read** (`read-drawn-lesson`) by somebody who knows the subject and sees the drawing, while `crop-endings` looks at the drawing on a ruler: which part shows each ending when it's small, and which part each opening screen is about.

If no drawing or no words come out whole, the same run teaches the same brief [on a tool](../tool-lessons/README.md), with no new plan, so a learner never waits for nothing.

## Kinds of lesson

A quick lesson, a second take, one that goes further, one in a learner's world and one from their own pages are made the same way. The brief is the only call that reads what makes them different (`lesson-kinds.prompt.md`, which the screens planner shares): the first lesson and its wrong answers, what the learner asked for, their words or their pages. It passes on `needs`, a few lines that win over the usual number of cases, tries and examples, so the calls after it read the same prompt for every kind.

- **A second take** reads the facts, cases and misses of the lesson it teaches again. That lesson may not be written now, and then its facts and outline are enough (`findSecondTakeSource`).
- **A learner's own lesson** gives the library nothing of its own: it asks only for pictures every lesson is offered (`ownPictures`), and its prompts never count as the library's (`libraryInput`). The last read checks it against the pages, and each screen cites its page as any lesson does.
- **A school's lesson** is always one lesson, for its readers' age: `stage` puts their rules in every prompt (`tasks/_utils/stages`) and leaves less room for text on a screen (`getReadingShare`). For an official code, everyone who makes it reads the text and the parts of it the lesson owes (`curriculum`). Then somebody who didn't write it says whether a student who finishes can do each part (`judge-taught-parts`). What's missing goes back to the writer once, and the better of the two is published. The answers stay in `spec.curriculum.verdicts`: only a part they say is taught counts as taught, and the class's plan has the rest. Children of 6 and 7 [hear theirs](../lessons/heard/heard-lesson.ts).
- **An exam with written answers** ends on `typedAnswer` steps (`written` in the writer's answer), graded like any other. `reason` is shown with the verdict.

## Fixing one

`remake-drawn-lesson.ts` makes a lesson from an edited program and edited words, past the same checks, with no model call. Staff reach it with `pnpm zoonk staff drawings`, and what they propose is a content fix like any other (`Lesson setDrawing`): the drawing is saved with the proposal, and approving publishes the screens that name it ([how to fix one](../../../../../.agents/skills/zoonk-staff-data/references/fix-a-drawn-lesson.md)). The program is untrusted there too, whoever sent it. A stored lesson gets a fix to this folder's code the same way, with nothing edited: `isLessonAsItIs` compares what came out, never what was sent.

## Running what a model wrote

- The program runs in QuickJS with a time and memory limit and no access to anything (`program/`). Its markup is read outside that engine against one list of tags and attributes (`find-forbidden.ts`).
- It's laid out in Chromium with page scripts off, an empty environment, and every request answered by us or refused (`page/`). A page that takes too long loses its browser.
- On Vercel the browser is `@sparticuz/chromium`, which takes the workflows' function past 250 MB, so deployments ask for a large one (`scripts/deploy/config.mts`). Anywhere else it's Playwright's own: `pnpm exec playwright install chromium-headless-shell`.
- What it reads from disk is listed in `next-config.ts`, and every route that makes or checks a drawing asks for it in its app's `next.config.ts`.

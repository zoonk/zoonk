# Fix a lesson written on a drawing

Most lessons are made quickly, on one drawing. Some come out wrong, or harder than they should be. Here is how to find them, decide which deserve a fix, and fix one whole: its drawing and its words together. It never rewrites every lesson, and it costs no model call of ours: you do the reading and the drawing.

## Find the next ones

`pnpm zoonk staff drawings next --limit 20` lists lessons nobody has looked at since they were written, in the order they matter: the sample lessons and the first lessons of the courses most people start, then what people with a paid plan took or are about to take, then what several people took. Languages, companies' lessons and accounts that aren't learners are left out.

`why` says what put it there. `learners` counts what people did on this version of it:

- `left` of `started`, and `leftMostOn`: the screen most of them stopped on. Look at that one and the one before it.
- `firstTaps`: how many got each situation of the last question wrong. One that most people miss is either not taught, or has two right answers.
- `buddyQuestions` and `reports`: read a report with `staff list Feedback` before you judge.

With few people the numbers say where to look, never what's wrong. A lesson nobody took yet is on the list because of who's about to meet it: read it all the same.

## Look at it

`pnpm zoonk staff drawings get <lessonId> --out <dir>` writes:

- `before/`: each screen with a drawing as learners have it now, by its number, at phone width. A `watch` shows before and after the press, a `try` shows how it opens, the right answer and every wrong one, each with its words under it. A drawing on the page is only looked at, as in the app: tiles and buttons are plain words there, and what the screen isn't about is faded. On a gray panel it's touched. Then the cases on a ruler, small as in the last question and on the map, and at night.
- `drawing.tsx`, the program; `words.json`, the whole lesson as its writer gave it; `parts.json`, which part of the drawing each small copy and each first screen shows, as `[x, y, width, height]`, or `null` when code chose; `lesson.json`, with the version you started from and the `reason` you'll write.

What it prints under `problems` is what a ruler finds now: words on top of each other, cut or too small, and texts longer than their room.

Go through it as the learner in [drawn-lesson](../../zoonk-design/references/drawn-lesson.md), someone tired, on a phone, who never studied this. Open every picture, wrong answers too, and read `opening`, `uses`, `question` and `map` in `words.json`:

- **Is it true?** Check every fact, name, number and cause against a good source: the law's own text, a textbook, the institution that decides it. A lesson that says something false always deserves a fix.
- **Does the drawing show why?** Cover the words. The cases have to end differently, and what makes the difference has to be seen, not told.
- **Does it look like what it is?** Nothing cut, crooked, on top of something else or lost at night, and each small copy recognizable by itself.
- **Is every answer fair?** Each wrong one says what really happened and what to do next. In the last question each situation has one right place, and somebody who paid attention finds it.
- **Could it say less, in simpler words?** One new thing per screen, everyday words, short lines, the learner's language as people speak it, no word that needs another lesson.

**Fix it** when it's false, when the drawing doesn't show the cause or misleads, when an answer is unfair, or when a tired person would get stuck. **Leave it** when you'd only do it differently: `pnpm zoonk staff drawings good <lessonId>` takes it off the list until it's written again. What the plan or the title gets wrong is fixed with [setPlan or set](fix-a-lesson.md).

## Edit it, and see it

1. Change `drawing.tsx`, `words.json` or both, the least that solves it. How a program works, its pieces and what makes a drawing loved is in [draw-lesson.prompt.md](../../../../packages/ai/src/tasks/drawn-lesson/draw-lesson.prompt.md), and how the words work in [write-drawn-lesson.prompt.md](../../../../packages/ai/src/tasks/drawn-lesson/write-drawn-lesson.prompt.md). Each `state`, `start` and `when` in the words names the program's own fields, so a field you rename changes in both. A new picture has to be one [the library has](../../../../packages/ai/src/tasks/drawn-lesson/library-pictures.ts); nothing new is drawn for a fix. A lesson keeps ending the way it does, with one question or with exam questions.
2. `pnpm zoonk staff drawings check <dir>` runs it in the sandbox with the checks a new lesson passes, and writes how every screen looks now in `after/`. It saves nothing. It exits 2 while something in `broken` stops the lesson; `found` and `weak` don't stop it, and you say why you left one.
3. Open every picture in `after/` beside `before/`, wrong answers too, and check again until you'd be glad to show it. Open `cases-at-night.png` as well: `foreground` turns light at night, so a shadow painted with it becomes a glow. When the drawing's layout changed, look at the small copies: `parts.json` still points where the old one was. Read the new rectangles off `cases-on-a-ruler.png`.

## Propose it

1. Write `reason` in `lesson.json`: what was wrong for the learner, what you changed and the source you checked a fact against, in your own words. Add `"feedbackId"` when it answers a report.
2. `pnpm zoonk staff drawings propose <dir>...` checks each one again and proposes them, up to 20 in one batch. Then relay the links and stop, as in [propose a fix](propose-a-fix.md), which also has how to confirm, withdraw and revert. When the lesson changed since you got it, it says so: get it again in another folder and carry your change over.

A fix to the code that packs drawings reaches a stored lesson only when it's made again. Once the fix is released, get the lesson, check it and propose it with only `reason` written: it's refused as "the lesson as it is" when nothing a learner sees would change.

Proposing also takes the lesson off the list, whatever the approver decides.

## After it's approved

An approved fix is a new version of the lesson. Whoever is in the middle of it finishes the one they started, with the drawing they started on, and nobody loses progress. A revert brings back the old drawing, words and map as another version.

One screen of these lessons can't be changed alone, with `Step set` or `setScreens`: its screens are made from its words, and the next fix would undo it.

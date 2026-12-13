# The study loop

What a learner meets in every task, on web, iOS and Android: a check's verdict, the story a finished task tells, what's next, and the Trickster's fight. Every piece and state is live in the playground (`/kit`; one alone at `/kit/show?piece=<id>&state=<state>`), and [what holds each rule](#what-holds-these) lists the checks.

## After a check

The bottom bar answers a check: it grows upward, in the layout, in the verdict's tint, and its buttons stay where they were. The band is `VerdictBar`, passed as the bar's `band` (or `BottomBarBand` where a screen checks away from its bar). It takes at most half a phone and scrolls past that.

- **The strongest line is what the learner reads to learn.** On a miss the right answer is the bar's heaviest line (`VerdictBarAnswer`), plain text with no ✓ or ✕ before it; a sentence the learner typed, built or said shows where it went wrong as a diff (`VerdictBarStruck`, `VerdictBarFix`). Then one reason, a whole sentence at reading size (`VerdictBarReason`).
- **The verdict's word is a small label** (`VerdictBarVerdict`): the tone's mark at 20px and the word at `text-sm`, with a count, a streak or the notebook's mark ending its line. Never a title, never a disc. The bar's tint and rise, the marks on the learner's own answer, the sound and the haptic say the check is done.
- **One row, Explain** (`VerdictExplainRow`), holds everything longer: worked steps, "From the lesson", hints, the citation. It opens as a full-height sheet on a phone and in the aside's place from `lg`, where the aside is empty until asked. Its foot is the task's own bar. On a short screen the reason leaves the bar only when Explain is there to hold it.
- **Nothing above the bar moves, arrives or leaves** when a verdict comes or goes: a chip, a notice, a hint and "Turn back on" keep their room. Nothing is appended under a question and nothing scrolls to a result. A mark drawing on an answer and a missed pick's dip happen in place and change no box.
- **Every option stays** after a check, in every list, with its mark on the thing it judges (the pick, the right one).
- **A board draws the right state in place:** marks, positions and color on what is already there, with the learner's miss still visible where that teaches. Words a check used to add in the board go to the bar's reason or to Explain. The board holds its box: what must appear takes room the board held before the check.
- Focus stays on the main action as it turns from Check to Continue, and a screen reader hears one announcement per accepted answer: the word, then the answer and the reason.

A new step or board gets an entry in the player's preview catalog (`packages/player/src/preview`) with a right and a missed answer; the keeps-place sweep then checks it at 390 and 1280. A board that must move something names it in the sweep's `MOVES_ON_PURPOSE` with its reason.

## A task's end is a story

Every task (a lesson, a review, a practice, a call, a mock, a fight) ends as a story: one screen for each thing the work earned, in the order core sends its beats, then what's next. No result is a dialog over the page, and no screen stacks two things that were earned. `Story` draws it; a result with a page of its own (a mock's report, a call's stars) opens it through `ResultStory`.

- **One layout, the stage** (`Stage`): one object in the middle of the room (`StageObject`), a title (`StageTitle`), at most one label (`StageLabel`) or one row of up to three readouts (`StageReadouts`), and one action in the bar. The rooms are the same on every screen, so stepping through moves only what each screen is about.
- **The order:** Done (or a duel's showdown), the week, a level, Energy, missions, a milestone, a certificate, a finished chapter, a finished set, the next level, then Up next. Core owns it; a client never reorders, merges or adds a screen.
- **Done** shows Brain Power, the answers as marks and the time the task took, from what the server recorded. The buddy always cheers, whatever the score.
- **A drawing shows the fact it celebrates.** The object is the thing earned, drawn from the learner's real state: the buddy wearing the belt just earned (`BuddyArt`), the certificate with its real title, the mission that was done. A belt is the knotted `Belt` and Energy the `EnergyBattery`, wherever they're drawn. A picture that contradicts its title is a bug, in a specimen or a fixture too.
- **Warmer, never busier.** Louder means a solid fill or a tint whose color is the reward and one short motion ([motion](../../zoonk-motion/SKILL.md)), never a new color. A graded result leads with its number, the words naming it small above.
- **Once.** A screen plays its beat, sound and haptic when Continue first opens it. Back, a reload, a revisit and another device show it still and silent, opening on the last screen. Sound waits for the learner's Sounds setting and motion for Reduce Motion ([sound](../../zoonk-motion/references/sound.md)).
- While the result saves, the last button is busy and the story waits; a failed save says so in the bar's note with "Try again".

**The week** (`WeekScreen`) plays after the day's first finished activity in any goal. After the learner's first finished lesson it carries the reminder's ask, once per learner: "Same time tomorrow?" with a bell on tomorrow's ring, one channel (push on the phones, email on the web), "Not now" and "Remind me". The phone's permission dialog shows only after "Remind me".

**A finished set** (`SetDoneScreen`) follows its last stop's Done: its stops as checks running on to the next set, titled by its name, with "N lessons done" and its Brain Power; a skipped stop is an open ring and a known lesson counts in neither. **The next level** (`NextLevelScreen`) follows a goal's last stop.

**Up next** is one piece (`NextStopScreen`) with the same controls wherever it's drawn: the set as a line of stops, the next one large with its kind and minutes, its title and one sentence. Its bar holds the way back and Start, and ✕ leaves. A wait, a write that failed and a limit are that same screen, shown before any tap.

## The Trickster

His fights come where [challenges](plan-and-progress.md#the-path-sets-and-challenges) say.

- **His intro is a stage** (`DuelIntro`): him, the title, his shield as the plates it takes to break, and the prize.
- **An answer is a beat of the fight** (`DuelBand`), never "Correct" or "Not quite" and never the right answer, which waits for the end. A hit cracks the shield and lands a plate; a block lands a ring; one count says what's left. He reacts in the band on a phone and in the aside from `lg`.
- **The showdown is the fight's Done** (`DuelShowdown`). A win breaks the shield and pays the prize. A loss leads with what the learner earned (the right answers, Brain Power), with "7 right to win" as a muted line, and offers the rematch. The screens the work earned follow either one.

## One place per role

- **The buddy's button is the bar's last item,** after the main action, on every screen with a bar: pass it as the bar's `ask` and the bar seats it. Where a task's aside shows, that seat is the aside's foot, level with the bar: the same corner of the window. A tab root keeps the buddy in the tab bar. No screen draws a second way to ask.
- **A step's second choice is the bar's outline button** (`QuestionSecondAction`), before the main action. Never a text link under the bar.
- **One button with words per row.** On a phone the bar's row holds the main action and icons (the way back, replay, the buddy). Any other button with words takes its own line above that row, so it never narrows the main action. Only a bar of exactly two buttons and no icon puts both words in one row. An action off the main path (such as "Skip") goes in the header's ⋯ menu instead.
- **A control used over and over stays in the thumb's reach.** A listening or speaking step keeps replay in the bar on a phone, after Check too, beside the controls at the top. Before moving or removing a control, ask what a learner holding a phone in one hand loses.

## What holds these

| Rule                                            | Held by                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| The word under the answer; the bar's lines      | `lesson-verdict-bar` browser test; `VerdictBarWord` takes no `className` |
| Nothing moves at a check; a board holds its box | `lesson-verdict-keeps-place` and `check-keeps-place` browser tests       |
| Every option stays                              | `question-block-options` browser test                                    |
| The stage's one object, title and line          | lint `zoonk/one-stage`                                                   |
| No dialog for what a task earned                | lint `zoonk/story-not-dialog`                                            |
| The buddy through `ask`                         | lint `zoonk/buddy-in-ask`                                                |
| The beats' order, on every platform             | core's `completion-stories.json` fixtures, decoded by each app's tests   |

A verdict drawn outside the band, a result off the stage and a drawing that contradicts its fact can't be read from one file: `pnpm verify:diff` asks about each where a change touches them, and the playground's pieces are the reference.

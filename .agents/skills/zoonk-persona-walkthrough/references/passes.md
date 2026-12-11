# Persona passes

How to put a learner at a chosen point of a plan without calling a model, and how to keep the shared Library between passes. The [persona catalog](personas.md) says who each persona is.

- When a walk must skip paid AI, use the [local app's no-spend startup](../../../guides/local-app.md#ai-gateway-and-blob).
- Keep the shared Library between passes: once no workflow is running, `pnpm dev:remove-test-learners` lists every learner the seed didn't write except `onboarded-` ones, and `--yes` removes them through account deletion. Shared courses, lessons, skills and exam content stay, so the next pass doesn't pay to generate them again. It only runs against the local development database.
- Reset the database and reseed it only when migrations change the schema; a reset throws away the shared Library.
- To cover the cold path, run one persona per pass on a goal no earlier pass used.

## Persona command

`pnpm dev:persona <name> [--day <n>] [--away <days>] [--plus|--free] [--tz <zone>] [--locale en|pt] [--words-locale en|pt] [--state <state>]` writes a private copy of a seeded persona to the local development database, with no AI cost, and prints its email, how to sign in and the URL to open. `<name>` is the first name in lowercase: `ana`, `lucas`, `marcos`, `maya`, `pedro` or `sam`.

- `--day <n>`: today is day n of the plan; day 1 is the day the plan was made. The personas' own days are Ana 15, Lucas 19, Marcos 29, Maya 25, Pedro 7 and Sam 1. A later day starts the plan earlier and fills the extra days with the persona's usual history. An earlier day is the morning of day n: later lessons are still to do, later mistakes open, later belts, mocks and calls haven't happened, and their open set is the one that history reaches. Placement stays on day 1.
- `--away <days>`: they haven't studied for the last days; Today opens on the same set, as it does for anyone coming back. With `--day`, they last studied on day n minus those days.
- `--plus` or `--free` sets their plan, `--tz` their time zone and `--locale` the language they learn in, when their course is written in it (Marcos's English course is only for Portuguese speakers). Their own words, such as the goal as typed and their memory, stay in their language unless `--words-locale` sets it. Exam dates stay real.
- `--state <state>` writes a state no day reaches by itself: `placement` brings back onboarding's level check (`/start`, then the plan's reveal), `reveal` only the reveal, `onboarding-level` (Pedro, Lucas or Maya) a new goal on onboarding's level question, `plan-building` that goal's plan still being built, `foreign-exam` (Maya) an English plan built before its Russian exam notice was worded, `lessons-used-up` or `maps-used-up` a free learner's spent allowance, and three mock days for Ana: `mock-ready` (the mock's own screen with Start, its questions written), `mock-in-progress` (already running, timer and answer sheet included, on questions written for that copy alone) and `mock-answered` (running with every answer already right, so pressing Hand in gives a result that offers to skip the lessons she already knows; a hand-in needs a request, so the seed stops one press short). `call-result` (Marcos) opens his last finished call on its stars, its feedback and what it earned. `notice-unconfirmed` (Ana) leaves her exam as research does when it couldn't read or match its documents, so Today asks her for the notice. `narrow-goal` (Pedro) turns his goal into one narrow question ("Can I live on stock dividends?"), its plan written with what each lesson settles in it, as Today, Up next, the chapter page and the lesson's tutor show for a narrow goal. `lesson-writing` gives the next planned lesson its real writing run, which needs `pnpm start main api` running. With `ZOONK_NO_AI_SPEND=hold` it stays in progress at no AI cost until `pnpm dev:persona --finish-writing <lesson id>` gives it its written screens; with `--day 1` the wait also shows the warm-up quiz, which only a first lesson gets. The command prints each one's URL. The seed's questions cover everything placement asks Pedro (the level check and `/placement-test`), Ana (`/focus-test`) and Marcos (`/level-test`), match and order questions included, so these tests open and run with no AI.
- Copies are `persona-<name>-<key>@zoonk.test`. `pnpm dev:remove-test-learners --yes` removes them along with every other test learner except `onboarded-` ones, other agents' included, so run it when no one else's pass is using the database.

## Walking on from a copy

- For "come back the next day", reopen the same account after midnight in its time zone. A new copy with `--day` is another learner with none of the walk's actions.
- A copy's day is the date it was made: on the next calendar day its week's rings and the day's Review move on, so check its state, or make a fresh copy, before retaking a picture tied to its date.
- A state written by hand (in the seed, a fixture or SQL) can be one core never builds. Before chasing a bug in a picture of one, check it against the data that made it.
- A headless walk can make a real practice call: make `navigator.mediaDevices.getUserMedia` reject in the page, then pick "Type instead". A free learner's call minutes run out fast, so use a `--plus` copy.
- A `tsx` script that imports core code reaching `@zoonk/ai` tasks' `.md` prompts or `next/cache` loads them with `--import <repo>/scripts/dev/register-core-imports.mts`. Prefer a `pnpm dev:persona --state` over writing a state by hand.
- To act as a phone in Playwright, use a phone device from Playwright's `devices` (touch, a mobile user agent): a resized desktop window isn't a phone. A `fullPage` screenshot ends touch emulation until the next navigation, so take viewport shots, or load the page again after a full-page one.

### Copies of an onboarded learner

Walk the onboarding once, then clone with `--from`. Sign up as `onboarded-<name>@zoonk.test` (such as `onboarded-sofia@zoonk.test`), walk the onboarding as that persona until Today shows the first set, and then leave that learner alone: walk copies instead. `pnpm dev:persona --from onboarded-sofia@zoonk.test [--day <n> | --away <days>] [--plus|--free] [--tz <zone>]` copies their goal, path, Library links, sets, history and private content into a new `persona-sofia-<key>@zoonk.test`, with no AI cost, so one paid onboarding serves every later pass.

- The copy starts on the day of the source's last change, whenever you make it: day 1 for a learner who only onboarded. `--away <days>` makes them skip that many days first, and `--day <n>` puts them on day n, never before the source's last change.
- Every date moves with the copy, an exam's date included, so the path stays the one the planner made. An exam whose notice gives an official day then sees Today offer that day; take it or dismiss it as the learner would.
- `--plus` or `--free` sets their plan (the source's by default) and `--tz` their time zone, at the same local times. They learn in the source's language.
- `pnpm dev:remove-test-learners` keeps `onboarded-` learners. To walk an onboarding again, sign up with a new `onboarded-` email.

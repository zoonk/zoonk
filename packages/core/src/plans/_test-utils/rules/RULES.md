# Learner-facing planning rules

The owner's rules for what a learner's plan does, stated precisely enough to check. Each rule has the owner's words (or who decided it when there's no direct quote), what it reads, and its check: a checker in this folder (its **Code:** line) that planner tests run on the plans they build, or the planner tests that hold it. The decisions D1 to D11 (10 Oct) are folded into the rules; what is still open is listed at the end.

## Where this lives and why

The checks are oracles for tests: no product code imports them. They live in `_test-utils/rules/` because Knip's production mode exempts `**/_test-utils/**`; a `plans/_rules/` folder that only tests import would be reported as unused files.

## How to run them

Each check is exported on its own and returns `RuleViolation[]` (`{ rule: "R3", message, details }`). A check finds nothing when the step doesn't carry what it reads, so a caller passes what it has.

The step (`RuleContext` in `rule-context.ts`):

| Field             | What it is                                                                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `today`           | The learner-local day of the step, at UTC midnight, as the planner uses it.                                                                                                                                 |
| `before`, `after` | The plan before the step and the one after it (`RulePlan`: goal, graph, settings, prerequisites, the Library's lesson links, items in plan order, phases). `BuiltPlan.items` and `.phases` fit as they are. |
| `event`           | What happened: `planCreated`, `learnerChange` (with its operations), `newDay`, `refresh`.                                                                                                                   |
| `learner`         | Gap areas and areas the learner said they know.                                                                                                                                                             |
| `todayShown`      | Today's session was built before the step.                                                                                                                                                                  |

The checks below without a **Code:** line read more than a step carries (answers, sessions, cards, the views clients read); the planner tests named there hold them.

Words used below: a lesson "still to do" is a `todo` lesson item; a stand-in counts as its saved `lessons`. An area is the graph skill's area (`getSkillArea`). A notice topic is "in the plan" while any skill that teaches it has an item that isn't set aside for time (`skipped`): done and tested out keep it in, and a set-aside lesson is out of the plan, as the planner's `listPlannedTopics` and `listLessonsLeftOut` read it. R8 still counts a set-aside lesson as carried, not lost. A graph that maps no notice topics at all (a career's, a language's) names its skills as its topics, as plan changes do (`getSkillTopics`, mirroring the planner's `listPlannedTopics` in topic-changes.ts), so R3, R5 and R15 compare skill names there. "Out by choice" means an area the learner took out, a base they chose to skip ("Skip"), or the basics (`getFoundationSkillIds`) of an area they said is too basic (`setAreaStart` with `pastBasics`, `settings.pastBasicsAreas`). Onboarding sets an exam's listening areas past the basics the same way for a learner who states an intermediate or advanced level or ticks listening among the subjects they know well, unless the learner set a start for those areas (the lead, 10 Oct); the checks read the setting, not who set it, and a setting no change of the learner's names counts from the plan's first day, as the planner dates it. The last two are "passed over": explicit choices, so their lessons leave at once, but the skills stay "to confirm" (RULES 4). Nothing else the learner only said they know (a subject, their level) leaves the plan without its own answers (D9).

## A. What a learner's change does

### R1. A focus never shrinks the focused area

- **Owner's words:** none direct; in the round 13 brief, and the round 12 FIXES 2 reading the orchestrator accepted: "'More X' means more lessons when time is short, and X done sooner when every lesson fits."
- **Check:** after a change made only of `focusAreas`/`reduceAreas`, each focused area (or the part the change or the plan names) has at least as many lessons still to do as before, and with as many, its last one is due no later. When the change adds areas to the focus (areas not in `before.settings.focusAreas`), an area focused before that it keeps focused may share with them when the card says what it gives: fewer lessons through an `areaLessons` line, a lesson of it in `lessonsLeftOut` or its topics in `topicsLeftOut` (an end date alone doesn't say it has fewer lessons), or as many done later through an `areaEnds` line (from the lead's fresh-eyes walk, 10 Oct: Ana's "math and natural sciences" was refused with "Nothing changed" because math would give some depth, though natural sciences gained 10 lessons). The added areas, and every focused area when the change adds none, are held as before. Left out when a test is 7 days away or less (a focus orders that review instead).
- **Reads:** `event.operations`, `before.items`, `before.settings.focusAreas`, `after.items`, `after.graph`, `after.settings.focusParts`, `changes` (the applied card).

### R2. Less of an area takes from that area

- **Owner's words:** round 13 brief ("reduce takes from the named area"), FIXES 2 ("'Less Y' means fewer lessons when short, and Y done later when it fits"); D5 (10 Oct): "Unnamed areas may shift only by rounding, at most 2 lessons each, and the card names only X and Y. Any larger move to an unnamed area must appear on the card." The lead (10 Oct): "A 'reduce X' that can't take anything because everything fits is allowed when the card says X keeps all its lessons and its end date because everything fits. The stored reduce applies once time gets short. An inert reduce the card doesn't mention is still a violation."
- **Check:** after a steering-only change that reduces areas: each reduced area has fewer lessons still to do, or as many due later, or the card of the applied change says it keeps all its lessons and its end date because everything fits (an `areaEnds` entry whose day doesn't move; the stored "less" applies once time gets short). An inert "less" the card doesn't mention is a violation, unless the area has no lesson left to do (done or tested out): it has nothing to give. Each area the change doesn't name moves by at most 2 lessons still to do (with "less" alone, it may also gain the time freed), unless the card of the applied change names it: in `areaLessons` (D5's line, "44 lessons to go instead of 40"), `areaEnds`, `areaStarts`, `topicsAdded`/`topicsLeftOut`, or by a lesson of it in `lessonsLeftOut`.
- **Reads:** as R1.

### R3. A card says what the change did to the saved plan

- **Owner's words:** "never claim something about the plan that isn't true" (round 11); "cards/previews equal the diff of the saved plan" (round 13 brief).
- **Check:** for the change the learner applied in the step, and every change a run records (missed days, a test-out, relearn, resume, and a phase-dates proposal against the plan it was planned from), its effect equals the diff of the saved plan before and the one saved after (one diff, `getSeenChange`; a test-out the learner hasn't seen yet joins the next one, so their card is the diff from the plan before the first, every skip in it, to the plan after the last): `lessonsAdded` and `lessonsRemoved` counted skill by skill, a lesson both plans hold counted under the skill the learner saw it under (a lesson two skills share is the same lesson wherever the new plan files it; Câmara seed 2009); `lessonsLeftOut` (lessons whose lesson, or stand-in's skill, is gone or set aside), `topicsLeftOut` and `topicsAdded` as sets; `unwrittenLeftOut`, each kept topic's lessons not written yet that leave beyond the ones `lessonsLeftOut` names; each `areaEnds`/`areaStarts` entry's days; each `areaLessons` entry's lessons still to do in the area before and after (a stand-in counts as its saved lessons); every steered area whose last lesson moved appears in `areaEnds`; `addedTopicsStart` is the first due lesson of the skills an `addSkills` operation adds. Not checked: `endDateBefore`/`endDateAfter` (each build's own end, which can be a time after the exam rather than an item's day) and `todaySession`.
- **Reads:** `changes` (the applied one), `before`, `after`, `event.operations`.

### R4. A change of focus keeps today as the learner saw it

- **Owner's words:** D6 (10 Oct): "after a focus change, today keeps its lessons in order, and focused lessons come after them" (pass 10 problem 2, Sofia's day reopened with Processo Penal).
- **Check:** after a steering-only change while today's session was shown: today's lessons still to do stay, in their order, but those of reduced areas (which may leave); every lesson that comes into today is a focused one, after the ones that stayed. With "less" alone (no focus), the time it frees today may go to the lessons next in the plan, after the ones that stayed, as R2 lets unnamed areas gain the time freed; a lesson of a reduced area never comes in (OAB seed 1006).
- **Reads:** `todayShown`, `today`, `before.items`, `after.items`, `event.operations`.
- **Code:** `checkSteeringKeepsToday` (steering-rules.ts).

### R43. Moving a weekly event re-plans like the system does

- **Owner's words:** the owner (27 Oct) approved a move as a normal re-plan, "accepting that later days may shift"; a move in a short dated plan may leave lessons out, and the move confirmation and the recorded change disclose them (written lessons by name, lessons not written yet by topic and about how many); Undo stays exact. Two weekly events never share a day.
- **Check:** after a change made only of `moveWeeklyEvent`, the event is on its new day, keeping its saved exam day and the time this week set aside for it. Nothing still to do is due on a different day this week, except that the event leaves its old day: an automatic run keeps the week as saved, its days give a mock what they set aside before and no more (`fundMocks`' `from`), and no challenge goes on a day of it the run doesn't lay out. Phase ends the learner saw stay, but the last. Every lesson the plan held is still in it, or named in the card's `lessonsLeftOut`, or counted in its `unwrittenLeftOut` by topic (R3). The moved screen says the same. An Undo gives back the plan as it was (R38). A weekly challenge or mock may move only to a day on or after next Monday in the learner's time zone; an earlier destination is not offered and is refused before collision or funding checks (`moveBeforeNextMonday`). Two weekly events (checkpoints or mocks still to do) never share a day: a move onto a day that holds one, onto a day another move takes an event to (in the same change or saved), or of an event a move already brought, isn't offered and is refused (`mockCollision`).
- **Reads:** `event.operations`, `before.items`, `before.settings.mockFunding`, `before.settings.movedEvents`, `after.items`, `after.settings.mockFunding`, `after.phases`, `changes`.
- **Code:** `move-funded-mock.test.ts`, `funded-mock-session-budget.test.ts`, `hasWeeklyEventCollision` (missing-weekly-move.unit.test.ts) and the challenge view's `canMove` (challenges.test.ts).

## B. The plan doesn't change behind the learner's back

### R5. Every change is recorded and said

- **Owner's words:** "plans adapt to progress but never change without progress or a learner action" (7 Oct); D8 (10 Oct): "every visible change to which topics are in the plan, whether from placement, a session, a refresh or a learner change, is recorded and said, naming the topics"; D11: "a missed-day change names the topics it leaves out".
- **Automatic re-estimate exception (owner, 13 Oct):** a session-end refresh or written-lessons resize announces only when the net seen lesson count changes by more than `SMALL_CHANGE_LESSONS`, or when it leaves out a lesson the learner saw: that one is named whatever the count (`effect.lessonsLeftOut`; the lead for the owner, 17 Oct: "every lesson it sets aside is named"). Other smaller changes stay quiet, even when a topic comes in. Placement, missed-day and learner-action rules keep naming their changes.
- **Notice exception (owner, 20 Nov 2026):** a notice's content changes the plan without a learner action, and its change names what left (R47).
- **Check:** for any step but plan creation, deletion or a prompt change: every notice topic that leaves the plan or comes into it is named by a change the step recorded (`effect.topicsLeftOut`/`topicsAdded`). Saying the plan covers less (`behind`) doesn't name them. A learner's change with a card is checked by R3 instead, and an undo by R38. An undo, the editor's Undo of the latest edit (`setBack`) included, takes back what that change's card named, so it isn't checked here. A graph without notice topics names its skills: each skill that leaves or comes in is named the same way (D8 holds for careers and languages too). A tested-out item keeps a topic in the plan but never brings one in: a skill out for time that a right answer settles gets a tested-out stand-in, so no re-plan brings it back, and the test-out's own change announces it.
- **Reads:** `before`, `after`, `changes`.

### R6. Shown phase ends stay unless they precede their lessons

- **Owner's words:** the owner chose option A (8 Oct): shown phase end dates stay fixed through system refreshes, the difference is absorbed inside the phase, and a goal date at risk becomes a Today proposal. The owner (9 Nov 2026) made phase challenges follow their finished lessons with nothing locked behind them.
- **Check:** across a `refresh`, `outlinesLanded`, `session` or a `newDay` the learner studied, each phase still ahead keeps its end date, except an end whose challenge would precede its own core lessons. That end moves quietly through `moveEnds`, releasing only the affected ends and recording `lessonsFirst`; there is no keep-and-ask choice for this reason. Proposals for dropped skills, strained ends and rest-day ends keep their existing rules. A learn plan's last phase with dates, before or after the step (its end is the plan's finish; phases a date cuts short have none; a phase the learner finished shows the days it was finished on, R39, so the last one before it with work is the finish: language seed 2011), and an after-exam phase are left out. So a phase that becomes the last because the phases after it left for time may end on the new finish. A phase that lost its dates with nothing left to do left the plan for time: R5 judges whether the change names its topics. One that lost its dates with a lesson still to do is flagged. A phase the learner finished (nothing of it left to do) is left out: it shows the days it was finished on, as R39 allows, not a date still ahead of them (language seed 1083: lessons of two later phases finished ahead). A learner's change, a missed day and a test-out may move them.
- **Reads:** `before.phases`, `after.phases`, `after.items`, `event`, `today`.

### R7. Today's session doesn't change under the learner

- **Owner's words:** pass 7 R1 "Today must never change under the learner"; round 9 R9-TODAY "system refreshes never remove/reorder blocks (append landed lessons at end within time)".
- **Check:** once today's session was shown, a `refresh` or `outlinesLanded` keeps every lesson of today still to do, in the same order (a stand-in's landed lessons take its place), and puts new ones after them.
- The owner (9 Nov 2026) made Today the plan's next stretch in order: a learner completion trims unstarted lessons and phase challenges from the end to fit measured lesson time. Their plan items stay `todo`; refill continues in order, passing over a challenge that does not fit. The completion counts only lessons still absent after refill; a moved challenge gets no notice. Background refreshes still never remove or reorder shown work.
- The owner (21 Nov 2026): the whole session the learner already saw today stays as shown, its active and pending blocks alike, across midnight while it's open: a placement test, a level test, a test-out or a change of the living plan (R49) applies from the next session built.
- **Reads:** `todayShown`, `today`, `before.items`, `after.items`.

### R8. Work carries over

- **Owner's words:** "Unfinished work from a past day carries into the next session (no gaps)" and plans "never drop unfinished lessons" (7 Oct); every change "re-plans from today: past work never moves" (the change contract).
- **Check:** after any step but the learner's own change, every lesson an earlier day left to do is still in the plan (still to do, done, tested out or set aside: when missed days leave no time for it, it's set aside as `skipped` and the change names its topic, D11, never deleted); from an exam's day on nothing is left to carry it to, unless the plan studies everything past the date (`fullCourse`). After any step at all, everything the learner finished is still there, finished. Items are matched as the planner's `getItemKey` does: a boss by its phase, a chapter by its chapter, so a finished boss dated to another day isn't lost work.
- **Reads:** `before.items`, `after.items`, `today`, `event`.

### R9. A studied day isn't a missed day

- **Owner's words:** round 11 brief: "a studied day with unfinished lessons is not a missed day (unfinished work carries over)".
- **Check:** what the learner sees of it is checked by R6 (phase ends stay after a studied day) and R8 (its unfinished lessons carry over). There's no check of its own: the code records every settle as a `missedDays` change, a name no screen shows as missed days (the card says "Lessons earlier days left come first"), so a check on the name would report something no learner sees.

### R10. A learner's change keeps the chapter in progress first

- **Owner's words:** round 11 brief: "A learner plan change must never push out the chapter in progress; it finishes first, then the added topic starts on the card's date."
- **Check:** the chapter of the last finished lesson, while it has lessons left: after a learner's change (one that doesn't take its area out), each of its remaining lessons is still in the plan, and no lesson of its phase that was due after its first remaining lesson is now due before it. A lesson of another area counts only when the chapter's first remaining lesson is now due later than it was: an exam's study cycle gives each subject its turn every day, so another subject's turn before the chapter's next lesson doesn't push the chapter out (Câmara seed 1005). A chapter whose skill the change passes over by choice (a base skipped, the basics of an area the learner calls too basic) leaves with it, as a change that takes its area out does: the learner chose it and the card names its lessons (class test seed 1180).
- **Reads:** `before.items` (`completedAt`, `chapterId`), `after.items`, `event.operations`.
- **Code:** `checkChapterInProgressKept` (work-rules.ts).

### R32. A run with nothing new changes nothing

- **Owner's words:** "plans adapt to progress but never change without progress or a learner action" (7 Oct). (Added after the others, so numbered out of order.)
- **Check:** a `refresh` (the app opened again with no progress, no lessons landed and no change) leaves every item with the status and the day it had, loses none and adds none (items matched by `getRuleItemKey`; details count `moved`, `lost` and `added` apart). Progress is new: the first run to see what the learner finished since the plan was last planned (`event.progressed`: a partial session plans nothing, and an open that settles nothing doesn't plan) may adapt to it (class test seed 1113: lessons done ahead in a partial session freed the time that brings a lesson cut for time back after the week).
- **Reads:** `before.items`, `after.items`, `event`.

### R33. A declined proposal isn't offered again until something new happens

- **Owner's words:** D7 (10 Oct): "a declined proposal isn't offered again until something new happens, such as a new edition, a new date, or new progress that changes the answer." The owner (20 Nov 2026) took a notice's content out of proposals: the plan follows it by itself (R47), so no learner declines it and no edition is remembered against it.
- **Check:** no proposal the step makes has the kind, operations, effect and official date of one the learner declined (something new changes at least one of them). An exam day the learner kept their date over ("Keep mine") isn't proposed again, and neither is a notice day they were offered and kept their month over.
- **Reads:** `changes` (the proposed ones), `declined`, `event`.
- **Code:** `notice-plan-change.test.ts`.

### R38. Undo gives back the plan the learner had

- **Owner's words:** "plans adapt to progress but never change without progress or a learner action" (7 Oct). Undo is the learner asking for the plan they had before a change, so it may change nothing that change didn't. Found by the learner simulator's undo probe (10 Oct): 6 of 19 undos made right away moved items and phase ends.
- **Check:** after an `undo` of an edit or a test-out, every item of the plan right before the undone change (`event.restores`) is in the plan with the status and the day it had, the plan holds nothing else, and each phase that hasn't ended ends where it did. Items matched by `getRuleItemKey`; details count `moved`, `lost` and `added` apart. A lesson the learner finished since the change stays done, and an item due on a day now past may come back from today on. The caller passes an undo only when nothing but finished lessons happened since the change (an edit can be undone only while the plan is as it left it). R5 doesn't apply: the undone change's card named what comes back.
- **Reads:** `event.restores`, `before.items`, `after.items`, `after.phases`, `today`.

### R47. A plan follows its exam's notice by itself

- **Owner's words:** the owner (20 Nov 2026): an exam plan holds only what the exam asks, and the rule that a plan never changes without a learner action no longer holds for a notice's content. The learner sees one notice of what left, never "you'll study N fewer lessons", and no "Keep my choice". An exam date that differs from the one the learner typed still asks, since that date is theirs.
- **Check:** once the exam's notice is read, the plan's graph holds only skills that teach a notice topic, older skills with unknown topics in a subject the notice lists, the parts the notice scores, the skills those build on, and what the learner or the product added to this plan (tool setup, own-level foundations, a buddy's or an insight's topics). A graph with no notice topic at all keeps every skill. The plan follows without a tap, and when skills leave, the step records one change that names them (`noticeChanged`, `effect.noticeRemoved`: a subject that left whole by its name, a skill that left a subject still in the plan by its name), with nothing to apply or undo; Today shows it once. Finished lessons stay done and count in study time, and a lesson in progress can be finished (R8). The exam day stays the learner's: a notice day that differs from the date they typed is only proposed, and a "Keep mine" is remembered (R33). An approved staff correction of the exam's shared graph lands the same way when it's approved: the skills it removes leave every active plan, except ones the learner added or asked for as extras.
- **Reads:** `before.graph`, `after.graph`, `after.items`, `after.settings`, `changes`.
- **Code:** `notice-plan-change.test.ts`, `today-notice.unit.test.ts`, `content-fix-review.test.ts`, and the API's `goal-content-workflow.test.ts`, `daily-sweeps-workflow.test.ts` (plans and shared graphs written before the rule) and `exam-notice-plans-workflow.integration.test.ts`.

## C. What a plan keeps when time is short

### R11. Every topic's core before any depth, most asked first

- **Owner's words:** "core of every topic before any depth, cuts from least-asked (depth first, then whole topics); line true by construction" (9 Oct ~11:20); "Cuts when time is short: decide from the learner's point of view." The lead (10 Oct): "A topic the teacher announced for a class test counts as certain to be asked, so it ranks above any unannounced topic when the plan cuts for time. Among announced topics, and among unannounced ones, most asked comes first." The lead (10 Oct, on a top topic whose bases don't fit): "Don't spend the time on bases of a topic the plan won't reach, unless those bases are asked topics themselves. Give that time to the next-ranked topic that fits whole, and have the change name the cut topic." On a skill answered right, wrong, right: "A miss anywhere means it isn't known (D2), so it's a gap."
- **Check:** within a subject (or the part of it a focus names), a notice topic out of the plan for time (cut, or set aside as `skipped`) never ranks above topics whose skills keep lessons still to do when it would have fit whole in their time: its need (the core of the skill that teaches it at least cost, plus the core lessons each base that skill builds on still misses in the plan: a base held in part, such as a stand-in at 7 of a 10-lesson core, misses 3; a base in the skill's own subject that the learner started misses the core lessons they haven't done and the plan doesn't hold, since the study cycle places a subject's base cores first (Câmara seed 2141); one in another subject only has to be started, and a tested-out one misses none; a core is a third of a skill's lessons, at least one, its lessons as the plan's last build counted them (`graph.skills[].plannedLessons`, `listSkillSizes`; the graph's estimate for a plan saved before builds counted them); one skill brings a topic in, and a second skill of it comes only after every topic has one, as the planner ranks cores) is no more than those skills' lessons still to do. Skills the cut topic builds on and bases (transitive prerequisites) of a skill in the plan ranked at least as high don't count among them. A topic too big for the time may go while the next-ranked ones that fit whole keep it; the change names it (R5). And no skill that no notice topic asks keeps lessons when only cut topics build on it: time on the way to a topic the plan won't reach. A topic the learner showed they know (every skill teaching it in `learner.knownSkillIds`, none missed anywhere) ranks below every topic they don't know, and a kept skill they know ranks as known: a plan short on time cuts it first and practice keeps it (Câmara seed 2006). Known takes R17's evidence, using the same predicate as placement and test-outs. The known set is the one the planner read when it last built the plan: the lead (10 Oct) "R11 ranks with the known set the plan was last built with", so a skill a step's answers make known after that run counts from the next build. A skill whose test-out the learner undid isn't known until a later answer of its own: the learner asked to study it, so the cut never takes it back as known. Among the rest, a topic a class test's teacher announced ranks above any unannounced one (the lead, 10 Oct: "it counts as certain to be asked"); among announced topics, and among the others, most asked first, then what the learner missed (any wrong answer on the skill, placement included, even when a later one was right). A topic is announced or missed when any skill that teaches it is; a skill that keeps lessons ranks as the highest of the topics it teaches, each ranked that way, so the one way in to an announced topic ranks as announced. Skills out by choice, tested-out ones, ones in progress and skills without notice topics (extras, or learner-added) don't count. Depth cuts aren't checked. A session's run keeps this week as the learner saw it (`keepThisWeek`), so the lessons it kept this week aren't time a cut topic could take: a missed topic left out waits for the week after (class test seed 1212). A later step that leaves every item as it was ran nothing, so R11 reads that week as the run left it (class test seed 2148: the next morning had nothing to settle). A known edge: before a test this week, a known skill's kept lessons can hold the time a missed topic needed. An undo gives back the plan as it was built, which R11 judged then: R38 checks the undo (ENEM seed 2061: undoing placement's test-outs gave back the plan built before its misses).
- **Reads:** `after.topicLevels`, `after.graph`, `after.items`, `after.prerequisites`, `after.settings`, `learner.announcedSkillIds`, `learner.knownSkillIds`, `answers`.
- **Code:** the planner's cut and ranking tests: `class-test-cuts.unit.test.ts`, `exam-cuts.unit.test.ts`, `exam-priorities.unit.test.ts`, `carried-and-rest.unit.test.ts`.

### R12. An exam's written tests are always in

- **Owner's words:** "the discursive test always in" (6 Oct); the owner (7 Oct) wants a learner-chosen cadence for written practice, "they may want it only in the final weeks". "From week one" is the round 7 planner rule for the default cadence.
- **Check:** every written-test area (all skills outcome, `getWrittenTestAreas`) not taken out has a lesson in the plan; a new plan with weekly cadence and the exam more than 14 days away has one due in its first 7 days.
- **Reads:** `after.graph`, `after.items`, `after.settings`, `event`.
- **Code:** `checkWrittenTestsKept` (keep-rules.ts).

### R48. Exam strategy only takes spare time

- **Owner's words:** the owner (20 Nov 2026): exam strategy (the time limit, when to leave an item blank) is an extra the notice doesn't list, offered only when the plan has time to spare and in the plan only when the learner asks for it. When time turns short, it leaves whole and comes back once it fits again. A class test from the learner's own material has none.
- **Check:** an extra is in the plan only when the learner chose it (`settings.extras`). It's offered (`extraOffer`) only when the plan has an exam date, the time fit has nothing to offer, the notice selection fits, and every lesson of the extra fits before the exam with no notice lesson left out or moved. Accepting it checks that again. When the remainder of a chosen extra stops fitting, all of it leaves together, except a lesson in progress; the choice stays saved and a later learner change brings the remainder back once it fits whole. An extra never counts toward coverage or the subjects count.
- **Reads:** `after.graph`, `after.items`, `after.settings`, `before.items`, `event`.
- **Code:** `exam-extras.test.ts`, `exam-notice-extras.test.ts`.

### R13. A career goal keeps its outcome work

- **Owner's words:** decided on the owner's behalf (6 Oct): "career goals always include portfolio and job search (never trimmed first)"; owner (7 Oct): "Career plans weave the portfolio in from the start when the goal calls for it."
- **Check:** in a goal that isn't an exam, every outcome skill not out by choice has a lesson in the plan. A system run never moves a phase end the learner saw (the lead, 10 Oct), so when the job search doesn't fit with the ends kept, an outcome skill may be out while Today's proposal to move the phase dates (`fitPhaseDates`, starting from the ends shown) waits and its card names it (`effect.outcomesAdded`, the outcome skills moving the dates fits in, by name; career seed 2014), or after the learner declined that card ("Keep mine", starting from the ends they saw): the learner's informed choice over what it named, like one out by choice (the lead, 10 Oct). An outcome skill the declined card didn't name isn't covered: Today asks again (`isKeptOver`). Judged at the step: the run that leaves job-search work out writes that proposal itself, so the learner never sees outcome work cut without a card saying why (the lead, 10 Oct).
- **Reads:** `after.graph`, `after.items`, `after.settings`, `after.phases`, `waiting`, `declined`.

### R14. Studying everything leaves nothing out

- **Owner's words:** "an option where users don't set a deadline and instead they choose to do the full course. so, this would be open-ended without deadlines" (9 Oct).
- **Check:** a plan without a date, or an exam plan with `fullCourse`, has a lesson for every graph skill not out by choice. A skill whose Library lessons the plan holds under another skill that shares them (the planner files a shared lesson under one skill, `assignLessonSkills`) is planned: its lessons are in the plan, to do, done or tested out, and no card should call it left out (career seed 2042). The check can't see that filing yet (the step carries no lesson-to-skills map), so it still flags such a skill: a known edge, rare (a landing whose lessons are all another skill's).
- **Reads:** `after.goal`, `after.settings`, `after.graph`, `after.items`.

For a dated exam, turning `fullCourse` on keeps the schedule on or before the exam identical, including lesson portions, phase challenges and mocks, whether everything fits by then or not. Each pre-exam challenge asks the same skills and takes the same minutes: its skill cores read only items dated on or before the exam (undated items still count), so after-exam teaching cannot remove a skill it would ask with the switch off. Required core lessons between the challenge and the exam still keep that skill for a later challenge (R40). Only the work that does not fit continues after the exam. A joined stand-in's later portions must not postpone a pre-exam challenge. "Find the time that covers everything" returns the same daily time with the switch on or off. Covered by `full-course-exam-parity.test.ts` (including every pre-exam challenge's skill set and minutes), the shared checkpoint rule and session regressions, and the planner's "studying everything" regression.

### R15. A base choice never pushes out a topic

- **Owner's words:** prerequisites are the learner's choice (9 Oct); the choice's contract: "No choice ever pushes out a topic its core keeps."
- **Check:** after a change made only of `setBaseChoices`, the only notice topics that leave the plan are topics of the bases it sets to `skip`. The plan with every base at its core is what no choice pushes a topic out of, so a change that takes back the time a choice cheaper than a base's core freed (a quick lesson or a skip that becomes its core or deep study, read from `before.settings.baseChoices`) may let go of a topic only that spare time held (class test seed 1117: back from quick to its core, the base took the time that kept the nucleus, which the core plan never did). R11 judges which topic goes (the least ranked first) and R3 that the card names it. Core to deep study takes only the time left, so it lets nothing go. The lead (10 Oct, class test seed 1255: a quick lesson for a finished base swapped cell theory for osmosis): "A base choice on a base with nothing left to study is a no-op" with the "already in your plan" card, and "on a change made only of base choices, set-aside work comes back only if it costs no topic the plan holds" (other learner changes bring it back to compete). A base whose core the learner studied, none of its lessons still to do, is open only to deep study (when it has depth); no quick lesson, skip or core choice exists for it, so none can change anything (`listStudiedCores`, read once by the bases list, which the planner, the bases sheet and the API read: the sheet shows it "Studied", its bulk choices act on the bases open to them, and a change asking a closed choice is refused with `baseChoiceClosed`). A quick lesson done is no studied core, so its choices stay open (Câmara seed 4). Work set aside before comes back on a base choice only while no topic leaves. The editor's Undo of a base choice (a change that sets back by hand what the latest edit changed, `setBack`) gives back the plan before that edit, so it isn't checked here (the lead, 10 Oct; class test seed 54).
- **Reads:** `event.operations`, `event.setBack`, `before` (with its `settings.baseChoices` and `taughtBy`), `after`.
- **Code:** `plan-bases.unit.test.ts` (a studied base is open only to deep study), `chosen-bases.unit.test.ts` (the planner takes no closed choice), `plan-choices.test.ts` (a closed choice is refused, the plan as it was) and `set-aside-plans.unit.test.ts` (set-aside work comes back only when it costs no topic).

### R16. What a skill builds on comes first

- **Owner's words:** none direct; the graph is "in teaching order: prerequisites always come first", and prerequisites are hard dependencies only (round 11).
- **Check:** for two skills neither of which the learner began, a prerequisite with lessons in the plan has its first one due no later than the first lesson of the skill built on it. A skill is begun when one of its lessons isn't to do, or when a lesson the learner finished teaches it, whichever skill its item counts it for: the chapter in progress goes on after a lesson that also taught what its next lesson builds on (language seed 1001: the rent lesson, counted for another skill, also taught asking the rent, which booking a visit builds on), and so does a guest's first lesson once a plan exists.
- **Reads:** `after.prerequisites`, `after.items`, `after.taughtBy` (the Library's lesson links).
- **Code:** `checkPrerequisitesFirst`.

### R51. A focus on a later area takes the shortest way into it

- **Owner's words:** #3567 (28 Nov 2026): "When a learner focuses an area that builds on others and their time doesn't cover everything, the plan should give them the shortest way into it before their date: the lessons the focused area needs from earlier areas, and only those, at their core depth; then the focused area itself; the cut moves to unfocused areas the focus doesn't need." Exam plans already weigh focus in their cut (R11's ranking), so this is the same rule for plans without exam worth.
- **Check:** in a dated plan that isn't an exam's, when cores are cut for time, the cut keeps each focused skill's core (all of it for a skill kept whole, an outcome) together with the cores it builds on (transitive prerequisites still to do), focused skills in teaching order, while that whole path fits in the time the cores had; the time left goes to the other cores in teaching order. Kept cores stay in teaching order, so R16 and R39 hold. A focused skill whose path doesn't fit stays out, and its path takes nothing. A focus may move the shown ends of the phases before the focused area when that brings more of it in (R6 lets a learner's change move them), and the card lists each moved end. A focused area still out shows on the card as not in the plan, with the least daily time up to 4 hours that brings it in, or else the earliest later end date found (none for an exam); a focus that moves nothing says the same, and its one action applies the focus with that time or date.
- **Code:** `focus-areas.unit.test.ts` ("focusing on a later area that builds on earlier ones"), `focus-remedy.unit.test.ts`, `focus-later-area.test.ts`.

## D. Known topics and reviews

### R17. A topic is known only when its own taps make it near certain

- **Owner's words:** "Known topics (one right answer) skip lessons but keep practice; a miss in practice brings the lessons back" (8 Oct). D2 (10 Oct): "A right answer on a skill may mark its direct prerequisites as 'to confirm', never as known. Lessons for a skill are skipped only after its own answers confirm it." D9: "No skipping basics on a self-claim alone. 'I know this well' marks them 'to confirm', and practice confirms them." The lead (10 Oct): D9 covers the level stated in onboarding: "Lower bands become 'to confirm': placement checks them early, confirmed ones are skipped, and misses bring lessons back. Only an explicit base choice 'Skip' removes them without evidence." The lead (RULES 4): "'Too basic' works like 'Skip'. It's an explicit learner choice: the lower-band lessons leave right away and the card names them. The skills don't become known. They're 'to confirm', so they come up in practice, and a miss brings their lessons back with a change that names them. The same holds for bases set to 'Skip'." The owner (21 Nov 2026) replaced the bar of 12 Nov (two multiple-choice, three true/false or one typed answer) and the measured-level shortcut: skips happen only when we're very confident (at most 1% of test takers with any wrong skip), and placement and session checks ask by taps alone, never typed answers.
- **Low-guess tap:** a question graded all or nothing whose blind guess is right at most 5% of the time, from its shape: match pairs with at least 4 pairs, an order of at least 4 steps, or "select all that apply" over at least 5 options. True/false never counts as one, and neither does a multiple-choice question with one answer. A typed, numeric or spoken answer the learner already gave counts as one; nothing new asks for them in placement.
- **Check:** each skill a step (a new plan, placement, a level test, a session, a test-out, a learner's change) newly takes as known, with every one of its lessons tested out, has among `answers` on that skill itself, on 4 different questions, a right multiple-choice answer and 3 right low-guess tap answers, each the learner's first unaided try, and no unresolved independent miss. After a miss or an Undo, only questions the learner hadn't answered before it count, and the last of the 4 comes on a later local study day than the miss. "I don't know" counts as a miss. A lesson's checks are part of learning it, not a test, so they count neither way, as the claims read answers (`loadAnswerEvents`); they may choose what is asked next. R50 permits a course placement start without making a topic known. Nothing else makes a topic known: not answers on other skills, not a subject the learner says they know, not a stated level, not a right answer on a skill that builds on it, not multiple-choice or true/false answers alone, not a level a test measured. `PLACEMENT_CONFIDENCE` (0.80) only chooses what to ask next. A skill with no answers is never measured. A topic left short stays in the plan, its remaining taps asked in later sessions' check questions; no question writer falls back to multiple choice. A language level skip is the one test of a whole band: a lesson it tests out teaches only topics at or below a level confirmed by 4 low-guess taps at that level (2 reading, 2 listening) with no miss, and its topics still get practice (R18) and come back on a failed re-check (R19). Existing skips stay until the learner undoes them or a re-check fails: nothing is un-skipped after the fact.
- **Code:** course-start-follow-through.test.ts (second sitting and independent certificate evidence).
- **Reads:** `answers` (format, the question's shape, first try, local day), `before.items`, `after.items`.

### R18. Known topics keep practice

- **Owner's words:** "Known topics (one right answer) skip lessons but keep practice" (8 Oct); D1 (10 Oct): "Known topics join mixed practice on the same spaced schedule as studied topics, starting about a week after they're confirmed. Each known topic gets at least one practice question within its first two weeks."
- **Check:** for a known skill (every lesson tested out, confirmed on the day the first was), once 14 days have passed: if the learner studied in the second week, some session since it was confirmed asked it in practice. The same holds for a skill passed over by choice and still to confirm (no lesson of it to do, studied or tested out), counted from the day the learner chose it: their latest change that passed it over, or the plan's first day for a choice made while setting it up (RULES 4; the same two weeks as D1 is our reading of "they come up in practice"). The "about a week" start isn't checked. A skill of an area the learner took out (`skipAreas`) is left out: the area stays out, practice included. A review asking it counts as practice.
- **Course placement:** The started-past topics that the lessons due next build on are asked within the first two weeks, as the priority set. After that, every session whose practice has room for two or more questions and still has unasked started-past topics asks at least one. With room for one, a started-past topic is asked only if the next lessons build on it. From two questions up, started-past topics take at most half while topics the learner is studying have practice due. The full set has no calendar deadline.
- **Code:** course-start-follow-through.test.ts (dated session practice, prerequisites, rotation and one-question exceptions); course-start-rules.test.ts (30-topic coverage).
- **Reads:** `sessions`, `after.items` (`completedAt`), `after.settings`, `learnerChanges`, `today`.

### R19. A failed re-check brings back the skipped topic

- **Owner's words:** "a miss in practice brings the lessons back" (8 Oct); the lead (RULES 4): for basics passed over by choice, "a miss brings their lessons back with a change that names them". The owner (21 Nov 2026): a practice miss on a skipped topic doesn't bring its lessons back by itself. The next day's session checks the topic again with taps, and its lessons come back only if that check fails ("I don't know" counts as failing). Until then it stays skipped.
- **Check:** a first independent miss in practice or a review on a skill whose lessons were all tested out leaves its lessons tested out and makes a re-check by low-guess taps (R17) due from the next local day. A right re-check keeps the skip. A wrong answer or "I don't know" on it returns that topic alone: the plan has lessons still to do on it, and a change the step recorded names it among `effect.topicsAdded` (by a notice topic of it, or its name when it has none, as `bringBackMissedLessons` names it), with Undo. Undo restores the skip and its original date. The session already shown keeps its active and pending blocks, across midnight too (R7). A skill passed over by choice or whose lessons were started past (R50) is still to confirm: a miss on it brings its lessons back right away, named the same way. A miss or a failed re-check on a skill of an area the learner took out brings nothing back: the learner's explicit choice stands (sessions don't ask those skills; IELTS seed 1012).
- **Code:** course-start-follow-through.test.ts (practice answer); bring-back-missed-lessons.test.ts (restoration, analytics and Undo).
- **Reads:** `event.answers`, `sessions`, `before`, `after.items`, `changes`, `today`.

### R49. The living plan responds to lesson answers

- **Owner's words:** the owner (21 Nov 2026): the plan keeps adapting. Too easy moves up, too hard steps back slightly.
- **Check:** each learn goal and each language skill closes a window after 20 first-try lesson answers: at least 17 right (85%) is easy, fewer than 10 (under 50%) is hard, and any other result breaks a streak (`skill-level-rules.ts`). Changes are decided when a session is built, never during one, and never on the session the learner already saw today (R7). A new session asks at most three check questions, all low-guess taps, and R17 alone decides whether they skip. An easy window points them at the next topics in plan order. Two easy windows in a row that share no answer offer "This looks easy for you" at a lesson end, with the placement test, or the level test-out when the next topics start a new language level. Dismissing the offer suppresses it until a later qualifying window (R33). A hard window re-checks the skipped direct prerequisites, including topics started past under R50, of the hard lessons, and only a failed re-check brings back its topic, one topic, never a whole level; a studied direct prerequisite instead moves into earlier review. Past a plan's first week, a session asks check questions only when a window or a miss (R19) calls for them. Each local session day has at most one living-plan change card, naming its topics, with Undo (R5, R38).
- **Code:** course-start-follow-through.test.ts (hard-window recheck of the completed test’s direct prerequisite); living-plan-session.test.ts.
- **Reads:** `answers`, `sessions`, `before.items`, `after.items`, `changes`, `declined`, `todayShown`, `today`.

### R50. A course's placement test may start past topics it didn't ask

- **Lead's call for the owner (27 Nov 2026):** "For example, a good placement test probably is smart enough to skip certain things: figuring out if we still need to keep asking questions about a certain level, or stop, or go back to a lower level, and stuff like that." "We need to review the entire placement test UX and make it much less painful."
- **Check:** A learner's first try was right on two different low-guess tap questions on the boundary topic. Every topic started past is at or before the confirmed boundary in plan order. Its own area has a right answer on that topic or a later one, and it comes before every miss in that area. The sitting has at most eight answers. The course's last topic, topics a tap cannot ask and every topic in an unasked area stay. The lesson’s plan topic and every frozen-line topic it teaches must qualify. A lesson without a plan topic needs all its Library skills to qualify. Only this plan applies the start. When the start takes the remaining lessons of a phase, its outstanding challenge goes with them (R40). The first new study day with teaching opens with the starting lesson. A day already shown stays as it was (R7). Undo restores the challenge and the ordinary session order. If practice returns a lesson, that phase's challenge follows the returned teaching again. The change names the lessons and supports Undo, including before their rows exist. The start creates or promotes no learner-skill memory. A unit with a started-past lesson earns no certificate until the lesson is studied or its skills meet R17 on their own evidence.
- **Code:** course-start-checkpoint.test.ts; course-search-simulation.test.ts; course-start-follow-through.test.ts; course-start-scope.test.ts; course-search-before-plan.test.ts; course-search-attempt.test.ts.
- **Reads:** frozen bank, answers, result, both goals' plan items, learner-skill rows, certificates, change receipt and Undo.

### R37. A listening skill is asked only with recordings

- **Owner's words:** the lead's decision (10 Oct): "listening-area skills are practiced only with recordings (no text 'conversation' items; picking skips them; they wait while other skills fill the day)". A text question about a conversation tests reading, not listening.
- **Check:** on a skill the goal's exam practices only with recordings (`learner.listeningSkillIds`, from `getListeningSkillIds`: the skills in a listening section's area of a language exam with a public notice), the step's own answers include no question that isn't a recording's (`recording`), lesson steps aside. Placement asks text questions one at a time, so it never asks such a skill. No step takes it as known (every lesson tested out) without a right answer to a recording's question. That it waits while no recording is ready isn't checked.
- **Reads:** `learner.listeningSkillIds`, `event.answers`, `answers`, `before.items`, `after.items`.

### R42. A finished lesson comes back when its memory comes due

- **Owner's words:** a finished lesson comes back on the day the memory model makes the first of its skills due (`loadSealedCapsules`); "never claim something about the plan that isn't true" (round 11). The lead (10 Oct): a studied skill gets its first review or practice on the schedule the learner was promised.
- **Check:** for each lesson the learner finished that has a day due, by the second study session on or after that day (a day's reviews have a cap, so a full day may hold it to the next), some session after the day they finished it asked a skill the lesson trained, in a review or in practice: the plan's skill it counts for or one of the lesson's own, where its answers land. A lesson of an area the learner took out is left out (practice leaves that area out), and so is one with no day due. Found by the learner simulator (10 Oct): answers land on a lesson's own skills while reviews and practice read only the plan's, so in a plan whose lessons teach finer skills of their own nothing studied came back.
- **Reads:** `finishedLessons`, `sessions`, `after.settings`.

## E. Days and exams

### R20. Day one always has a session

- **Owner's words:** "Day one always has a session" (5 Oct).
- **Check:** a new plan has something still to do on its first day (`settings.startDate`, else today).
- **Code:** `checkDayOneHasSession` (day-rules.ts).

### R21. Rest days rest

- **Owner's words:** a weekday at 0 minutes "makes a rest day"; "mocks respect rest days" (orchestrator, round 8).
- **Check:** nothing still to do is due on a weekday with 0 minutes, except the plan's first day (it always has time), a weekly event the learner moved there, and a phase's challenge held on the end the learner saw: a system run never moves a shown end (the lead, 10 Oct), so while Today's proposal to move that end (`fitPhaseDates`, its `effect.phaseEnds` starting from it) waits, or after the learner declined it ("Keep mine", starting from the ends they saw: their informed choice, the lead, 10 Oct), the challenge may stay on a day they now rest. "Keep mine" counts only on a card whose move of that end said the challenge falls on a rest day (`restDay`), as the planner reads it (`isKeptOver`). Lessons on that day are still flagged.
- **Reads:** `after.settings.weekdayMinutes`, `movedEvents`, `startDate`, `after.items`, `after.phases`, `waiting`, `declined`.

### R22. Day one opens with what the learner doesn't know

- **Owner's words:** none direct; pass 7 R2/R7 ("Rafaela's weak English is on day one") and the round 9 day-one order "gaps → notice parts not known → known → beyond notice" (orchestrator).
- **Check:** in a new plan, when the learner has gap areas with lessons in the plan, day one's first lesson is in one of them; no lesson of an area they said they know comes before a lesson of a notice area (one whose skills have notice topics) they didn't say they know. Exam strategy the learner chose (R48) follows the notice lessons on that day. Other areas without notice topics may follow known ones.
- **Reads:** `learner.gapAreas`, `learner.knownAreas`, `after.items`.
- **Code:** `checkDayOneOpensWithGaps`.

### R23. The day before a test is a review

- **Owner's words:** "class test's last day is a full review" (round 13 brief); "free class-test last day = real review session" (round 8 decision).
- **Check:** for an exam with a date (when the plan starts before that day and it isn't past): no lesson still to do is planned ahead on the day before (once that day comes, the lessons on it are the ones earlier days left, which Today offers after the review, "if you have time"); a class test (`shortMockMinutes` set, 7 days away or less) has its mock or a review that day.
- **Reads:** `after.goal`, `after.settings`, `after.items`, `today`.

### R24. Every exam plan has mocks

- **Owner's words:** "every phase has mocks, including after the exam date" (9 Oct); D3 (10 Oct): "An exam plan with at least 3 study days before the exam has at least one plan mock. Anytime mocks are always available, so shorter windows rely on them." The lead (10 Oct): 14 days is the cut, and phases after the exam date are exempt.
- **Check:** an exam plan with at least 3 study days left before the exam (from its first day, or today once the plan has begun) has a mock before the exam, a mock it held on a day that has passed counting too; with fewer left, a mock the learner missed may leave and anytime mocks remain (ENEM seed 2060: the mock two days before the exam missed, gone the day before); each phase before the exam spanning 14 days or more has a mock inside it while it has days left (the final stretch included); a plan without a date has one once it spans 14 days. Shorter phases rely on anytime mocks, and the phase after the exam of a plan that studies everything is exempt. A phase that ended before today owes nothing more: a mock the learner didn't take there may leave, and the phase they are in has its own (ENEM's foundations mock missed in 5 missed days). From the exam's day on the check rests: no day is left before it, and a mock the learner didn't take may leave.
- **Reads:** `after.phases`, `after.items`, `after.goal`.
- **Code:** `checkMocksInEveryPhase`.

### R45. A reached challenge counts inside its day's time

- **Owner's words:** the owner (27 Oct) put challenges inside daily time, whole: "a challenge longer than the daily time makes that day as long as the challenge, shown upfront". The owner (9 Nov 2026) made phase dates estimates and Today the plan's next stretch, with nothing waiting for a challenge. The owner (9 Nov 2026) decided: "A put-off challenge goes after the lessons. If a challenge was in an earlier day's session and the learner didn't start it, the next day's lessons come first and the challenge comes after them if it fits. On a short day it alternates: a lesson day, then the challenge leads again. On longer days both still fit. No new button; the move gets no notice." The lead (9 Nov 2026): "For today, the Plan and the challenge screen use what Today shows, not a prediction of it. Every later day stays an estimate. It can be off by a day; it's shown as '~date'."
- **Check:** reached phase challenges are funded only while they fit the day, first duels before rematches and plan order within each. On an empty day, the first is always funded; only that single challenge, alone, can make an ordinary day exceed its commitment. A day already holding work admits a challenge only within its remaining time. A waiting rematch brings no reinforcement into that day. The rest walks lessons and challenges in plan order; a challenge that does not fit waits while later lessons continue. A mock-only day or a planned review day holds no phase challenge, including a day the learner moved a mock onto. The planner keeps placement, sizing and overflow as its estimate; Today's minutes do not add `checkpointOverflow`, and a real oversized challenge counts through its admitted block. When the learner's last session for the goal held a phase challenge they didn't start, that day's lessons come first and every phase challenge already reached when the day starts follows them in plan order while it fits, so two put-off challenges can't take turns keeping lessons out; a challenge they started in that session (a duel they lost) keeps its place with its reinforcement. A challenge the day's own lessons reach is the next step after those lessons in plan order, as on any day. With no lessons left, challenges lead as usual. A day with no session puts nothing off. The day keeps the order through completions: a challenge reached before the day's first lesson and added by a refill follows the day's lessons. For today, the Plan and the challenge screen read the day Today shows: its saved blocks once Start built it, else the day Today's read plans (`previewTodayBlocks`: the same `readSavedDayPlan` and day build). A phase challenge that day holds is "next session" (`nextSession`) dated today, and its screen offers Start with that day's wait for the lessons before it; any other challenge shows an estimate, never earlier than tomorrow. Later days are estimates of the room each leaves challenges (a review day, a mock-only day or a rest day holds none; first duels before rematches), so one can be off by a day.
- **Reads:** ordered plan items, saved challenge sizes, daily time, today's saved or planned blocks, the last earlier session's phase challenges and whether each was started, and rematch results.
- **Code:** `session-builder.unit.test.ts`, `session-refit.test.ts`, `put-off-challenges.test.ts`, `today-challenges.test.ts`, `challenge-timing.unit.test.ts`, `boss-delivery.unit.test.ts` and `funded-mock-session-budget.test.ts`.

### R39. Phases keep their order

- **Owner's words:** "never claim something about the plan that isn't true" (round 11); the Journey shows the phases as a path, each ending with its challenge. Found by the learner simulator (10 Oct): a career plan dated its sixth phase before the second, and an undo left a language plan's fourth phase ending before its second.
- **Check:** among the phases with dates and something still to do (an item of the phase still `todo`), each starts no earlier and ends no earlier than the one before. A phase the learner finished (every item done or tested out) may show the days it was finished on, wherever they fall.
- **Reads:** `after.phases`, `after.items`.

### R40. A phase's challenge follows finished lessons

- **Owner's words:** the Journey shows each phase "ending with its challenge". The lead (10 Oct) moved an end that preceded its core lessons, and (15 Oct) placed an exam window's challenge after that window's teaching. The owner (30 Oct 2026) kept an exam's time-boxed windows independent of the graph's phases. The owner's decision (9 Nov 2026) supersedes calendar admission and keeping an end ahead of its lessons: "A challenge only tests lessons you've already finished, and nothing waits for it".
- **Check:** a phase challenge (`boss`, `todo`) is reached when no lesson or chapter still `todo` precedes it in plan position. A day may place those lessons ahead of it, but its Start waits until they finish. Earlier challenges never hold it or later lessons; the final challenge follows the same rule. The saved day is the Plan's estimate, not admission. Question selection (`getBossSkillIds`) uses skills whose entire core precedes the challenge in plan position: its own phase's finished skills, then finished skills no earlier challenge asked, then every finished skill. Merely begun skills never qualify; a phase with no finished skill has no challenge and is not said to have lost one for time. Skipped and tested-out work is not teaching; done teaching counts. A core uses the plan's saved lesson count (`plannedLessons`, else `lessons`) and `getCoreLessons`; a joined stand-in must finish before its challenge can start. For a pre-exam window, core sizing ignores dated teaching after the exam but retains undated teaching and lessons between the challenge and the exam. That choice belongs to the window, so moving the challenge's estimate past the exam cannot change its core. Written challenges exclude listening-only skills when written skills are available; an all-listening challenge uses recordings.
- **Reads:** plan items in position order, saved skill counts, exam windows, listening skills, today's admitted blocks.

### R41. A landing moves only what it touches

- **Owner's words:** "plans adapt to progress but never change without progress or a learner action" (7 Oct); round 9 R9-TODAY "system refreshes never remove/reorder blocks (append landed lessons at end within time)". The lead (10 Oct): a landing or an answer moves only the items it touches, beyond the day's carry.
- **Check:** when the Library's lessons land in a run of their own (`outlinesLanded`), each landed skill's lessons take its stand-in's place: no lesson of another skill that was due after the stand-in's first day now comes before them (a lesson that no longer fits that day may start the next, IELTS seed 1). Every item of a skill whose lessons didn't land, and every item of no skill (a challenge, a mock), stays in the plan with its status, and none comes in (a landing never swaps topics); what is due before the first day a landed skill holds keeps its day. What comes after may move to fit lessons that take more or less time than their stand-in held, into a later phase's time too where a kept end holds (career seed 3: day one's landing moved 146 later items 1 to 5 days later, nothing lost). A practice day, a mock or a weekly challenge there is known by its date (`getRuleItemKey`), so it may move or give way (IELTS seed 2: the landed lessons took the review day after the plan's last lesson); R24 still holds the plan's mocks. A plan teaches a title once (`withoutRepeatedTitles`), so another skill's lesson whose title a landed lesson now holds leaves with it (career seed 1163: a lesson of user needs left once the problem-definition skill landed one with its title). Landed lessons that hold more than their stand-in did need time: in a plan without room, as many other lessons still to do may leave for it (R11 judges which, R5 that the change names their topics), but no more, and none comes in (career seed 1180: a 4-lesson stand-in landed as 7). Landed skills are the ones the plan held a stand-in for whose written lessons it now holds. Items matched by `getRuleItemKey`; details count `moved`, `lost`, `added` and the landed skills that start `late`. Today's session is R7's too. A landing in the day's first run settles the days before it (a `newDay`) and isn't judged here, nor yet a run an answer starts (10 Oct: OAB seed 2003 and Câmara seed 2001 swapped topics and moved landed lessons days away).
- **Reads:** `before.items`, `after.items`, `event`.

## F. What the learner is told

### R25. What the plan says it covers is true

- **Owner's words:** "never claim something about the plan that isn't true" (round 11); pass 9 showed "you can study every topic" next to "2 of 202 don't fit" (in Portuguese).
- **Check:** a syllabus topic shown as to study (or in progress) has a lesson still to do on a skill that teaches it; one in progress whose rest is out for time (its lessons set aside after missed days, `notPlannedReason` `time`) has none still to do; one shown out of the plan has none still to do or done; `feasibility.coreFits` never stands next to topics out for time; `fits` implies `coreFits`. `fits`, `coreFits` and the `everything` suggestion count only the areas the learner kept, so a sentence built on them that reads as the whole goal ("ready for your exam", "covers everything", the buddy's "every topic") says "everything in your plan" while an area is out by choice (`view.areas[].skipped`). The planner ranks topics by how often the exam asks them only within each area (`weighGraphByTopicFrequency`, `rankShortAreas`), so no sentence says the most-asked topics come first across the exam. Held by the clients' copy and the tutor's prompt, not by a checker.
- **Reads:** `syllabus`, `view.feasibility`, `view.areas`, `after`.

### R26. Cap the study time suggestion and prioritize what matters

- **Owner's words:** "No goal should suggest more than 4 hours a day" and "They can pick more than 4 hours, but not more than 8 hours a day" (22 Nov).
- **Check:** the planner can still search for a fitting time across the whole day. The `suggested` time is the fitting time when it is at most 4 hours (`everything`). Otherwise it is 4 hours or the shorter time that fits as much as any time can (`focus`). Learners can choose up to 8 hours and see the suggestion without coverage shares.
- **Reads:** `timeToCover`, `view.feasibility`, `view.schedule.dailyMinutes`.

### R27. No em dashes

- **Owner's words:** user-facing copy has "no em dashes"; a quoted source keeps its own punctuation (orchestrator, round 11).
- **Check:** no shown text that isn't `quoted` contains an em dash (U+2014).

### R28. Never promise a pass, score or job

- **Owner's words:** "Never promise a pass, score or job" (redesign decisions).
- **Check:** no shown text that isn't `quoted` matches the plain promise wordings in Portuguese and English ("you'll pass", "guaranteed approval", "guaranteed … job"). A heuristic, not a proof.

## G. Shared content

### R29. Deleting an account keeps shared content

- **Owner's words:** "no shared/reusable content should be removed if a user is deleted. only their personal/private data should be removed" (9 Oct).
- **Check:** after `accountDeleted`, every shared row of `sharedContent.before` is in `after`.

### R30. Shared prompts never carry the learner's own words

- **Owner's words:** "just don't pass personal data to shared lessons prompts, only to personalized ones. this is probably valid for all shared content" (8 Oct).
- **Check:** no input of a `shared` generation contains one of `learner.personalTexts` of 4 characters or more (case and accents ignored). The caller picks the texts (the goal as typed, the name, the city, a free answer).

### R31. A prompt change never rewrites shared content

- **Owner's words:** "i don't think we should rewrite existing content on prompt changes at all. that's unnecessary costs. if we do decide to reset existing content we can do it manually" (9 Oct).
- **Check:** in a `promptChanged` step (a learner whose content the Library holds, replayed on a new prompt version), every shared row keeps its version and no shared generation starts.

## H. Readiness

### R34. Readiness counts only what the learner showed

- **Owner's words:** "Readiness must be strictly honest, including hard topics" (7 Oct); "coverage never counts test answers" (round 10); D10 (10 Oct): give the checks the preparation view.
- **Check:** preparation's coverage counts no more skills as studied than those with an answer in their lessons, a lesson the learner finished (the plan's skill it counts for: a lesson's answers land on finer skills of its own, or on none when a step names no skill and the lesson teaches several) or a right answer in practice (a session, a review, a mock).
- **Reads:** `preparation.components.coverage.studiedSkills`, `answers`, `finishedLessons`, `after.graph`.

### R35. Readiness never says more than the evidence

- **Owner's words:** as R34; "Solid", never "ready", and not before a test in real conditions (round 7 readiness rule).
- **Check:** preparation's value is never above its coverage, and reaches Solid (0.75) only after a test in real conditions (a mock, a full review, a weekly challenge).
- **Reads:** `preparation.value`, `.components`.

### R36. An estimated score needs enough mocks

- **Owner's words:** "estimated score only as a range after a mock exam" (redesign decisions); pass 9: one 8-question ethics mock read as "68% to 100%".
- **Check:** an estimated score shows only as a range (low below high), when the latest three mocks hold at least 30 questions between them and not every one of them sat a single subject.
- **Reads:** `preparation.estimatedScore`, `preparation.mocks`.

## Decided and still open

The owner's decisions of 10 Oct, D1 to D11, are in the rules above: D1 makes R18 checkable, D2 and D9 are R17 (and R11, R14 through "out by choice"), D3 is R24, D4 (card end dates are estimates, said "around") needs no check, D5 is R2, D6 is R4, D7 is R33, D8 and D11 are R5, D10 is R34 to R36. The lead's answers of 10 Oct: D9 covers the stated level (except an exam's listening basics at a stated intermediate or advanced level, or with listening ticked as known, which onboarding passes over as too basic), and R24's cut is 14 days with after-exam phases exempt. The owner (20 Nov 2026) made a notice's content follow by itself (R47), which ended the lead's rule that a new edition reopens a declined notice change. RULES 4: an area the learner said is too basic works like "Skip": its basics are out by choice (R11, R13, R14), never known (R17), still to confirm, so practice asks them (R18) and a miss brings their lessons back, named (R19). R3 checks that the change's card names what leaves.

Still open:

- **Lessons left out by band.** Plan items don't say a lesson's band, so no rule checks a skill's easier-band lessons: kept on the stated level (D9, `keepLevelBands`), left with "too basic" for a skill the plan keeps teaching at a higher band (`keepPastBasicsBands`), or back after a miss there. Placement's side of D9 is R17; the planner's side has no check here.

## Not checkable by code

- The buddy's statements agree with the app (pass 10: "no fixed count" for ethics vs the app's 8 questions): needs reading the answer's meaning.
- Lesson quality: pictures that teach, native visuals where they help, "Spot the AI's mistake" only in work courses, activity variety. These belong to evals.
- Plus features shown locked, never hidden, and copy tone: screen and E2E checks.
- Today's count matching the session's rows: needs the built session in the step.

### R46. A plan's first open day gives all its time to lessons

- **Owner's words:** every ordinary day fills the learner's time; on a new plan there is nothing learned to practice yet.
- **Check:** on plan creation, the original first open day reserves no practice share in lesson allocations, for dated and undated exams and other goals. Closed days, fixed events and the final stretch keep their rules. An after-exam continuation does not become a new first day.
- **Code:** `checkDayOneLessonShare` (day-rules.ts).

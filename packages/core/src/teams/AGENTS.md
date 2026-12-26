# Zoonk for Teams

A company here is an `Organization` of kind `teams`, of its own even when the same company has a public page. One question judges every change: can the company ever learn something about somebody that [what-company-sees.ts](what-company-sees.ts) doesn't promise?

## Two kinds of table

The company's ([teams.ts](../../../db/src/tables/teams.ts)) and the person's own ([practice.ts](../../../db/src/tables/practice.ts)). No relation joins them, and the company's has none to an account, so no `with` leads from one to the other. Ids across that line are plain ones, checked when they're written.

- **A new column** goes in the table with what it means, and in [columns.ts](_test-utils/columns.ts) with the line of the promise it shows. It doesn't compile before that.
- **`TeamsWork` holds days, never instants,** and nothing that says how it went beyond "passed" or "not yet". Which lesson, how many tries and how long are on `TeamsOwnPart`.
- **What somebody types at work is kept in their own tables alone,** never in one that core shares between people, such as `shared_grades`. Pass `staysPrivate` to what grades it. Before using a core function that saves for whoever asks next, check it saves nothing of theirs.
- The database refuses a public row in a company of this kind, a change to a proof or to the history, and a proof deleted before its day.

## Doors

Nothing else opens these tables, and lint says so.

| Door        | Who gets it                            | What it adds                                                                                                    |
| ----------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `companyDb` | A capability of the company's, as `db` | The company, on every read and write, and the people this person reaches: everybody, their own teams, or nobody |
| `ownDb`     | A capability of the person's, as `db`  | The company, the account and their person. It reads columns alone, so nothing leads to a colleague              |
| `systemDb`  | The files `.oxlintrc.json` names       | The company. It joins both kinds: what finishes a work, what gives one, sweeps                                  |

A door has `query`, `$count`, `insert`, `update`, `delete` and a `$groups` of its own, for a count, a latest day or a sum by some columns. It puts its filter on each before yours, and refuses what it can't put one on: raw SQL and `extras` in a read, an upsert, a table that isn't its own. In a file named in `.oxlintrc.json`, raw SQL and a plain `tx` get no filter, so the company goes in every condition by hand. It also ends every list on the table's key, one you don't sort and one a relation brings included, so sort only by what its reader looks for. Beside the doors (lessons, documents, bills) you end it yourself, and lint says so.

## Declaring a capability

Everything a page, a file, an email or the company's AI shows comes from one declaration, an exported constant that the tests find by themselves. [list-people.ts](people/list-people.ts) and [change-role.ts](people/change-role.ts) are the ones to copy.

- **`needs`** is the least role: `leads` (a team, or runs the company), `writes`, `runs`, `owns`. `works` is anybody there, for what only the capability can say who it's about, such as whoever keeps a course right.
- **`reach`** is `people` for whatever reads or changes a record, which arrives already cut to whoever this person reaches, or `company` for the rest. Whoever writes courses reaches nobody, so `writes` with `people` doesn't compile. From a table of the company's, a person is their `id` and `name`.
- **`tool`** is whether the company's own AI may use it. A name goes to one only when `actor.seesNames`.
- **`input`** is a schema, and reaches it without U+0000, which PostgreSQL refuses. Text that comes in another way, such as opening a company, drops it with `dropNullCharacters`.
- **`output`** is a schema, and what it doesn't declare is dropped.
- **A change returns `before` and `after`,** and the runner writes the history. The company reads both, so nothing of somebody's own goes there. `refuse("reason")` and `notThere()` save nothing. `isRepeat: true` is for what somebody else's press did already: whoever asks hears it's done, and the history isn't told twice. `tx` is there for core's functions that need the same transaction, such as `placeHolds`.
- **What a change is about is found with its checks:** [lockKeptCourse or lockKeptTraining](trainings/lock-training.ts) for a course, locked and not put away, and [findToChange](people/_utils/find-to-change.ts) for somebody's place, where an owner's is an owner's to change.
- **The person's own** (`defineOwnRead`, `defineOwnChange`) needs no role, is never a tool and writes no history.

**Who may do what never changes under a change.** The runner holds the company before it reads who asks: with every other change for most, so they never wait for each other, and alone for one that declares `changesPeople: true`, which settles it first: whoever's last day passed is out, and it has an owner or closes. Declare it when yours opens or ends a stay, or changes a role or who leads a team: roles, teams' people, taking out and bringing back, answers to who asked to join, a list and its undo. What the person changes of their own holds only their stay, so no lesson waits for the company. Outside the runner, `openStay` and `endStay` take the lock themselves, so call them before another lock. The order is the company, what's given, its people (`lockPeople`), what they have, the bill: two writes that take it another way each wait for the other.

In a page, export a function of your own with `"use cache: private"` and plain values that calls `askTeams` or `askOwn`; in an action, `changeTeams` or `changeOwn`. A lesson being played saves with `runOwnCapability`, which leaves the pages alone.

## Giving and finishing

Two functions decide what's on somebody's list, and nothing else writes a `TeamsWork`.

- **`giveMissing(tx, { now, organizationId, personIds })`** makes a list what it should be today: what reaches them, less what they have. Call it after anything that changes who gets what (an assignment made, changed or stopped, somebody in or out of a team), with the people it touches, from `findReachedPeople` when it's an assignment. Read them **before** you stop one. Up to `GIVE_LOT` people a write; more go in lots, from a workflow. It returns the new works, for whoever writes to those people. Whoever is away gets nothing new before they're back, and what they have still changes or goes.
- **A new day or taking something back** says who it's for: `changeDay` and `stopGiving` are for everybody who has it, `changeTheirDay` and `takeBack` for one person. What a first month gives is changed in that month, and what everybody has only by whoever runs the company.
- **`finishWork(tx, { facts, now, organizationId, workId })`** is the only writer of "done". Say what your part says in `facts` ([work-facts.ts](work/work-facts.ts)), or nothing when a lesson ended on its own `TeamsOwnPart`, and it answers `done` or what it still waits for. A new kind of part is a fact and a need in [list-needs.ts](work/_utils/list-needs.ts). `startWork` fixes the version and the language first, and the version is the one of the lessons they really take.
- **A course that opens with a practice is done when the practice is,** however it went. Waiting for the lessons somebody missed would show the company who did well. Those lessons are next for that person and the rest show as known, which is read from their own practice and never written on a work. A test at its end is still everybody's to pass, so it tells nobody how the practice went. Two things don't get this: a law's course, which is all of its lessons, and practice with a colleague, which keeps no words.
- **A course that gains a part asks it of whoever hasn't finished:** a practice and a signature at once, a test only of whoever hasn't begun. After taking a part out, call `finishWhoWaited`.
- **A document to sign can stand alone:** a training with a policy and no editions. What people sign is a copy of its words that day, so a change to the file changes nothing until somebody puts the new words there.
- **The next round of a course done here** comes at the sooner of its certificate's end and what the company picked, and one given once comes back when its certificate ends. A certificate from somewhere else is good until the day it says.
- **Locks are taken in one order:** the company, a person, their work, a lesson's version (`pinLessons`), somebody's part of that lesson, and the bill last. Two writes that take two of them the other way around wait for each other.
- **A stay opens and ends** only through `openStay` and `endStay` ([stays.ts](people/stays.ts)), which give, take back and hand over what they have to.
- **An invitation is a yes.** Whoever uses one with an account that asked to join, or was let in already, had two entries, and `joinEntries` ([join-entries.ts](joining/_utils/join-entries.ts)) makes them one: what either was given, the higher role, and each day of the month that's going on once. Nothing else joins two rows. The person's own press does it, or the company's own word that both are one person.
- **An email on the list is a yes.** Whoever proved it is let in by their press, by a link, their work's domain or no link at all ([enter-listed.ts](joining/enter-listed.ts)), so no page tells them to ask.
- **Whoever comes by a link may be on the list already.** The company is asked where it lets them in, and on its page of people when nobody said ([same-people.ts](people/same-people.ts)). Whoever is offered comes from the names alone ([same-entry.ts](joining/_utils/same-entry.ts)), never from an account's email, which would tell the company whose it is. Two of one name stay two once somebody says so (`apartFrom`), and an account never gets a role from the list that whoever says yes couldn't give.
- **Whoever joins again is a new row with the same account,** and what they finished before still counts: anything that asks whether somebody has to do something asks `findEarlier` ([earlier-rows.ts](access/earlier-rows.ts)), and a change to a record counts again for every row they have had ([every-row.ts](people/_utils/every-row.ts)). Whoever leads them reaches only those certificates, and a change to somebody's work asks that they're there (`person: { leftOn: { isNull: true } }`), so nobody signs for their own old row.
- **A day that passed counts the moment it passes,** by the company's calendar, whether or not our job acted on it. So who's there is `leftOn: { isNull: true }` in a door's read or in our own `matching` ([matching.ts](access/matching.ts)), which both add today's date to it ([still-here.ts](access/still-here.ts)), never a `leftOn` read and looked at in code. Whoever changes who's there settles the company first (`settle` in [keep-owned.ts](people/keep-owned.ts)), which writes it. `passed-days.test.ts` asks every read before and after our job.
- **A message waits for work hours unless somebody is stopped until it comes** (`AT_ANY_HOUR` in [owe-message.ts](messages/owe-message.ts)). Whoever asks to join is told of at once, and whoever asks within the hour after goes in one more message ([tell-who-answers.ts](joining/_utils/tell-who-answers.ts)). A page says somebody was told only once the message left. Wherever something is sent, `findWhoHears` ([who-hears.ts](messages/who-hears.ts)) says who can get it, by name who has no email or account, and when it leaves by the company's clock: never by the person's, which would tell the company where they are.
- **What somebody set ahead is undone only by somebody,** never by another day arriving: starting keeps a last day, and coming back or undoing a list brings back the one they had, unless somebody decided since. The one exception is being handed the company, which takes a last day off, and they're told ([set-ahead.test.ts](people/set-ahead.test.ts)).
- **What a new day brings** (last days, leaves that end, next year's round, reminders) is [company-day.ts](today/company-day.ts), which the API runs before work in each company, by its own clock. Something else that waits for a day joins it, and says whether a closed company needs it too: forgetting who left does, and so do the proofs no law may still ask for ([forget-proofs.ts](proof/forget-proofs.ts)).
- **Somebody's own clock is where they last saved something from** ([follow-time-zone.ts](people/_utils/follow-time-zone.ts)), or their company's. It says when we write to them and what today is on their own pages. A record goes by the company's day, since what a browser says can't date a certificate. The company never sees it.

## A list somebody brings

- **Any sheet an office keeps is read as it is** ([cut-header.ts](joining/list/cut-header.ts), [find-trainings.ts](proof/past/find-trainings.ts)): titles and the names of columns are nobody, a column with days or ticks under its name is a training by that name, and a sheet can be turned on its side or be one of several. A sheet it reads wrong joins the ones in [sheets.unit.test.ts](proof/past/sheets.unit.test.ts) first.
- **Code never guesses a day.** A tick, or "March 4", says somebody took it and asks which day. "No", "pending" and a dash say they didn't.
- **Nothing on it is dropped without a word:** what wasn't used is named on the page, and each person, training and new team can be taken out before it's added.
- **A new language for the empty field's example** joins the tests that read each one (`list.unit.test.ts`, `sheets.unit.test.ts`).

## Somebody new

- **What somebody has left is what their own page lists,** wherever it's counted: the talks and tasks of a first month aren't in it (`isOnMonthAlone`), and a course's conversation is.
- **A first month (`TeamsPath`) is rows, and giving it makes one ordinary assignment for each.** Each row keeps which assignments give it ([path-contract.ts](path/path-contract.ts)), so its day is the row's, never `dueOn` or `dueInDays` on the assignment.
- **Its days are days of work, from each person's first one** ([month-days.ts](path/_utils/month-days.ts)), and move by the days of work somebody missed. Whoever was there before it was given never gets it, unless they change teams ([month-start.ts](path/_utils/month-start.ts)).
- **What a month gave is its first round** ([in-a-month.ts](path/_utils/in-a-month.ts)). A law's course in it comes back later like any other, in no month, so whatever reads a month asks for that round alone.
- **"Their lead" and "their buddy" are worked out when they're read** ([find-who.ts](path/_utils/find-who.ts)), so a new lead has them the same day. Never save whom that was.
- **Whether somebody is ready is a person's yes.** "Not yet" is kept nowhere: the question comes back a week later.

## Making a course

- **Its brief says what it came from** ([brief.ts](trainings/brief.ts)): the words somebody typed, the documents they picked and the answers they gave. Nothing else of the company's is read for it. With no document, its lessons stand on the laws and guidelines of the country the company works in, which `setCourseCountry` puts on the course, and its page names them or says it had no official text, which also covers a law whose site refused us.
- **A rule is the document's own words** (`TeamsPoint`). `read-document-points` lists them and `place-document-points` looks for each in the lessons, but code has the last word: words no page holds are dropped, and a rule counts as taught only when the lesson's words and the rule's numbers are really there. Both run on policies with rules taken out on purpose, in the evals.
- **Nobody gets a course before a person said yes** (`approveTraining`), and [whats-left.ts](trainings/whats-left.ts) is the only list of what stands between: lessons unwritten or unopened, rules neither taught nor left out by name, questions with no answer. A new reason joins it there, for a page and an AI alike.
- **A test is a lesson of its own at the end** ([course-test.ts](trainings/course-test.ts)), known by its key and never by its place. Code plans its ten questions, one rule each, and the lesson writer writes them from the lessons' text. A question about a rule doesn't teach it, so whatever looks for rules leaves the test out. In a course people take, it waits in no chapter until somebody read it.
- **Whatever writes for a company gets its words** (`readHouseWords`): the ones it uses and the ones it avoids.
- **Another language goes out by itself** once it says every rule the first one says. Until then, people who read it get the first one.
- **A course from zoonk.com's catalog opens before it's whole,** and no other does: a law's course and one a company approves start only when every lesson is there. It opens with its first lessons (`listFirstLessons`), whoever was given it gets it then, and the others are written a few ahead of whoever gets there ([write-ahead.ts](lessons/write-ahead.ts)). Its list is fixed when somebody begins. A lesson with no version yet gets one the day they open it, which never changes under them, and "done" is still every lesson. The company reads only which ones couldn't be written (`asTheyGo`), since a written one would tell how far somebody is.
- **What an AI asks for is a proposal** ([proposals/](proposals/propose.ts)): it changes nothing until somebody opened every part and approved with their own passkey. A new thing an AI may ask for is a part in `apply-part.ts`, never a tool that writes.
- **"This isn't how we do it" goes to one person,** whoever keeps the course right, and only they can read it. The name goes with it only when it was left on.

## Before an account

[try/](try/run-visitor.ts) is all a visitor may do. Their practice is an ordinary run in our own company, `VISITOR_PLACE` in place of an address, for a guest account that a cookie of its own names.

- **Code reads the sentence first** (`match-need.ts`), and only when it's sure. `decideNeed` asks a model for the rest, at a press.
- **What a law's course is about is said in people's words** in [law-words.ts](library/law-words.ts), in every language its card has. The public page, the first day, New course, Zoonk's courses and the search all ask it, so a word missing there is missing everywhere, and a new card needs its words (the test walks them all). What a place's own law calls something else is found too (`listNearSubjects`). A law without a course of ours is found and marked, and never opens by itself. Whoever may not add one only hears of those on the list.
- **What costs us is claimed before the work** ([visitor-budget.ts](try/visitor-budget.ts)), from a small day of its own that takes nothing from zoonk.com's visitors or a company page's. Once it's used up something still opens, and nobody reads about a budget.
- **A visitor opens only our lessons on laws and zoonk.com's public ones** (`try-lesson.ts`), and code alone checks an answer.

## Tests every capability joins

Add its case to [capability-cases.ts](_test-utils/capability-cases.ts), or [own-cases.ts](_test-utils/own-cases.ts) for something of a person’s own, with who may written by hand, or the permission test fails. That test also reads every answer for what's hidden in [secrets.ts](_test-utils/secrets.ts): a new kind of thing kept of somebody goes there, with who may hear it. What your screens keep of somebody goes in [two-ninas.ts](_test-utils/two-ninas.ts), the good and the bad: the leak test plays the same course as a perfect Nina and as an awful one, and everything the company gets has to be the same, word for word. What's said of a team comes from [same-without-anyone.ts](work/same-without-anyone.ts), which keeps only what no single person changed.

That only proves who is let in. Each operation also has to work once for somebody who may, or a door that's shut for everybody passes: a change has to leave something different in the company's rows, and a read has to fill every field it has. When the permission test's case is refused or does nothing, make what it needs in [tries](_test-utils/tries/tries.ts); when a read has a field nobody filled, put something there in the fuller company of [full](_test-utils/full/full-reads.ts), or name it in [never-filled.ts](_test-utils/full/never-filled.ts) with why it can't be.

A change also needs its words on the company's history page: its name in [history-kinds.ts](settings/history-kinds.ts) and what it says in `apps/teams/src/lib/history/`, short and in the company's words ("gave Refunds after 30 days to Support"). A step on the way to a change with its own line goes in `SILENT_KINDS` ([settings.test.ts](settings/settings.test.ts)) instead.

## What a law asks

- **Everything comes from the law's card** (`src/requirements/cards`), and each line names the official text and article behind it. A lesson names the pages its own words stand on in `from`. All of them are read again every week ([law-pages.ts](../requirements/pages/law-pages.ts)): a difference waits for our staff in Admin and changes nothing by itself. A site that wants a person is never read as a law's text, changed or not.
- **Never say or hint that a company meets a law.** Not in a word, a mark or a number: a percentage is of the training on that page, since there may be more to a law than what a company set up.
- **A size nobody typed is at least how many we count** ([law-facts.ts](required/law-facts.ts)). Past where a law starts, it's asked for. Before that nobody knows, so we ask how many they are and keep every proof. Settings show the count.
- **Who gets a law's course is picked first,** and what the company still says of its own is asked right after, one question at a time with how many are left.
- **Our course is offered only where its lessons fill the hours the law sets there** ([course-hours.ts](../requirements/course-hours.ts)): by country, state and city, for anybody the company has. Elsewhere it sees what the law asks and records who took it, and nobody opens lessons that wouldn't count. A course says its real length, 3 minutes a lesson.
- **A course for another place is never the company's answer.** Its state is asked for before anything that depends on it. A law's course nobody was given moves with the company ([pick-laws-again.ts](required/pick-laws-again.ts)). One somebody has stays, and its page says which one the law asks for here ([see-law.ts](required/see-law.ts)).
- **A law whose course we're still writing** (`soon`), or have none for (`noCourse`), goes on the list and is recorded by hand like one taught elsewhere, and is given once its lessons are there. Whatever offers something to give asks `getWayHere` first.
- **A record kept by its own name** ([loose-records.ts](proof/loose-records.ts)) has no training. It's on Required, on the person's page and in the proof, and counts for a law's course only when somebody says so, since a name that sounds alike proves nothing.
- **A company follows our course until it presses "Change it"** ([change-law-course.ts](required/change-law-course.ts)). Then the copy is its own, what we change later isn't in it, and each line the law asks opens again when somebody changes the lesson that taught it. Whoever began ours finishes ours.
- **A course leaves the list one way**, whoever takes it off and from wherever ([put-away.ts](trainings/put-away.ts)): the menu, the shared editor, an AI. One a law asks for stays until the company says that law isn't about it.
- **What isn't known never deletes a proof.** Its `keepUntil` is what we knew the day it was made, so the law's card is asked again first, and only what the company said rules a law out (`mayHoldFor`): a city left empty may be the one that asks for five years.
- **A file goes after the write that forgets it, never inside it:** the write could still fail, and nothing brings a file back. The write owes it as `removeFiles`, or lists it in `filesToRemove` on the company's own morning, where nobody asked, and both try again until it's gone.
- **A proof is never changed.** What was wrong in one is a new row that says why. What the software measured (the time, the version, the mark, the signature) is nobody's to correct, and what nobody measured says nothing.
- **What's left for somebody is said only as [whats-left.ts](required/_utils/whats-left.ts) says it:** a signature, or, for whoever was taught in a room, what a class leaves of that course on a screen, the same for everybody. Never the test: that would tell the company they did every lesson.
- **A class in a room is recorded only where it gives something** ([takes-class.ts](required/_utils/takes-class.ts)), which the page and the change both ask.
- **It's done the day its last part happened,** never the day somebody wrote it down or sent the sheet (`findLastDay`). What's printed, how long it's good and kept, and the next round all count from there. A signature on a screen keeps the company's day with its instant. One on paper has no day, since nobody says it: only the day its photo came, under that name.
- **How somebody was logged in comes from the session that did that part,** written on it as it ends: a lesson, a practice, a signature on a screen (`actor.signedInWith`). The record takes the last of them ([find-sign-in.ts](work/_utils/find-sign-in.ts)). Never look for it by account: whoever records a class, and a job that finishes something later, have nothing to add. Not known is null, and shows nothing.
- **A certificate from another school, or a list from before Zoonk, has no code of ours,** since we can't vouch for it.

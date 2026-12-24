# Zoonk for Schools

The country is data. Its rules are one file in `places/files` and its official curriculum is rows, so no other code names a country or asks which one a school is in. Read [adding a country](../../../../.agents/guides/adding-a-country.md) before changing either.

## A school's records

One question judges every change here: can one school's child ever show up anywhere else? The database answers it first. The ordinary connection has no right on a school's tables, so a query outside a capability is refused, and inside one it sees only the schools it named.

**Every read and change a person makes is declared once,** with `defineSchoolRead`, `defineSchoolChange` or `defineSchoolList` ([define-school-capability.ts](access/define-school-capability.ts)), and joins [capabilities.ts](capabilities.ts). Screens, the API, the phone apps and the permission test all use that. [school-look.ts](schools/school-look.ts) is the pattern to copy.

- **Say what it's about in `target`,** from the input alone. The runner finds it, narrows the transaction to its school, checks the person's role today and answers "not found" the same for what isn't there and what isn't theirs. A new kind of target is one more finder in [targets.ts](access/targets.ts).
- **Never write or filter `schoolId`.** The database fills and holds it.
- **A list gets `reach` and no database:** each table there is already cut to what this person may see, before paging or counting. An `include` can still widen it, so select only what the list shows.
- **`audiences` is the staff unless you say otherwise.** Naming `student` or `family` opens it to them for themselves or their child, and for their own class when it's about a class: what leaves must then hold no other child.
- **`output` is a `z.object`,** which drops what you didn't declare. A test's key never leaves by accident.
- **`load` reads what isn't the school's** (a lesson, a skill, a course) before the transaction, which has one connection. Nobody has been checked yet, so it reads only what anyone may, and `run` makes sure it belongs to the target. What it found never comes back through `input`.
- **A change returns `before` and `after`,** and the runner writes the history, the receipt and the cleared reads. `alsoChanges` names other areas whose pages show it. `refuse("reason")` saves nothing and tells the screen why.
- **Never catch a duplicate.** A failed query ends the transaction, and it then refuses to commit. `createMany` with `skipDuplicates`, then read.
- **A closed year never changes.** The runner refuses every change about one of its classes, whatever the area. What may still be put right says `inClosedYear`. A change about the year itself takes it with `holdUnclosedYear` ([saved-year.ts](years/saved-year.ts)), which also keeps two people's changes to its rules apart.
- **An enrollment that ends only because its year did** has `whyEnded: YEAR_ENDED`. `openOn` still counts it until the year is closed, for 90 days at most, and counts next year's from the day that year opens (a draft's places already have a last day, since a person has one open place), so the holidays between them put nobody out. Count a class's students with `inClassOn`. A place is a stretch of days, planned ones too: `holdPlaces` and `endPlaces` ([enroll.ts](people/enroll.ts)) end every one that goes past a day, `restoreEnd` puts one back, and a last day still counts.
- **Private areas** (care, custody, health) are opened with `openSchoolRecord`, from an action the person took. Every opening is in the history, so a page fetched ahead can't be one.
- **Who asked for a person** (the `asks` area) is seen only by the people the school named in `settings.helpers`, through a role nobody can be given. No other role has the area, a student's own ask writes no history, and no message names the student. Never show, count or log that it happened anywhere else ([asks.ts](safety/asks.ts)).
- **What everyone with a child must know** (`PersonNote.isAlert`) is read with their name in `people`, by any of the staff who have them, with no second step ([health-notes.ts](people/health-notes.ts)). `reach.personNote` shows a note only in its own area, and alerts in the others.
- **Sealed words** (`seal`, `unseal`) stay sealed in `before`, `after` and logs.
- **`fromQueue`** lets a phone send a change late. After its person left, it waits for the office.

- **`complete` adds what's everyone's,** such as a course's title or a skill's name, after the transaction: `run` leaves its place empty. A name a page adds by itself never reaches a phone.
- **`starts` begins what the change just owed,** once it's saved, such as sending a message now instead of at the next minute's check. Never start it from an action or a route.
- **`whenChanged` names the read that shows what's there now,** for a change refused because somebody else was first.

**In a page,** export a function of its own with `"use cache: private"` and plain values, which calls `askSchool` ([get-school-look.ts](schools/get-school-look.ts)). It tags itself, and a change clears it. In an action, call `changeSchool`, with the device's own `key` when it may be sent twice.

**In an action that only asks,** such as what a change would do, `askSchoolNow` reads once and keeps nothing.

**Work for later** is owed in the change's own transaction with `oweSchoolWork`, found by `takeDueSchoolWork` and ended by `finishSchoolWork` ([school-due.ts](due/school-due.ts)). A new kind joins its type there with the sweep that takes it, or it stays owed for good.

**What opens is never stored.** A class's code, a card, a child's pictures and an invitation are worked out from their row's id with our own secret ([derive-key.ts](keys/derive-key.ts)), so a card prints again as it was and the row has only what finds it. A child's key is held while it's compared, and its wrong tries count for the whole school day, whoever gets in between them ([sign-in-student.ts](keys/sign-in-student.ts)). It opens only while its own enrollment is open, in a year nobody closed (`letsInOn`): moving class, leaving and closing the year end it at the door and for whoever is already in. An invitation opens the very roles it was made for, so someone given another needs a new one. Whoever is already in the school under another record can't take it, unless the school wrote their own address on it: with it would go somebody's children.

**Nobody gives what they don't have,** and somebody who signs in can always change roles ([role-rules.ts](roles/role-rules.ts)). A change to `settings.roles` or to who has a role takes `holdRoles` first.

**The history shows what reads by itself.** A name, a mark or a word in `before` and `after` is shown as it changed, and a private area only says it was opened. Name your capability in `use-history-words.ts` in the schools app, or its row says only which part of the records it was.

**What somebody types in the box on every page** is matched by our own code, never a model ([ask/](ask)): people by `findPeople`, topics by `findTopics`, and classes, days and pages by the words people use for them. A row only opens a page with what was said filled in. It never sends, prints or changes anything, and a page is offered only where its own read would answer (`getMyClassAreas`).

**What needs a second step** answers `secondStepNeeded`, and the app's `useSecondStep` asks and sends it again. `recordSecondStep` is only for tests and [pass-second-step.ts](access/pass-second-step.ts).

**A child's or a family's session** is made by `startStudentSession` or `startFamilySession` once their key or code was checked, and is read with every request. A message's link makes none: it opens that message alone (`askByLink`, `changeByLink` in [run-by-link.ts](access/run-by-link.ts)). Taking out the contact ends it, and so does whatever ends the key that opened it. A key that's lost or replaced goes through `stopKeys`, which deletes its sessions in the same change. One stopped for wrong tries keeps them, so nobody's guesses put a child out of a lesson. Nothing outside `schools` reads one, and a request that carries an adult's too is nobody's.

**What a screen may offer** comes from `may("change", "notes")` in `run`, the same check a change makes, so nobody sees a button that would be refused. A list for one person in every school gets `personIds`, who they are at each.

**A school's day** is its own clock's (`getSchoolDay`), and a class meets by the year's cycle (`day/class-meets.ts`), never by a weekday read in code. An attendance nobody confirmed is no row: say "not taken", never "all here".

**A phone app asks for all of this by name** through one route of the API, and its contract is made from this list ([the schools' API](../../../../.agents/guides/schools-api.md)). `notOnPhone` leaves one out and says why. The route then refuses it, so anything whose input only our server may write, such as a stored file's path or a plan a model wrote, is a `step`. What's made of several capabilities, or happens before anybody is signed in, is a task ([define-school-task.ts](phone/define-school-task.ts)), and the web's action or page calls the same function.

**With no person behind it** (a workflow's step, a sweep), `workInSchool(schoolId, …)`.

**Give each capability its case** in [capability-cases.ts](_test-utils/capability-cases.ts): who can, written by hand and never worked out from the roles. Without one, the permission test fails. `makeSchoolWorld` has two schools of one town, a stranger's, a practice space, and a person of every kind. The test also reads every answer and fails when it names a child that person has nothing to do with ([find-outsider.ts](_test-utils/find-outsider.ts)). It can only notice what's there, so give each child of that world a row of what your capability reads.

**A class is planned from an official item** (`library/`, `teaching/`). A written plan is a row of `TeachingPlan` that never changes: a better one is a new version, stored by `storeSchoolUnit`, and a content fix (`correctPlan`) is the only way a wrong fact is put right, since it says what changed to everyone who used it. What a school changes is its own copy (`ownPlan`), which no other school reads, and what was taught, printed or approved stays as it was. A plan nobody has written yet is owed as `writeItem` when somebody plans it.

**A lesson from a teacher's own file is only their school's** (`ownLesson`). The file's words are a private `Source` of the school that `loadLessonDocuments` hands the ordinary lesson writer, so it teaches from them alone. Whatever gives, shows or lists a lesson by its id asks `mayUseLesson`. Its pictures open only at an address we signed (`signLessonPictures`), since a student's device and a board have no account.

**Work is given once and never moves.** `giveWork` saves a copy of the questions and pins the lesson's version, and a student has one open try of it. Never write `WorkAnswer` or `Mastery` yourself: an answer goes through `answerQuestions` or `recordAnswers`, a teacher's word through `decideAnswer`. `isOldEnough` decides whether a class may be given something, from its youngest student. `Work.fileUrls` holds private paths under `schools/<school>/work/`, never addresses: only `readWorkFile` opens one ([store-work-file.ts](work/store-work-file.ts)). The row names a file before it's stored, and lets go of it after it's deleted, so none is ever left behind. What a file is comes from its bytes ([find-ending.ts](work/find-ending.ts)).

**A whole room answers through `saveRoom`** ([save-room.ts](room/save-room.ts)). Its questions were sealed for the teacher's phone before the class (`sealRoomSet`), so what comes back is what was asked, with or without a signal, and can't be made up. A card's number is whoever had it in that class that day. What's on a class's board is `showOnBoard`, one kind for each thing that can go there ([board.ts](room/board.ts)), and it says `isPassing`: no history and no page read again. A place whose file says `answerCards: false` never mentions cards.

**A test is an assignment of its own kind** ([tests](tests)). While `givenById` is null it's a draft only its teacher sees. `giveTest` freezes its questions, its versions and whose sheet is whose, since a printed sheet has to read the same next month. After that one thing changes, a key that was wrong, and only through `fixTestQuestion`: everyone gets the point, sheets read later too. When our own question is the one corrected, a content fix owes `correctGivenQuestions`, which puts every class of an open year right, and in a closed term only says whose mark would move. A question's bank id stays on the server. On a screen the server keeps the time (`test-clock.ts`): time nobody was there is given back, as much as the test lasts in all and never past its closing, and the teacher sees how long it was. A try whose student never came back stays `started`: ask `isTryOver` before you count one. The year's first test is never a mark and is never shared.

**A mark is typed, then closed, then shared** (`marks/`). `readMarkBook` is the one reader of a class's marks, live or closed: a term nobody closed is worked out as it's read, and `closeTerm` writes `TermResult` with each mark it was made from, so neither new rules nor later work touch it. After that a mark, a shared comment and a test's score each take someone above the teacher, a reason and the second step. Whatever changes a test's score calls `settleClosedTest` in the same transaction, which asks for them and works the term and the year out again. A blank is never a zero.

**What a student and a family see of a mark goes out through `shareResults`** ([share-results.ts](marks/share-results.ts)), a test's too, and how the year ended, which waits for a share of its own: at the school's calm hour, the student first. A year that changes after that is shared again. Both read it with `seeSharedMarks`, which asks who may see it again at every read, so nothing about a mark is ever sent in a message: `tellReport` and `tellYear` only say it's there. A student who repeats the grade, or has more to do, hears it from a person: whoever shares the year sees their names (`toTalkTo`), and under 15 their own page says their teacher will talk to them, never the result.

**AI and a class:** what a model is asked about a plan or a file goes through `askAboutContent`, holds nothing about any student, and counts against the day (`takeTry`).

**AI and a student:** what a child does with a model is the child's own use, and what a teacher does with one is the teacher's. Help in a lesson, reading aloud and a photo turned into words are the child's: `askAboutStudent` asks the school's choice for the grade, the place's limit and the family's no, and the tool's switch besides. A first read and a draft are the teacher's: `askForTeacher` asks the plan, the switch and the family's no. Work that waited asks again when it runs, in a step with every way to a model closed. Nobody's name goes along: `takeNamesOut` ([names-around.ts](ai/names-around.ts)) takes them out of what a student or a teacher wrote and puts them back in the answer. A number leaves only when it can be nothing but a phone ([find-phones.ts](messages/find-phones.ts)), since a right answer must never read as wrong because of us. Where a model read a student's words, `watchWords` looks for danger until it could, or the teacher is asked to read them. A concern keeps its own sealed copy of the words that opened it, so taking the work back hides nothing from the people the school named. What AI never does in any school is on the AI page of the settings, and each line has its test in [never.test.ts](ai/never.test.ts): a new tool passes them or isn't built. A family's no is one adult's ([family-no.ts](ai/family-no.ts)): each stands until whoever said it, or the office, takes it back, and an answer that was on its way when it came is dropped. A family's and a school's words to each other go through `askAboutMessage` instead, on from the start and with nobody's name.

**A child's voice is never stored.** `hearPiece` ([hear-piece.ts](reading/hear-piece.ts)) has a few seconds of it in one request's memory, sends it to the one transcriber `ai-exit.ts` lets through, and saves a position in the text. There's no fallback: when it fails, the reading gets no number. The notice families get and `/safety` say so, so a change here changes them.

**A first read of a text is the teacher's to change.** It's owed when the text is handed in, saved in `Work.firstRead` as positions and sealed words, and stays there beside `Work.decision`. A passage that isn't in the text leaves the whole of it to the teacher ([first-read.ts](writing/first-read.ts)). Nothing of it reaches the student: only what `checkWork` sends does.

**A practice space** (nobody confirmed who answers for it, or nobody read its place's privacy law) holds first names or numbers. The database refuses a birth date, a family, a health note or a child's key there, and `school.keepsRecords` says which it is.

**A new table** goes in its migration between `SET ROLE zoonk_schools_owner;` and `RESET ROLE;`, with `SELECT protect_school_table('its_name');`. Changing one needs the same two lines. Our local server lets you forget them and production doesn't, so a test reads the migrations. Under row security an enum in an index is never used: make it a partial index.

## What schools get, written when it's needed

The library, its classes and its lessons are everyone's, so a unit is written once, when the first class nears it, and every other school finds it there.

- **A school owes, a sweep claims, a run writes.** Planning an item or picking a course leaves a `SchoolDue` in the same transaction (`oweNextUnit`). Each minute [take-content-work.ts](content/take-content-work.ts) turns what's due into claims, the soonest class first, and starts one run for each item. A page, a GET or an app never starts one.
- **The claim comes before the money** ([claim-writing.ts](../library/official-units/claim-writing.ts)). One `ContentWriting` row for each piece, item, language and age: whoever comes second waits for the first. The payer's forecast is set aside in the same lock, so many schools at once never pass a limit. A limit refuses the next claim and never stops what's begun. [content-limits.ts](content/content-limits.ts) has every amount: a plan's own in any 12 months, and a pot a month for all trials and for all teachers alone. When a plan or the trials' pot is full, our team hears it that day (`tellNothingLeft`).
- **Every paid answer has a name in `saved`** before the run goes on (`KeepAnswer`), so a run that takes over a dead one pays only for what's missing. A new model call in the workflow goes through `keep`.
- **What nobody needs this week** (`canWait`) has its class written in batches, for about half (`askModel`). Lessons never are: a learner anywhere may open one that's being written, and waits for it.
- **`getItemWait` is the one answer to "where is it?"**, for every screen: being written, with its lessons as they're done, or why it isn't.
- **It's put right by a content fix,** never by hand: a short title, a lesson that doesn't teach its item, or words in a class, which become a new version every class hears about. A teacher's report reaches our team without any name (`reportContent`), and `pnpm zoonk staff school-content <itemId>` lists the ids a fix needs.
- **`library/` knows no school.** What writes official content takes a payer's id and a row to charge, and never reads a school's table.

## What whoever leads a school sees

- **Who to talk about is found by rules anyone can read** ([notice-rules.ts](attention/notice-rules.ts)), never by a model or a score. What a rule sees is worked out as the list is read, and no row is written about a child until somebody does something. Whoever gets a next step reads the step and the name, never why.
- **A list nobody can finish is a list nobody opens.** Before changing a rule, count who comes up each week in a simulated year: about ten new names in a school of 400.
- **Results are never a ranking of a person** ([see-results.ts](results/see-results.ts)): classes come by name, nobody who teaches is named, and fewer than five students are never a number, nor one that can be worked out from the numbers beside it.
- **Time a read of a whole school on the made-up town** (`db:town`), and check it against a count written another way. Row security hides from the planner how few rows are a school's, so start from its classes and look the rest up one by one.

## What a family hears

Two mistakes hurt a child here: a message to an adult who may no longer hear about them, and a child nobody looked for.

- **Everything a school says to a family is `writeMessage`** ([write-message.ts](messages/write-message.ts)), in the transaction of what needs it said, to whom `listFamilies` names then. Custody is asked again when each copy leaves, when it's opened and for each child something is done about (`mustBeTheirs`, [may-answer.ts](messages/may-answer.ts)). A message that says how a child is doing is for adults who may see them (`showsMarks`), and a notice for whoever gets messages.
- **A try is written before it leaves and never sent again.** One the provider never answered for is looked up, goes another way or waits for the office: a second message about one missing child is worse than one phone call. Everything that sends goes through `deliverMessage`, and `runSchoolWork` in tests does what the workflow does each minute.
- **A plain reply is never guessed** ([receive-reply.ts](messages/receive-reply.ts)). Each text is kept for its phone before it leaves (`expectReply`), in every school. With one talk there, a reply is its answer. With more, or a quote we don't know, it answers none, and we write back with a link to each.
- **A new way to send** is one `Channel` ([channel.ts](messages/channels/channel.ts)), there only when its account's keys are, and tested against what its provider answers. No screen names a way that isn't in `openChannels`.
- **A family's words are only for whoever they answered.** Neither the principal nor another teacher reads a talk that isn't theirs in the app. The school keeps them all, and says so where they're written (`KeptNote`). An answer to the school's own message goes to the office.
- **What the school's own rules say** (a child who isn't there, a code, the notice before a device listens to children read) is written ahead in every family's language ([family-words.json](messages/family-words/family-words.json)) and never waits for a model. Anything else is translated by `translateMessage`, which takes every name out first. What goes to a whole class or school is about nobody, and to a picked few about each of them: one family's no to AI leaves it as it was written (`listAboutIds`).
- **A message's link is one try's** ([delivery-link.ts](sessions/delivery-link.ts)): it ends when the phone or address that try went to is stopped or taken out. A stop said on its page can be taken back there for ten minutes (`isOwnStop`), and the school's own can't. Once the child left, it's read and not answered. An address other servers write down, such as a mail app's "unsubscribe", gets `makeStopLink`, which opens nothing.
- **What one adult does isn't another's to see:** a copy, a talk or a meeting is of the adult it went to or who took it, also when both have the same child.
- **Opened means a person touched the page.** A phone's preview and a mail filter fetch it too.
- **A family's page changes hands only in the open.** A new phone counts with the code sent to it, the ones they had hear of it (`tellNewContact`, owed with the change), and none of those can be taken out before. Another adult waits for the office ([take-over.test.ts](families/take-over.test.ts)).
- **A paper that goes home in a bag isn't proof.** `checkHolder` asks for a code wherever we can reach the adult, one made with a code is over when that phone or address stops, and what we can't is handed over in person ([may-go-home.ts](invitations/may-go-home.ts)). A family's code never brings a job here.
- **An alarm ends when somebody writes where the child is,** or a class has them in the room: present or late, and no other code. A family's tap, a reload or a day later never ends it. It goes to whoever can sign in, the office first ([raise-alarm.ts](absences/raise-alarm.ts)).
- **Words without a tap settle nothing.** "She's ill" and "I don't know where she is" look the same to us, so a person at school reads and closes it. The office gets one email that there's something to read, whoever wrote isn't asked again, and the child's other adults are.
- **What's about a missing child has its own line** (`sendUrgent`, and `URGENT` in [school-due.ts](due/school-due.ts)), before every other message of every school.

## A school's records, out and gone

- **[record-tables.ts](data/record-tables.ts) names every table with records.** A new one goes there, with its reader in [table-readers.ts](data/table-readers.ts) and what forgetting a student does to it in [child-records.ts](data/child-records.ts), or a test fails: what a school takes out is whole, and nothing of a family is left where nobody looked.
- **The school's download holds what few may open there too,** messages between a teacher and a family, custody, health and who asked for help, since the school answers for them. It takes `exports` and the second step, the history says so, and the page inside it says what's private.
- **A family gets a page and its child's files, never a table:** only marks shared with it (`readShared`, as on its own page), notes marked for it, and no word of one adult to another.
- **How long each kind stays** is the place's `keeps`, read live.
- **Each night deletes what's too old** ([forget-old-records.ts](data/forget-old-records.ts)), found by its own dates, with its files and what the history said of it. An answer's words go and whether it was right stays, so a grade never changes. A new kind of record gets its place there.
- **A hold stops it** for the student or the school it names. A hold and a deletion take one lock (`lockRecords`). What's old goes in batches that each ask for the holds (`deleteBatch`), and a deletion somebody chose has a moment it begins (`beginSchoolWork`): before it a hold wins, and after it the hold is refused.
- **Whether a student may be forgotten** is `whyNotForget` ([may-forget.ts](data/may-forget.ts)), for the page, the request and the deletion.
- **A school goes four months after its plan ends,** 14 days after someone who answers for it was told ([delete-closed-school.ts](data/delete-closed-school.ts)), unless a later plan is agreed: then it can be read until that one starts. What it paid stays for our books, without a name. The certificate goes by email, and we keep none.
- **What somebody chose to delete is logged by id, outside the database.** A restored backup is cleaned, and what had begun in it ended, with `pnpm --filter @zoonk/core schools:clean-backup <when it's from>` before any app reads it.
- [as-owner.ts](data/as-owner.ts) is the only way past row security, and only for deleting.

## A school's plan

`school.plan` in every capability says what it has now: its own or its network's, by contract or by card. [school-plan.ts](plans/school-plan.ts) is the one place that says what a plan opens, and the runner asks it, so a capability in the right area needs nothing more.

- **What a plan doesn't have isn't there.** It answers "not found", and menus built from `getMyAreas` don't list it. Only the Plan and billing page says what's left out, to whoever handles the money.
- **A trial has everything until its last day,** whatever was picked for after it, and adding a card goes on with the same trial's writing amount.
- **After it ends:** 30 days as before, then 90 when nothing changes (`planEnded`), then closed. They're whole days by the school's clock, from `getLastDays`, for what's shown and for what closes. Safety, access, money and taking the records out are never stopped.
- **A student gets in until it's closed.** Then a class's code, a card and the pictures open nothing, a session already open ends, and the screen says the school isn't using Zoonk, never why. `letsStudentsIn` and `hasLeft` ([grants.ts](access/grants.ts)) are the one check.
- **Our team invites only who runs a place nobody is in** ([invite-leaders.ts](staff/invite-leaders.ts)): a school's principal, or a town's office, with the invitation a school makes for its own staff. Whoever is in invites the rest. A code is only for the address it went to: another address, or another person, ends it.
- **Nobody asks if it was paid,** or how many students there are. Both are notes for our team.
- **A plan by card is Stripe's to say** ([billing/](billing)): an event only names a subscription, which is read fresh. The price is worked out from the school's place and its students that day, never sent. Students are counted on the last day before each yearly bill, and new ones are free until then. Only the API has Stripe's key, so the app asks it with `askBill`, after `mayChangeSchool` checked the person.
- **Stripe archives a product made inside a checkout** once it's paid, and a line on it can't be changed again: `makePlanProduct` makes ours first.
- **Students are counted by `countStudents`** ([count-students.ts](people/count-students.ts)) and by nothing else: a child has a place in two years while both are open.
- **A new way to get a plan, or to keep one that was stopping,** calls `claimPlanDays` ([claim-plan-days.ts](../contracts/claim-plan-days.ts)) in the transaction that writes its `Subscription`, or two plans can share a day.
- **Our team's side is `staff/`:** counts and names of schools, never a person of one. A new number is counted inside the school by the nightly sweep ([count-school-use.ts](staff/count-school-use.ts)).
- [contracts/](../contracts) is every product's. Nothing in it, or in Admin's `components/contracts`, names a school.

export const HELP = `Usage: pnpm zoonk <command> [--api <url>]

Account
  login                                    Log in through your browser
  logout                                   End this machine's login
  whoami                                   Show who is logged in

Staff (production data)
  staff models [model...]                  The models you can read or fix, or the named models'
                                           fields, relations and each change a fix may make
  staff users find <email|username|id>     One account by exact email, username or id
  staff users search <text> [--limit n]    Accounts whose name, email or username contain the text
  staff lesson <id>                        A lesson's plan, ideas, screens and vocabulary
  staff get <model> <id> [--fields ...]    One record by id
  staff list <model> [options]             Records matching every --where
      --where "<field> <op> [value]"       Repeatable. Ops: eq ne gt gte lt lte, in notIn
                                           (comma-separated values), isNull notNull (no value)
      --order <field>[:asc|desc]
      --limit <n>                          Default 20, at most 100
      --offset <n>
      --fields <field>,<field>...          Read only these fields of each record
  staff count <model> [--where ...]        Number of records matching every --where
      --by <field>                         Count per value of the field instead, largest first:
                                           { groups: [{ value, count }], hasMore }
      --limit <n>, --offset <n>            Groups per page with --by: default and at most 1000
      --sum <field>                        Also add up a number field, in all or per group: "sum"

Schools
  staff schools [name...]                  What waits for our team, or the schools and networks
                                           with that name: their plan, their students as a count,
                                           and what each needs. Never a student.
  staff give-plan <file.json>              Check what was agreed and print a link to Admin's form
                                           filled in with it, to sign with your passkey. The file:
      { "schoolId", "coveredIds"?: [ids], "orderNumber"?, "terms": { "plan": "school" or
        "schoolAndLessons", "people", "startsOn", "endsOn" (YYYY-MM-DD), "price": null for a
        trial, or { "amount" (smallest unit), "currency", "unit": "everyone",
        "payHow": bankTransfer purchaseOrder check boleto pix other,
        "payEveryMonths": 1, 3, 6 or null for all at once } } }

Example mind maps
  staff seed-example-maps [--apply]        Preview adding the marketing pages' example mind maps
                                           as public map pages, one per language. --apply adds
                                           those not there yet. Run after each deploy that
                                           changes them.

Disputed recordings
  staff disputed-takes                     Every labeled disputed recording still kept, its audio as
                                           base64, for eval:spoken-grading to hold in memory.
                                           A learner's voice: never save the output.

Account repairs
  staff repair-birth-year <userId> [--apply]
                                           Whether the birth year this person gave keeps them from
                                           publishing their page ("preview"). With --apply, clear
                                           it, so they're asked again. Never prints the year.

Exam repairs
  staff repair-duplicate-exam <copyExamId> <keptExamId> [--apply]
                                           One exam stored under two names: what each has, the
                                           jobs both have and how many learners would move. With
                                           --apply, merge the copy into the kept one, as Admin's
                                           "Merge into another exam" does. It can't be undone.

Release repairs
  staff repair-exam-reading <examBlueprintId> [--apply]
                                           Name the shared exam whose notice would be read again.
                                           With --apply, read it again with this release's
                                           instructions, as Admin's "Read notice again" does, and
                                           print the reading's workflow run. Spends about $2.

Lessons to try
  staff write-sample-openings              Per app language, the openings the lessons to try would
                                           show once written, and those still to write with what
                                           writing them costs (about $0.60 each).
  staff write-sample-openings --apply <lessonId>...
                                           Write the named openings, which the preview must list.
                                           One written or being written is skipped, so running it
                                           again writes nothing more.

Official curricula
  staff load-curricula bncc                List every curriculum schools can follow, with its items.
  staff load-curricula bncc --apply        Load Brazil's, which comes with this release.
  staff load-curricula saeb --apply        Load what Brazil's Saeb asks, after Brazil's own.
  staff load-curricula learning-commons <release> --apply
                                           Load the US states' from the publisher's own files, such
                                           as v1.18.0. Running it again changes nothing, and a newer
                                           release updates texts and names what replaced what. Free.
  staff load-curricula reading-texts --apply
                                           Load our texts to read aloud, each with its level. Free.

Official lists of schools
  staff load-schools <list> <file> [stages file]
                                           What a publisher's unzipped file would add, change and
                                           remove in the list that new schools pick theirs from.
                                           The lists are gias (England and Wales), inep (Brazil),
                                           nces (US public schools) and pss (US private ones).
                                           inep has a second file, of what each school teaches.
  staff load-schools <list> <file> [stages file] --apply
                                           Load it, a part at a time, in a minute or two. Stopped
                                           halfway, run it again. The schools that left the list go
                                           last, and never when the file looks broken. Free.

Content for schools
  staff school-content <itemId>            What every school gets for one official item: its short
                                           title, its lessons and its newest classes, with the ids
                                           a fix names. A teacher's report ends in the item's id.
  staff write-school-content <curriculum> <grade> <subject> [code]
                                           The next five official items nobody has written, or the
                                           five from a code, with what writing them would cost and
                                           what's left of this month's limit. Grades and subjects
                                           are keys, such as bncc-2018 6 math.
  staff write-school-content <curriculum> <grade> <subject> [code] --apply
                                           Write them, on our own money. It refuses past the limit,
                                           and what's written or being written is skipped.

Lesson activities
  staff lesson-activities <lessonId>... --out <dir>
                                           Draft activities for published lessons. A language
                                           lesson keeps its pattern table or gets one if it fits.
                                           The new conversation replaces all previous replies.
                                           A null draft or one flagged turn leaves no conversation.
                                           Starts one job for up to 1000 lessons, follows it
                                           until it ends, and writes drafts to <dir> as proposal
                                           files of at most 250 fixes for staff fixes propose.
                                           Prints each skipped or failed lesson with why. Running
                                           it again joins the same job; a lesson drafted before,
                                           unchanged since, replays its draft without model calls.
      --ids-file <file>                    Read the lesson ids from a file, in that order
      --resume <jobId>                     Follow a job you started, and write its files again
  staff lesson-tips <lessonId>... --out <dir>
                                           Rewrite older published language lessons' grammar tips
                                           as steps with examples. Uses the same job limit and
                                           writes the same proposal files as lesson-activities.
                                           Accepts --ids-file <file> or --resume <jobId>.

Our lessons on what laws ask (their text never goes in the repository)
  staff law-lessons                        Each course by law and language, with its lessons' ids in
                                           order and which are written
  staff law-lessons check <file|folder>    Every problem of the lessons in <law>/<language>.json files,
                                           in plain words, without a server. Exits 1 when there's one.
  staff law-lessons send <file|folder>     Check them, then propose one batch for each place and language
                                           ("br" in Portuguese), for a staff person to approve. Lessons
                                           already written are left out.
      --again                              Send those too, in place of what they say now

Lessons on a drawing (looked at one by one, and fixed whole: the drawing and its words)
  staff drawings next [--limit n]          The lessons to look at next: what newcomers meet first,
                                           then what people who pay take or are about to, then what
                                           several people took. Each says why it's here and what its
                                           learners did: left, tapped wrong first, asked the buddy,
                                           sent a report. Default 20, at most 100
  staff drawings get <lessonId> --out <dir>
                                           Write its files to edit (drawing.tsx, words.json,
                                           parts.json, lesson.json) and how each screen looks now,
                                           wrong answers included, in <dir>/before
  staff drawings check <dir>               Try the edited files past a new lesson's checks, and
                                           write how each screen looks in <dir>/after. Exits 2
                                           while something is broken. Nothing is saved
  staff drawings propose <dir>...          Propose each folder's lesson as one fix, for the reason
                                           its lesson.json gives, all in one batch of up to 20
  staff drawings good <lessonId>           Nothing to fix: leave it off the list until it's written
                                           again. A proposed fix does this by itself

Content fixes (proposed here, approved by a staff person in Admin with a passkey)
  staff fixes propose [--check] <file.json>  Propose the fix or batch in the file, and print its review
                                           link and each fix's changes and effects. Nothing changes
                                           until it's approved.
                                           One fix: { reason, feedbackId?, changes: [...] }
                                           A batch of up to 250 fixes:
                                           { reason, fixes: [{ changes, reason? }, ...] }
      --check                              Print prepared changes and effects without saving the fix
  staff fixes revert <fixId> --reason "…"  Propose undoing an applied fix: what it replaced comes
                                           back once the undo is approved
      --batch <batchId>                    In place of <fixId>: undo every applied fix of a batch
                                           that isn't undone yet, proposed as a new batch
  staff fixes withdraw <fixId>             Take back a fix you proposed that nobody approved yet
      --batch <batchId>                    In place of <fixId>: every fix of your batch still waiting
                                           for review. Approved and applied fixes stay; undo those
                                           with revert.

Data commands print JSON on stdout; messages and errors go to stderr.

API: https://api.zoonk.com unless --api <url> or ZOONK_API_URL points elsewhere.
Each API keeps its own login.

Exit codes: 0 done, 1 failed, 2 wrong usage, 3 not logged in (run pnpm zoonk login).
`;

export function commandUsage(name: string): string {
  const line = HELP.split("\n").find((entry) => entry.startsWith(`  ${name} `));
  const [usage = name] = line?.trim().split(/\s{2,}/u) ?? [];

  return `pnpm zoonk ${usage}`;
}

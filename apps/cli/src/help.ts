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

Release repairs
  staff repair-exam-reading <examBlueprintId> [--apply]
                                           Name the shared exam whose notice would be read again.
                                           With --apply, read it again with this release's
                                           instructions, as Admin's "Read notice again" does, and
                                           print the reading's workflow run. Spends about $2.
  staff repair-language-courses [--apply]
                                           List the bands of shared language courses an older
                                           outline wrote, the ones learners are on first: their
                                           chapters, written lessons, learners, and what
                                           outlining them all again costs. With --apply, start
                                           that and print its workflow run. It also writes the
                                           next two lessons of each goal studied in the last
                                           month ("plansStudied"), at a lesson's usual cost. A
                                           course changes only once a band's new chapters are
                                           complete, and learners keep what they finished and
                                           chose. Run it without --apply to see what's left; one
                                           that stopped goes on when applied again.
  staff repair-language-plan-sizes [--apply]
                                           List the language plans whose situations their sizing
                                           stretched past the skill graph's lessons; with --apply,
                                           put them back and lay out each path again, and lay out
                                           again any other path out of date ("relaid"). Running it
                                           again finds nothing left.
  staff repair-language-plan-sizes <planId> --graph <languageSkillGraphId> [--apply]
                                           The same for one plan it lists as unverified, whose own
                                           skill graph a goal with the same answers replaced:
                                           size it from the graph you name, the one that replaced
                                           it. A graph sharing no situation leaves it unverified.

Demo company
  staff write-demo-company [--apply]       Whether the private company that AI tools' reviewers
                                           sign in to is there ("exists"). With --apply, write it,
                                           or start it over: what a reviewer changed goes, and its
                                           customers' questions are recent again. Run it before
                                           each submission. Spends nothing.

Lessons to try
  staff write-sample-openings              Per app language, the openings the lessons to try would
                                           show once written, and those still to write with what
                                           writing them costs (about $0.60 each).
  staff write-sample-openings --apply <lessonId>...
                                           Write the named openings, which the preview must list.
                                           One written or being written is skipped, so running it
                                           again writes nothing more.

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

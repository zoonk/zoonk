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
  staff lesson <id>                        A lesson's plan, ideas, screens, variants and vocabulary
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

Exam wording
  staff word-exams                         Start wording existing learners’ exams and updating their plans.

Written exam preparation repair
  staff repair-writing <blueprints|learners> [--after <cursor>] [--apply]
                                           Preview one page. --apply starts notice rereads
                                           or reopens unsupported writing claims.

Exam goal repair
  staff repair-exam-goal <goalId> (--country <code> | --choice "<group>=<option>" | --paper "<exam name>") [--apply]
                                           Preview filling the exam country or option a goal is
                                           missing, from the learner's own words, as their answer
                                           would. --apply saves it; a learner's answer stays.
                                           --paper names the one subject the learner prepares of an
                                           exam taken as separate papers (such as "ЕГЭ по физике")
                                           as the goal's exam; --apply re-researches it and rebuilds
                                           the plan for that paper; finished lessons stay.

Goal breadth repair
  staff repair-goal-breadth <goalId> --breadth <bounded|field> [--apply]
                                           Preview reading an active learn goal as one bounded
                                           thing or a whole field. --apply saves it and rebuilds
                                           the plan from what the goal asks; finished lessons stay.

Goal opening repair
  staff repair-goal-opening <goalId> [--apply]
                                           Preview the skills an active learn goal's plan teaches
                                           after its first skill though that skill builds on them.
                                           --apply rebuilds the plan to teach them first; finished
                                           lessons stay.

Language bands repair
  staff repair-language-bands <goalId> [--apply]
                                           Preview the bands an active language goal's graph has
                                           no situations in. --apply rebuilds the plan so its graph
                                           covers every band; finished lessons stay.

Language start repair
  staff repair-language-start <goalId> [--apply]
                                           Preview where an active language goal's plan starts and
                                           what it aims for under today's rules, from a level test
                                           cut short too. --apply saves that start and lays the
                                           plan out again; finished lessons stay.

Warm-up deck repair
  staff repair-warm-up <goalId> [--apply]
                                           Preview whether an active goal with a built plan lacks
                                           the warm-up deck its first lesson's wait shows. --apply
                                           prepares the deck for its current exam or subject; a
                                           shared one is reused.

Example mind maps
  staff seed-example-maps [--apply]        Preview adding the marketing pages' example mind maps
                                           as public map pages, one per language. --apply adds
                                           those not there yet. Run after each deploy that
                                           changes them.

Shared clip audit
  staff audit-clips <words|sentences> --voiced-before <ISO date> --out <dir>
                                           Start or rejoin an audit of shared recordings voiced before the cutoff:
                                           another word, another language's sounds, or speech around the text.
                                           Write revoice proposals and an audit report to <dir>.

Disputed recordings
  staff disputed-takes                     Every labeled disputed recording still kept, its audio as
                                           base64, for eval:spoken-grading to hold in memory.
                                           A learner's voice: never save the output.

Lesson activities
  staff lesson-activities <lessonId>... --out <dir>
                                           For published lessons written before lessons practised
                                           skills by doing them: pick the practice screens that
                                           become activities (a language lesson gets the dialogue
                                           and pattern table it lacks, and a new dialogue in place
                                           of the one it has), write and check them. Starts
                                           one job for up to 1000 lessons, follows it until it ends
                                           (minutes), and writes its drafts to <dir> as proposal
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

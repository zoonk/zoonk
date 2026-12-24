# Activity engine

Activities are templates the writer picks and fills, never code per lesson. An `activity` step's content is:

```ts
{
  template: "formulaModel",
  prompt: "Move the rate...",        // the instruction at the top
  fields: { ... },                   // what the writer fills, per template
  check: { kind: "choice" | "numeric" | "interaction" | "explore", ... },
  practice?: { bridge: { title, text }, hints: [] }, // set on a lesson's practice; the text is its opening
  data?: { source: { title, publisher?, url?, year? } } | { isExample: true },
}
```

## Checks

Every activity has a check tied to what the learner does ("useful, never decorative"):

- `explore` records completed work and its readings without a score.
- `interaction`: the end state of the interaction is the answer. Code computes it from the fields (`computeExpected`): timelines sort by date, Punnett squares combine alleles, traces give the value at each pause.
- `numeric`: a number the learner produces by moving or placing something. Code recomputes it (`computeValue`) and the validator rejects an `answer` that doesn't match. `inputs` put the sliders where the question asks and `output` names what to read.
- `choice`: a question about what the learner saw. When options carry a `value`, the option closest to the computed number must be the correct one.

`checkActivityAnswer(content, answer)` grades a learner's answer with the same computed values, so the player and the server can't disagree.

## A practice's turns

A lesson's practice is played one screen at a time ([how it should feel](../../../../../.agents/skills/zoonk-design/references/practice.md)). `buildPracticeGuide` (`guide/`) works the screens out from the activity on every read, in the lesson's language, and every app draws the same ones from `step.guide`. Nothing about them is stored, except what running a program showed.

- `guide/guide-contract.ts` and `guide-blocks.ts` say what a turn is: what's told, what's asked, the blocks to draw and one kind of move.
- `guide/templates/<tool>-guide.ts` turns one tool's fields into turns. `finish` asks the activity's own check last, `freeTool` hands the whole tool over with nothing asked, and a tool with no guide is played whole after the opening.
- `guide/turn-progress.ts` says what a learner's presses mean. The native apps port it and prove it on `packages/core/fixtures/practice-guides.json`, which `apps/api/src/lib/guide-native-fixtures.unit.test.ts` writes.
- `gradeTurns` grades the whole practice from the presses the app sends when it ends. The key ships with each turn, since a press is judged on the spot.
- `guide/words/` holds what the tools themselves ask, in the ten languages.

What a writer sends isn't what's stored: `written-practice-schemas.ts` takes an `opening` and turns the rest into the fields every app reads, the ones installed before guides included. `guide/case-in-words.ts` writes a case's facts into its text for those.

A program, a query or a pattern grows one piece at a time (`templates/_utils/gap-steps.ts`). Publishing runs it with every right and wrong piece (`programs/built-up-check.ts`), refuses a wrong piece that shows what the right one does, and stores what each showed.

## Formulas

Formulas use the safe expression language in `expression/`: numbers, variables, `+ - * / ^`, parentheses, unary minus, `pi`, `e`, and the functions `abs acos asin atan cbrt ceil cos deg exp floor ln log log10 log2 max min rad round sign sin sqrt tan`. `log` is the natural logarithm and trig uses radians (`rad(45)` converts degrees). It parses to an AST and never runs code. Evaluation returns `{ ok: false, error }` instead of throwing, and `sampleExpression` evaluates a formula across every slider range before publishing.

## Validation

`data` is owed only where a tool shows figures a learner could take home as facts about the world (a chart, a map, a table, a distribution, market lines). A template's `needsData` decides it, and its content schema drops `data` where it's `false`, so every read of stored content and every write gets the same content and every client draws its note from `data` alone. A formula's model never carries it: its numbers follow from the formula the lesson teaches, so "not real data" would be untrue.

`validateActivity(content)` runs before publishing and returns `{ ok: true, content }` or `{ ok: false, issues }`. Issue codes: `invalidSchema`, `unknownTemplate`, `missingCheck`, `checkNotAllowed`, `missingInteraction` (nothing to move, order or find), `formulaFails`, `answerMismatch`, `missingDataSource`, `inconsistentFields` and `unknownAsset` (a base map that isn't in core's checked library, `base-maps.ts`). Messages say what to fix, for the writer's repair step.

## Code activities

Code runner, code tracer and SQL playground answers are computed by running the code, not taken from the writer. `verifyActivityPrograms` (in `programs/`, called by the lesson quality gate) runs a code runner's `solution` and requires `expectedOutput` to be exactly what it prints (and the starter code not to print it already), replays a code tracer's program and requires its trace to match the run, and runs a SQL playground's `solution` and requires the expected rows. Its issues use the validator's format, with `programFails` for code that errors, loops or floods. It grades those runs with `checkActivityAnswer`, so they pass exactly when a learner doing the same would.

The code-language registry supplies runtime metadata to the runner and syntax profiles to code listings, including languages with no runner. `GET /v1/code-languages` serves the public profiles and `pnpm openapi:generate` writes the same catalog into each native app. `pnpm openapi:check` checks both snapshots. The catalog's `requires` names scanner behaviors that affect token boundaries. A scanner that sees an unsupported requirement renders that profile as plain text, so a new boundary rule ships as a new requirement. An unlisted language uses the conservative fallback.

The cross-platform golden corpus is `packages/learn/src/code/fixtures/syntax-golden.json`. Each case has a source `code`, a fence `language` (possibly null), and an optional `suffix` appended by repeating its `text` a given `count`. The expected `lines` contain runs with a `kind` and an exclusive UTF-16 `end` offset within the line; offsets restart at zero on each line. Expect empty arrays for empty lines.

JavaScript, Python and SQL never run in the server's own process. Each batch goes to a separate Node process started with no environment variables, read access only to the runtimes' files, no child processes or workers and no code generation from strings; inside it JavaScript runs in QuickJS (`quickjs-wasi`), Python in Pyodide (loaded only when a lesson has Python) and SQL in sql.js, all WebAssembly, with network and host globals removed. Time and output limits are the player's (`program-limits.ts`), and the player's browser sandbox shares the console formatting (`console-values.ts`), SQL setup and Python error parsing, so the check and the player print the same program the same way. SQL has only SQLite's own functions (`log` is base 10), without sql.js's legacy extensions (`SQL_JS_CONFIG`). Every client runs queries on this same sql.js, the iPhone's worker included, since another SQLite build (Apple's system one) has other functions and syntax and rounds some math results differently, and answers are graded by exact rows.

## Engines with modes

A template is a generic engine, never one topic: the formula model covers calculators, physics simulations and what-if scenarios; lines and their crossing covers supply and demand, break-even and two equations; the combination grid covers Punnett squares, dice and times tables. When an engine's modes differ, its rules can depend on a screen's fields: `checksFor` narrows the check kinds, and `needsData` and `choicesNeedValues` take a function of the fields.

## Adding a practice tool

1. In `templates/<tool>.ts`, call `defineActivityTemplate` with the fields, writer description, checks and validation. Use `expected` for an interaction or `value` and `controls` for a numeric setup. For work with readings, add their schema to the union in `activity-readings.ts` and return them with `valid` and `complete` from `read` (numeric controls) or `readAnswer` (other answers). Describe the actual controls, starting values and live information in `presentation.exercise` and what stays hidden until submission in `presentation.result`. The writer, reviewer and fixer use this timeline to distinguish clues from feedback. Set `retry` only when another try starts with some of the last answer.
2. Register the definition once in `activity-templates.ts`. The content union comes from that list. The answer contract reads the separate readings union so it can validate results without loading every simulation. Only add it to `explore-activity-schema.ts` if an explanation can also show it.
3. Put the web canvas in `packages/player/src/activities/<tool>/` and its `defineActivityRenderer` entry in `activity-registry.ts` or its area file. Load the canvas through `load` and any custom practice logic through `practice`, both with dynamic imports. The practice module can supply `distance` for progress toward the goal (smaller is closer) and `result` for a custom title or feedback. Then give the tool its turns in `guide/templates/`, reusing its canvas: a `tool` block opens it where you put it, still, so hide the canvas's own buttons under `preview`. Register each native canvas in Apple’s `ActivityRenderers.swift` and Android’s `ActivityFrame.kt` when that client can play it.
   `play` is the one template code writes (`writtenBy: "code"`): no prompt offers it, its practice has no hints, and its canvas draws from the step's `score`, which core computes from the fields and the instrument on every read ([instruments](../instruments/play-contract.ts)).
4. Add a fixture under `packages/testing/src/fixtures/activity-contents/` and test the rule that could misgrade or block a learner. Regenerate the contracts with `pnpm openapi:generate` and `pnpm --filter android fixtures:activities`, then run `pnpm openapi:check`.

## Server-run languages

Server-run languages in `program-languages.ts` run in network-denied Vercel Sandbox forks. Each language has its own toolchain snapshot named `code-{language}-{hash}` from its install recipe, runner wrapper and smoke programs. Lesson publication uses the same commands and output limits to check the solution and starter code. A learner's run returns a run ID, and lesson checks and mistake practice grade the stdout Core measured for that learner and language.

Each learner's daily run ceiling applies even after they spend their AI budget. Runs count toward that budget when admitting the next AI start. Guests also draw from a shared daily pool and are asked to sign up when it runs out.

To provision selected bases locally, link the API project, run `vercel env pull` there, and run `pnpm --filter @zoonk/core sandbox:build cpp java` from the repository root. Leave out the language arguments to select all server-run languages. A fresh build installs and warms the toolchain, runs the smoke programs, and stops the base to produce its snapshot. A hello run must print `hello` with an empty error stream, and the invalid program must report both line 3 and that language's expected diagnostic message.

A base that hasn't passed a fork check gets one: it forks the base the way a learner's run does, repeats both smoke programs, and checks sudo, protected paths, setuid programs, network denial and time-outs. A failed check fails the command. A passed check is recorded on the base and isn't repeated; `sandbox-run-error.unit.test.ts` covers each language's error parsing without a fork. The checks don't time the toolchain: a compile or run only has to finish within the learner's own limit. CI runs this on PRs that touch the code runner and on every `main` and tag run, so a release only forks bases that passed ([deployments](../../../../../.github/DEPLOYMENTS.md)). Sandbox-language evals need the API project's OIDC token in the process environment. JavaScript, Python and SQL checks run locally without it.

Changing any of those names a new base, which CI builds, and a preview with a changed recipe builds its own instead of the one production forks. Before merging a toolchain update, recheck the published activities for that language (both solution and starter) against the new base. Keep superseded bases for rollbacks and previews. [The offline report](../../../../../.github/DEPLOYMENTS.md#report-unused-code-runner-bases-offline) checks deployment references and snapshot history.

Admin ranks missing runners under AI → Written by. A lesson counts once per language on its first save when a check, find-the-error or ordering exercise contains a tagged code block in a known language without a runner. Only reviewed language names and aggregate counts are stored. Unknown tags, untagged code, repairs and earlier lessons are absent. This measures reading exercises, not individual requests. Check measured demand before proposing new toolchains.

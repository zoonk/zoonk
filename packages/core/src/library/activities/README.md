# Activity engine

Activities are templates the writer picks and fills, never code per lesson. An `activity` step's content is:

```ts
{
  template: "formulaModel",          // one of the 35 templates
  prompt: "Move the rate...",        // the instruction at the top
  fields: { ... },                   // what the writer fills, per template
  check: { kind: "choice" | "numeric" | "interaction", ... },
  basis?: string[],
  data?: { source: { title, publisher?, url?, year? } } | { isExample: true },
}
```

## Checks

Every activity has a check tied to what the learner does ("useful, never decorative"):

- `interaction`: the end state of the interaction is the answer. Code computes it from the fields (`computeExpected`): timelines sort by date, Punnett squares combine alleles, traces give the value at each pause.
- `numeric`: a number the learner produces by moving or placing something. Code recomputes it (`computeValue`) and the validator rejects an `answer` that doesn't match. `inputs` put the sliders where the question asks and `output` names what to read.
- `choice`: a question about what the learner saw. When options carry a `value`, the option closest to the computed number must be the correct one.

`checkActivityAnswer(content, answer)` grades a learner's answer with the same computed values, so the player and the server can't disagree.

## Formulas

Formulas use the safe expression language in `expression/`: numbers, variables, `+ - * / ^`, parentheses, unary minus, `pi`, `e`, and the functions `abs acos asin atan cbrt ceil cos deg exp floor ln log log10 log2 max min rad round sign sin sqrt tan`. `log` is the natural logarithm and trig uses radians (`rad(45)` converts degrees). It parses to an AST and never runs code. Evaluation returns `{ ok: false, error }` instead of throwing, and publication checks each reachable slider combination.

## Publication proofs

Each template declares its family. Model checks the control domain and recomputes predictions. Formula models enumerate the product of reachable slider steps and event switches, and rule boards enumerate all fact choices. More than 4,096 combinations declines the instrument. Compare the initial state with the check inputs, holding sliders fixed for an event change. A drawing uses 320 × 200 coordinates. Its optional `when` selects a primitive before evaluating any coordinate, so a singular slice can have its own geometry.

Make verifies the reference construction. For slots, each card has a global ID, an acceptance flag and optional exclusions of cards in other slots. Any compatible selection of one accepted card per slot passes. The computed example is one such selection. Investigate checks distinguishable keys and exact, disjoint spans. Decide belongs to the simulation step.

New instruments quote teaching text verbatim in `basis`, one quote per result or key in field order. A rule board stores each quote in its rule instead. A quote can come from any teaching screen in the lesson. Question bases still point backward. A bad instrument quote blocks an activity or removes the optional exploration from its reading. Programs use their run as proof. The stored schema keeps the field optional for existing lessons.

## Validation

`validateActivity(content)` runs before publishing and returns `{ ok: true, content }` or `{ ok: false, issues }`. Issue codes: `invalidSchema`, `unknownTemplate`, `missingCheck`, `checkNotAllowed`, `missingInteraction` (nothing to move, order or find), `formulaFails`, `answerMismatch`, `missingDataSource`, `inconsistentFields` and `unknownAsset` (a base map that isn't in core's checked library, `base-maps.ts`). Messages say what to fix, for the writer's repair step.

## Code activities

HTML runs through the same parse5 fragment parser for publication and play. Its output is one opening tag or JSON-quoted trimmed text node per line, with two spaces of indentation per depth. Blank nodes and comments disappear. Markup is never mounted and scripts never execute.

Code runner, code tracer and SQL playground answers are computed by running the code, not taken from the writer. `verifyActivityPrograms` (in `programs/`, called by the lesson quality gate) runs a code runner's `solution` and requires `expectedOutput` to be exactly what it prints (and the starter code not to print it already), replays a code tracer's program and requires its trace to match the run, and runs a SQL playground's `solution` and requires the expected rows. Its issues use the validator's format, with `programFails` for code that errors, loops or floods. It grades those runs with `checkActivityAnswer`, so they pass exactly when a learner doing the same would.

The code-language registry supplies runtime metadata to the runner and syntax profiles to code listings, including languages with no runner. `GET /v1/code-languages` serves the public profiles and `pnpm openapi:generate` writes the same catalog beside each native contract. `pnpm openapi:check` checks both snapshots. The catalog's `requires` names scanner behaviors that affect token boundaries. A scanner that sees an unsupported requirement renders that profile as plain text, so a new boundary rule ships as a new requirement. An unlisted language uses the conservative fallback.

The cross-platform golden corpus is `packages/learn/src/code/fixtures/syntax-golden.json`. Each case has a source `code`, a fence `language` (possibly null), and an optional `suffix` appended by repeating its `text` a given `count`. The expected `lines` contain runs with a `kind` and an exclusive UTF-16 `end` offset within the line; offsets restart at zero on each line. Expect empty arrays for empty lines.

JavaScript, Python and SQL never run in the server's own process. Each batch goes to a separate Node process started with no environment variables, read access only to the runtimes' files, no child processes or workers and no code generation from strings; inside it JavaScript runs in QuickJS (`quickjs-wasi`), Python in Pyodide (loaded only when a lesson has Python) and SQL in sql.js, all WebAssembly, with network and host globals removed. Time and output limits are the player's (`program-limits.ts`), and the player's browser sandbox shares the console formatting (`console-values.ts`), SQL setup and Python error parsing, so the check and the player print the same program the same way. SQL has only SQLite's own functions (`log` is base 10), without sql.js's legacy extensions (`SQL_JS_CONFIG`). Every client runs queries on this same sql.js, the iPhone's worker included, since another SQLite build (Apple's system one) has other functions and syntax and rounds some math results differently, and answers are graded by exact rows.

## Engines with modes

A template is a generic engine, never one topic: the formula model covers calculators, physics simulations and what-if scenarios; lines and their crossing covers supply and demand, break-even and two equations; the combination grid covers Punnett squares, dice and times tables. When an engine's modes differ, its rules can depend on a screen's fields: `checksFor` narrows the check kinds, and `needsData` and `choicesNeedValues` take a function of the fields.

## Adding a template

1. Define it with `defineActivityTemplate` in the area file under `templates/`: `id`, a `description` for the writer's prompt ("Fills: ..."), the `fields` zod schema, the allowed `checks` and `needsData`.
2. Add the hooks its checks need: `expected` for `interaction`, `value` for `numeric` (and choices with values), `formulas` for anything the validator must sample, and `verify` for consistency rules, including a `missingInteraction` issue when there is nothing to do.
3. Add it to `activityTemplates` and `activityContentSchema` in `activity-templates.ts`.
4. Add a valid fixture to `activityContentFixtures` in `@zoonk/testing/fixtures/activity-contents` (the validator test won't compile without one for every template, and proves each one publishes) and a rejection case for its own rules in `validate-activity.unit.test.ts`. E2E lessons, the dev seed and evals reuse the same fixtures.
5. Build its renderer in `@zoonk/player` (see `packages/player/src/activities/README.md`). The player's registry is typed over every template id, so a template doesn't compile without a renderer and the writer can offer the whole catalog. Keep fields to what the AI writes: code draws what must be exact and computes the answers.

Server-run languages in `program-languages.ts` run in network-denied Vercel Sandbox forks. Each language has its own toolchain snapshot named `code-{language}-{hash}` from its install recipe, runner wrapper and smoke programs. Lesson publication uses the same commands and output limits to check the solution and starter code. A learner's run returns a run ID, and lesson checks and mistake practice grade the stdout Core measured for that learner and language.

Each learner's daily run ceiling applies even after they spend their AI budget. Runs count toward that budget when admitting the next AI start. Guests also draw from a shared daily pool and are asked to sign up when it runs out.

To provision selected bases locally, link the API project, run `vercel env pull` there, and run `pnpm --filter @zoonk/core sandbox:build cpp java` from the repository root. Leave out the language arguments to select all server-run languages. A fresh build installs and warms the toolchain, runs the smoke programs, and stops the base to produce its snapshot. A hello run must print `hello` with an empty error stream, and the invalid program must report both line 3 and that language's expected diagnostic message.

A base that hasn't passed a fork check gets one: it forks the base the way a learner's run does, repeats both smoke programs, and checks sudo, protected paths, setuid programs, network denial and time-outs. A failed check fails the command. A passed check is recorded on the base and isn't repeated; `sandbox-run-error.unit.test.ts` covers each language's error parsing without a fork. The checks don't time the toolchain: a compile or run only has to finish within the learner's own limit. CI runs this on PRs that touch the code runner and on every `main` and tag run, so a release only forks bases that passed ([deployments](../../../../../.github/DEPLOYMENTS.md)). Sandbox-language evals need the API project's OIDC token in the process environment. JavaScript, Python and SQL checks run locally without it.

Changing any of those names a new base, which CI builds, and a preview with a changed recipe builds its own instead of the one production forks. Before merging a toolchain update, recheck the published activities for that language (both solution and starter) against the new base. Keep superseded bases for rollbacks and previews. [The offline report](../../../../../.github/DEPLOYMENTS.md#report-unused-code-runner-bases-offline) checks deployment references and snapshot history.

To retire a server language from new lessons, add its ID to `RETIRED_RUNNERS`. Keep its registry entry and toolchain available permanently. Learners can open, run and grade existing steps, and staff can correct them in place.

Admin ranks missing runners under AI → Written by. A lesson counts once per language on its first save when a check, find-the-error or ordering exercise contains a tagged code block in a known language without an enabled runner. Only reviewed language names and aggregate counts are stored. Unknown tags, untagged code, repairs and earlier lessons are absent. This measures reading exercises, not individual requests. Check measured demand before proposing new toolchains.

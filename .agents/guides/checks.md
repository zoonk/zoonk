# Checks for a change

Which checks to run before a commit and before a PR is marked ready. CI is the full gate: every push to a PR runs all the quality checks, builds the apps no E2E suite builds (Admin and the blog) and runs every Vitest and E2E suite on GitHub's machines, replaying from turbo's cache the ones whose inputs passed before, so agents run locally only what the change needs, on the machine they share.

- **While you work:** the narrowest check that proves the step, such as the one regression test you're making pass. No hook formats, lints or tests after each edit: however fast the check, its output fills the context with problems in code that's still changing, so format and lint wait for the commit.
- **Before each commit, and on the final tree before a PR is marked ready:** `pnpm check`, then the tests, pages and devices `pnpm verify:diff --plan` prints for the change, once, after fixing everything the last round found, so a slow check doesn't run again for edits you could have batched. Report the checks and their results.
- **`pnpm check` is every static check, and CI runs the same command.** It writes the fixes a tool can make (package exports, API contracts, web catalogs, nonbreaking spaces, formatting), then reports every fault at once. It fails when it fixed something, so commit what it lists. A new static check goes in its list (`scripts/check/run.mts`), never in a workflow. In a lane that leaves translation to its lead, a missing translation is the one fault that can wait.
- **When merging the base into an open PR:** fetch the base first. List the conflicts with `git diff --name-only --diff-filter=U` before staging resolutions. Resolve them, run the focused checks for those files, and push for CI. A clean merge goes straight to CI.
- **A failing check is investigated and fixed, never rerun until green,** an intermittent one included. A failure the change didn't cause gets its own thread ([out-of-task finds](../../AGENTS.md#scope-and-completion)), except pre-existing `pnpm audit` advisories, which the weekly dependency update handles. `main` requires no up-to-date branch and has no merge queue, by choice: when two PRs that pass alone break `main` together, a small PR fixes `main` afterward, so don't propose either.
- Scope the checks to the behavior and contracts the change touches, including consumers and tests in files it didn't edit. When its reach is broad or unclear, run the containing suites.
- Repeat a passing check only for a later change it covers. For a timing, concurrency or fixture-isolation change, repeat the focused test to show it's stable.

Run commands from the repository root with pnpm 12. pnpm runs every script and `pnpm exec` on the Node.js that `devEngines` in the root `package.json` pins, whatever `node` your shell finds first, downloading it once per machine.

`pnpm verify:diff --plan` prints what the changed paths need, with the exact commands, what each needs running (a database, `pnpm start`, a device) and what to report; add `--base <base branch>` for a branch. Device-specific Apple changes also follow [Apple verification](../../apps/apple/AGENTS.md#verification).

Heavy commands take turns on a shared machine, and a busy one can run a branch's checks on GitHub instead ([sharing one machine](shared-machine.md)). How tests reach their databases is in [running tests locally](local-tests.md).

---
name: zoonk-test-prune
description: Use for the monthly low-value test review, or when asked to prune, trim or audit the test suite so CI runs faster and flakes less.
---

# Prune low-value tests

Every test costs CI time and can flake, and a suite that only grows ends up slow and noisy while catching nothing more. This review deletes the tests that miss [the keep bar](../zoonk-testing/SKILL.md#the-keep-bar), so what's left fails only for bugs we would fix.

## Window

Review the test files added or changed since the last pruning PR merged: take its merge commit with `gh pr list --state merged --search "delete low-value tests in:title" --limit 1 --json mergeCommit --jq '.[0].mergeCommit.oid'`, then list the test files that changed after it with `git diff --name-only --diff-filter=AMR <oid>..origin/main`: `*.test.*` and `*.spec.*` files, Swift files under `apps/apple/**/Zoonk*Tests/`, and Kotlin files under an Android `src/*test*/` or `src/*Test*/` folder. Read each listed file whole, since a new test's twin is often an older test in the same file. When the brief asks for the whole suite, review every test file.

Count the whole suite first and last (files, lines, test cases per workspace), so the report shows its trend between runs.

## Audit

- Judge each test against the keep bar: which realistic bug, one a learner, our data, our money or our security would suffer, does it catch that no other test does? Delete what fails, including twins at another layer and table rows, but only when a surviving test fails for the same defect: rows that reach one branch can still guard different conditions, such as another learner's goal and a paused one. When unsure whether a guard is the only one, search for its twin; if you still can't tell, keep it.
- Time goes where the slow files are, not where most tests are: run the baseline (below) first and give its slowest files, with their per-test durations, a pass of their own. There, a repeated case is judged by what it costs: a slow journey whose defect a fast test already fails for is the duplicate.
- Over about 8,000 lines, split the files among subagents by directory, so twins land in one batch ([orchestration](../../guides/orchestration.md)). Each one deletes by hand in its own files: whole tests, `describe` blocks left empty, table rows, whole files, then the imports, helpers and fixtures only those tests used. Nobody rewrites, merges or strengthens a kept test.
- **Over-cut review:** a reader from the other model family ([models](../../guides/models.md)) reads every cut in a keep-bar category (admission, auth and permissions, billing and AI spend, persistence, learner state, parsing, races, gates) and restores each one whose guard has no surviving twin.

## Clean up and verify

- Un-export what only deleted tests used and delete what nothing calls any more, so `pnpm knip` stays clean; update any list that names a deleted file (CI workflows, Vitest configs, the Xcode project).
- Run the affected suites in full, before and after, through `pnpm dev:queue`, with Vitest's JSON reporter, back to back on a quiet machine, so the PR shows tests and wall time before → after per workspace. Android's per-test times are in Gradle's JUnit XML (`build/test-results/`), Apple's in the run's result bundle (`xcrun xcresulttool get test-results tests --path <bundle>.xcresult`). A failure that also fails before the cuts is pre-existing: name it, and give it its own thread.
- Then follow [verify](../verify/SKILL.md) and [zoonk-pull-request](../zoonk-pull-request/SKILL.md). The PR title starts with `test(repo): delete low-value tests` so the next run finds it.

## Report

Tests and lines before → after, per workspace; wall time before → after; deletions per category; every restored guard and why; the suite's size against last month's report.

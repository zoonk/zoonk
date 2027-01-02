---
name: zoonk-prune
description: Use for the monthly prune of code and tests nobody needs, or when asked to remove slop, dead code or low-value tests, trim the test suite, or audit the codebase for them.
---

# Prune what nobody needs

Agents write all our code, and what they leave behind (copies, unused options, impossible branches, tests that can't fail for a reason) is read, copied and maintained by every agent after them. Once a month this review deletes it, files the bugs it meets, and then fixes what made agents write it.

## Window

Review what was added or changed since the last prune merged: take its commit with `git log origin/main --grep "^refactor(repo): remove code nobody needs" -1 --format=%H`, then `git diff --name-only --diff-filter=AMR <oid>..origin/main`. Read each listed source and test file whole, since the copy or twin of new code is often older code beside it. When the brief asks for the whole codebase, read all of it. A kind of test the keep bar never keeps (one that pins wording, or mocks our own code) goes from the whole suite, not only the window.

Count source lines, test lines and test cases per workspace first and last, so the report shows the trend between runs.

## Find

Over about 8,000 lines, split the files among readers by directory, so copies and twins land in one batch ([orchestration](../../guides/orchestration.md)). Readers only report: file, lines, what to do instead, and why nothing needs it. They look for:

- **Copies:** the same logic, query, piece or test setup written again, in the same words or others; a helper re-spelled beside the one that exists.
- **Unused reach:** an option or parameter no caller passes, or all pass alike; a field, prop, column or return value nobody reads; an export nothing imports.
- **Cases that can't happen:** a guard, fallback, retry or `catch` for a value the types, the schema or the caller already rule out; support for data or clients that never reached production.
- **Indirection:** a wrapper that only forwards, a type that renames another, a file that holds one line for one caller.
- **Slow checks:** when `pnpm ci:times` shows pull requests over [six minutes](../../guides/checks.md), what the jobs that end last spend it on.
- **Comments** the [guide](../../guides/comments.md) doesn't keep.
- **Tests that miss [the keep bar](../zoonk-testing/SKILL.md#the-keep-bar):** when it fails, what goes wrong for a learner? Delete one with no answer, whether or not another covers it. Delete a twin only when a surviving test fails for the same defect: rows that reach one branch can still guard different conditions, such as another learner's goal and a paused one. Judge the slowest files by what each case costs: a slow journey whose defect a fast test already fails for is the duplicate.

## Prove

Every finding goes to a second agent whose job is to show the code is needed, best from the other model family ([models](../../guides/models.md)). An import search isn't enough: it looks at config, entry points, scripts, workflows, names built at run time, stored data and its old versions, the installed Apple and Android apps, which call the API from outside this repository, and anything other people install. For a test it looks for the surviving twin, above all in admission, auth and permissions, billing and AI spend, persistence, learner state, parsing, races and gates.

Cut only what it fails to defend. When neither can tell, the code stays. When only production data can tell, the report names the question.

## Cut

- Work by hand, whole pieces at a time, then what only they used: imports, helpers, fixtures, exports, translations, and lists that name a deleted file (workflows, Vitest configs, the Xcode project). `pnpm knip` stays clean.
- Merging copies means one shared piece with every copy moved onto it, never a new layer beside them. Nobody strengthens a kept test.
- Behavior stays the same. A bug you meet is filed ([zoonk-github-issues](../zoonk-github-issues/SKILL.md)), a security hole privately, and neither is fixed here, so the owner can judge each.

## Stop the source

The prune is the last defense, not the only one. For each kind you deleted many of, find what made agents write it (a sentence in an instruction, a review habit, a tool that asks for proof) and fix that in the same PR, preferring a lint rule or a [`verify:diff`](../verify/SKILL.md) item, with the fix in its message, over a new sentence.

## Verify

Run the affected suites in full, before and after, through `pnpm dev:queue`, with Vitest's JSON reporter, so the PR shows tests and wall time before → after per workspace. Android's per-test times are in Gradle's JUnit XML (`build/test-results/`), Apple's in the run's result bundle (`xcrun xcresulttool get test-results tests --path <bundle>.xcresult`). A failure that also fails before the cuts is pre-existing: name it, and give it its own thread. Then follow [verify](../verify/SKILL.md) and [zoonk-pull-request](../zoonk-pull-request/SKILL.md). The PR title starts with `refactor(repo): remove code nobody needs`, so the next run finds it.

## Report

Lines and tests before → after per workspace, and against last month's; wall time before → after; cuts per kind; what made agents write each kind and what now stops it; what the second agent saved and why; the bugs filed; what waits on production data.

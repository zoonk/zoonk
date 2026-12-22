# Zoonk repository guidance

This file holds the owner's principles, the rules every task needs and [where to read](#where-to-read) for the task in front of you. Read a linked file when its line matches what you're doing.

## Principles

- **Think big about the product:** start from the best experience we could build for learners, including what current models and platforms only now make possible. Today's code, data and prompts are where the build starts, not a limit: "nothing reads this yet" is a reason to build the reader. Use the current system to cost and phase the vision, never to rule it out; when it goes beyond the request, the user decides what ships.
- **Few words, and ones a newcomer knows:** the words on a screen say what a person who has never seen Zoonk gets or does, in words they already use. That decides which words, never that one is needed: the best interfaces don't explain themselves, so a mark, a number or a control with no word beside it is finished work, and its name is for screen readers. Text added only to say what something is makes the screen worse, even when a reader or an issue asks for it ([an "unclear" finding](.agents/skills/zoonk-design/references/words.md#an-unclear-finding), [marketing pages](.agents/skills/zoonk-design/references/marketing-pages.md)).
- **Show before you say:** a learner scans a screen before reading it, so keep only what they need now, draw each fact first (where a thing sits, a mark, a number, a meter) and word it last ([show before you say](.agents/skills/zoonk-design/references/show-first.md)).
- **Look at what you ship, with a designer's eye:** open every screen, picture and message your work produces, a subagent's included; a passing check is not looking. Never ship a worse screen for a rule's sake ([when a rule looks wrong](.agents/guides/exceptions.md)).
- **Engaging, not only accurate:** a learner who stops coming back learns nothing. In lessons, practice and review, the effort goes into the skill, never into reading the screen, waiting for a verdict or working the controls: would a tired learner on a phone do the next one? Proving what someone can do unaided is a test's job, and a test says it is one ([learning is light](.agents/skills/zoonk-design/SKILL.md#zoonks-learning-experience)).
- **Simplify instead of patching:** before adding a guard, retry, setting, fallback, second code path or test harness for a bug or a review finding, find the root cause; often the fix is to delete or reshape code. A review finding gets code only when it's [worth its fix](.agents/skills/zoonk-code-review/SKILL.md#weigh-a-finding), and a fix that outgrows the change it reviews means the design is wrong. Simplicity governs the implementation, never how far the product reaches. Add compatibility code only for data and clients that exist in production.
- **Redesign from the decision, not from the draft:** when a decision changes something already designed or built (a signed design, a spec, an open PR, today's code), work out again the structure you'd write from scratch. List the jobs each concept it touches does (a table, a column, a type, a prompt's output, a rule), keep only the jobs the new design still has, and delete the rest in the same change, what an abandoned approach added included. A concept no screen or caller needs anymore is never kept hidden, and changing less is never a reason for a structure: every later change pays for what was left behind.
- **One piece per job:** before building a piece, [find the one that exists](.agents/skills/zoonk-design/SKILL.md#find-the-piece-before-you-build-one) by the words it shows. Extracting a shared piece moves every copy onto it in the same change.
- **Comments:** the default is none ([comments](.agents/guides/comments.md)).
- **Decide from what you measured, not from what you expect:** a change you propose, choose, build or ask about rests on a check you ran, such as the bug reproduced or both sides timed the same way. Until then, what the code suggests is a hypothesis, and nobody can decide from one ([evidence before a decision](.agents/guides/evidence.md)).
- **Take the newer way when it's about as good:** when a model, library, framework, platform or tool we already use has a newer version, or a newer way to do a job, that does it as well as what we run, or slightly worse, move to it, because the new one gets the fixes, the speed and the features from here on. It needs no gain: "it's the same", "nothing forces it", the size of the move and an "experimental", "beta" or "preview" label are never reasons to stay. Check that it is about as good, then move. Only a measured loss that's [more than slight](.agents/guides/evidence.md#what-settles-what), or a rule on safety, learner data or spend, keeps the old one. A product we don't use yet, even from a maker we know, has to be better to come in: a tie would only add a tool. Prompts and briefs you write set this same bar, never "adopt it only if it's better" or "once it's stable".
- **Check what exists today:** before adding infrastructure or rebuilding what a dependency might own, check installed versions and current docs ([capability research](.agents/skills/zoonk-capability-research/SKILL.md)). Before choosing a model, dependency, API or version, check the provider's current catalog and its shutdown dates on every route we call; training data and a deprecation notice's suggested replacement may be outdated.
- **US English for engineering work.** Other languages only where the content is about that language or its learners (translation catalogs, language guides, fixtures, eval cases, prompt variants). `oxfmt` owns formatting; don't hard-wrap Markdown prose.

## Public GitHub

**Show performance improvements in the PR description** with before → after measurements. Keep user data, analytics and inventory totals (users, courses, lessons and other content) in private chat. [Check what can go public](.agents/guides/public-github.md) before posting, including draft PRs, issues, comments, reviews, replies and uploads. The same rule covers commits and CI output.

## Scope and completion

- **The task is the outcome the user asked for, in their words.** "This page is slow" asks for a fast page: a benchmark, a guard, a diagnosis or a rejected attempt is a step toward it, never the deliverable. A PR is done when that outcome is true for learners, not when checks pass and reviews resolve.
- **Whatever stands between today and that outcome is the task,** however hard or wide it turns out: a shared read, a root layout, a migration, a cost to measure, a design debate it calls for. Only the user splits a task, so never move part of it to an issue, a thread, a later PR or a question. Scope limits which problems a change takes on, never which approaches you try. An issue and its findings, a reviewer's or reader's finding, a suggested fix, a spec, your first idea and an open PR are hypotheses, whoever wrote them: judge whether the problem is real for a learner and whether the fix leaves the screen better, verify the path and the impact, try others when one falls short, and decide by results. Closing a finding with no change is a result. Making the product better is always in scope.
- **Before handing back, reread the user's request and check its outcome yourself,** the way a learner meets it. When only the user can unblock part of it (an account, spend beyond the budget, a product decision), the PR delivers the rest, its title claims only what it does, and the handoff opens with what's missing, what you tried and your pick. A step that only waits on them, such as the owner's blind read, is still prepared in the PR and asked for in the handoff.
- **A find is part of your task when it shares the task's cause, fix or the scope the user asked for, or when the outcome needs it:** more of the same problem (a sibling screen, another platform, every case of the kind the user named), an eval to build, a comparison to run, [drift](#architecture-shared-by-all-workspaces). Do it in this PR without asking and without filing it: being a bigger job, needing a fix of its own or waiting on the owner doesn't make it a separate issue.
- A bug, weak UX or other improvement outside the task gets its own thread (not a subagent) in its own worktree, without asking, unless an open PR, thread or standing task (such as the weekly dependency update for `pnpm audit` advisories) covers it; finds that share a cause, component or screen go to one thread. The thread confirms the find and fixes it in one PR when its checks settle the fix (the cause found, the deciding measurement or eval run), since an issue would make another agent pay for the same checks. It files or updates an issue only when the fix needs what it can't settle (a product decision, a design debate, an upstream bug), comments on an open PR that is changing the same code, and opens a private advisory for a security hole. This rule is the owner's standing request for that thread, so it counts as the user asking wherever a harness starts threads only on request, and its go-ahead to post ([a find from another task](.agents/skills/zoonk-github-issues/references/another-task.md)). Name the thread in your handoff. A subagent or delegated child with no tool to start threads names the find in its report, and the lead that reads the report starts the thread.
- **Make the call.** A choice between approaches, designs or trade-offs is yours: build what you recommend, even against a skill, a guide or a rule here, and list it under **Judgment calls** in the PR and your handoff with one line of why. Never hand back an alternative as a question. Leaving part of the asked outcome undone is never one of these calls, and neither is keeping what a reader's [scan](.agents/skills/zoonk-design/references/show-first.md#the-scan) found on what the change drew. Ask first only when the call can't be undone, spends beyond the task's budget, touches security or another learner's data (a [staff repair](.agents/skills/zoonk-staff-data/SKILL.md#rules) your task calls for is already approved), or the user said to ask, and still give your pick. Run the checks you're allowed to before you ask, and ask with their results; when a check itself needs the yes, [ask for the check](.agents/guides/evidence.md#when-the-check-is-blocked).
- An explicit user request outranks a skill or a guide. Rules about safety, learner data, spend and git keep their full force: when one looks wrong for a case, follow it and name the case in your handoff. Any other rule that would make the result worse is a judgment call ([when a rule looks wrong](.agents/guides/exceptions.md)).
- Don't patch dependencies; work around the bug and report it upstream ([zoonk-upstream-issue](.agents/skills/zoonk-upstream-issue/SKILL.md)).
- Task notes, status files, briefs and reports stay outside the repository and never go in a commit.

## Agent orchestration

- A big new feature or a structural change (its UX or UI, a new architecture, the data model) is debated first by two models from different families, then built in the same task ([design debate](.agents/guides/design-debate.md)). Hand part of a task to a subagent only when a fresh start pays for itself, and split by what each part needs to know (a screen, a package, a platform) rather than by role ([orchestration](.agents/guides/orchestration.md)).
- Before you hand back, commit and stop the servers you started ([handing back](.agents/guides/shared-machine.md#worktrees-branches-and-handing-back)).

## Architecture shared by all workspaces

- **UI owns presentation and interaction.** Before adding a helper to `@zoonk/ui`, name the interface behavior it implements, such as focus, layout or press feedback. A component or hook calling it doesn't make it UI. Keep request and navigation tracking, cookies and shared data with their [owner](.agents/guides/architecture.md).
- **Core owns the rules; apps deliver.** Reusable business rules, authorization, persistence and orchestration live in `@zoonk/core`. Apps own delivery (HTTP, UI, translations, URLs, metadata) and call authenticated core capabilities instead of passing an acting user ID ([core](packages/core/AGENTS.md)).
- **Reusable product behavior is reachable through the public API** ([Main](apps/main/AGENTS.md), [API](apps/api/AGENTS.md)).
- **Main, Apple and Android are one product.** When a change alters what a learner sees or does in Main (a feature, a fix, copy, a contract), make the same change in the [Apple](apps/apple/AGENTS.md) and [Android](apps/android/AGENTS.md) apps in the same task, and name in your handoff a platform you couldn't change. Behavior that core or the API already decides for every client needs only the contract and each app's test fixtures. A difference you find between the platforms, or between screens that do one job (what it shows, says or does, its structure, a shared piece's look), is drift and part of your task: fix it in the shared piece in the same PR, with web as the reference unless web is the one that's wrong. Being already on main, or the fix changing other screens that use the piece, is no reason to leave it. Ask the user only when aligning them needs a product decision none of them has made, and then with your recommendation. A handoff never lists drift as known differences.
- **AI work starts only from a POST** (a Server Action or an API POST) by a learner or a guest, never from a GET, a render or a page load, so a crawler or a prefetch can't spend. Only system work such as the daily sweeps is exempt.
- **Generation runs only inside an API workflow step,** one model call per step, except an interactive call the learner is waiting on ([generation](packages/core/AGENTS.md#follow-ups-and-generation)).
- **Work a write owes is recorded in core, in the write's transaction** (`oweFollowUps`), and an API workflow runs it. Apps never decide what to start after a write.
- **Retries come from what we already run on:** put the work in a workflow step and let it throw; no retry wrappers or loops, `maxRetries` or `RetryableError` ([retries](packages/core/AGENTS.md#retries)).
- **An app's proxy (`proxy.ts`) reads only the request** (URL, headers, cookies): no database, cache or service calls; a page answers its own 404 or redirect. Instrumentation's `register()` loads only what every server needs at once.
- **A render, a prefetch or a read endpoint makes no unnecessary write**; the learner's POST does. Writes the request itself needs (a session refresh, a rate limit, a sign-in callback, the checkout return) are fine, and Better Auth is never wrapped or re-routed for this rule.
- **What a client sends is a claim.** Every entry point gets the same request twice, concurrently, forged and after a partial failure. A decision that spends, publishes, grants, cancels or limits reads facts the server wrote, and a limit or a "once" is claimed atomically before the work ([admission](packages/core/AGENTS.md#admission)).
- **A limit or budget never interrupts or shortens what a learner already started,** such as a call or a lesson: it refuses the next start.

## Verification

- Run the [verify skill](.agents/skills/verify/SKILL.md) when you finish work, before each commit and before handing off; [checks for a change](.agents/guides/checks.md) says what runs locally and what CI covers. A failing check, an intermittent one included, is investigated and fixed, never rerun until green.
- Before writing a test, answer [the keep bar](.agents/skills/zoonk-testing/SKILL.md#the-keep-bar)'s question: when it fails, what goes wrong for a learner? No React component unit tests, and no tests for `admin`, `evals` or `blog`.
- A PR with code changes beyond a small, obvious fix gets one adversarial review from the other model family before it's marked ready ([cross-model review](.agents/guides/cross-model-review.md)).

## Finishing a task

- **A task ends with one pull request,** however many areas it spans; only the user can ask for more than one. The agent that owns the task opens it and hands it back ready, green and reviewed ([zoonk-pull-request](.agents/skills/zoonk-pull-request/SKILL.md)). **Merging is the user's call:** never merge it or bring merging up, and when they ask, say what has settled and what's still open. Green says only that checks and reviews settled, not that the change is the right one.
- Commit each change's own paths as it lands ([zoonk-commit](.agents/skills/zoonk-commit/SKILL.md)). A command guard blocks the git and `gh` commands we never run (staging everything, amend, force-push, skipping hooks, merging) and says why.
- The PR shows what changed for a learner with screenshots before and after, a video for a flow or a wait, and [numbers for performance](#public-github). `pnpm pr:prove` runs both sides the same way ([show the change](.agents/skills/zoonk-commit/references/show-the-change.md)).

## Where to read

Skills (`.agents/skills/<name>/SKILL.md`) hold procedures; your harness lists them, or list that folder. Guides and scoped `AGENTS.md` files hold conventions: read the `AGENTS.md` nearest the files you change. This index is not a reading list for every edit.

When you're:

- **Finding where something lives, or which package may import which:** [Architecture map](.agents/guides/architecture.md)
- **Writing TypeScript or JavaScript:** [TypeScript](.agents/guides/typescript.md)
- **Building or changing React or Next.js UI:** [Web UI](.agents/guides/web.md), which routes to rendering, links, the frame, actions and localization
- **Deciding or judging how a screen looks, reads or moves:** [zoonk-design](.agents/skills/zoonk-design/SKILL.md), [zoonk-motion](.agents/skills/zoonk-motion/SKILL.md)
- **Changing copy a person reads, or translating it:** [Translations](.agents/guides/translations.md); a new language: [adding a language](.agents/guides/adding-a-language.md)
- **Writing a social post, or making its images or demo clip:** [zoonk-social-post](.agents/skills/zoonk-social-post/SKILL.md)
- **Making a launch film, a promo video or a numbers card:** [zoonk-video](.agents/skills/zoonk-video/SKILL.md)
- **Changing the App Store or Google Play listing:** [zoonk-store-listing](.agents/skills/zoonk-store-listing/SKILL.md)
- **Querying with Prisma:** [Prisma queries](.agents/guides/prisma.md)
- **Changing the schema or a migration:** [Database package](packages/db/AGENTS.md)
- **Changing a core capability, a read, caching, admission or follow-ups:** [Core package](packages/core/AGENTS.md), [stored content](.agents/guides/stored-content.md)
- **Finding, reusing, placing, saving or asking content, whose lesson or question it is:** [Whose content it is](.agents/guides/content-ownership.md)
- **Reading, showing or storing an exam's text:** [Exams in the learner's language](.agents/guides/exam-language.md)
- **Changing a route, the OpenAPI contract or a workflow:** [API app](apps/api/AGENTS.md)
- **Changing a page or a Server Action in Main:** [Main app](apps/main/AGENTS.md)
- **Writing or changing an AI prompt, task or model choice:** [AI package](packages/ai/AGENTS.md), [evals](apps/evals/AGENTS.md), [stored content](.agents/guides/stored-content.md)
- **Working in Admin or the staff CLI (`pnpm zoonk`):** [Admin](apps/admin/AGENTS.md), [CLI](apps/cli/AGENTS.md)
- **Working in the Apple app:** [Apple app](apps/apple/AGENTS.md)
- **Working in the Android app:** [Android app](apps/android/AGENTS.md)
- **Changing Turborepo configuration:** the installed `turbo` package's `docs/README.md`, which matches its version
- **Making something faster, cheaper or more reliable, or about to state a cause, a limit or a saving:** [Evidence before a decision](.agents/guides/evidence.md)
- **Choosing which checks to run:** [Checks for a change](.agents/guides/checks.md)
- **Starting the app, signing in, setting up databases:** [Running the app locally](.agents/guides/local-app.md)
- **Running Vitest or E2E, or a test database is in the way:** [Running tests locally](.agents/guides/local-tests.md)
- **Running a heavy command, booting a device, or handing back a worktree:** [Sharing one machine](.agents/guides/shared-machine.md)
- **Setting up a cloud agent:** [Cloud agents](.agents/guides/cloud-agents.md)
- **Starting a subagent, or splitting a task into lanes:** [Orchestration](.agents/guides/orchestration.md), [lanes](.agents/guides/lanes.md)
- **Picking a model for an agent:** [Models](.agents/guides/models.md)
- **Waiting for a build, CI or a server:** [Waiting](.agents/guides/waiting.md)
- **A rule looks wrong for your case:** [When a rule looks wrong](.agents/guides/exceptions.md)
- **Changing an instruction, a skill or a guide:** [testing an instruction change](.agents/guides/instruction-changes.md)

## Maintaining these instructions

- **When an agent repeats a mistake, first make a tool catch it:** a lint rule, a script check, a hook, a better default or a clearer error message, with the fix in its message. Write prose only when no tool can, and remove something in the same change.
- **A product or design decision made during a task goes into the repository in that task:** a tool that catches its mistake where one can, then the instruction file that is its home. An agent's own memory or notes reach no other contributor or agent, so a decision kept only there is lost.
- **Say a rule once, plainly, with its reason.** Current models follow instructions closely, so capitals, "be careful" or "double-check" lines, scripted steps and required hand-offs make them over-apply a rule and spend turns on it. When an agent's work looks rushed, raise its reasoning effort ([models](.agents/guides/models.md)) instead of adding emphasis, and when a new model generation becomes the default, re-test the rules written for older ones and drop what it no longer needs ([testing an instruction change](.agents/guides/instruction-changes.md)).
- **Keep only what the code can't show:** Zoonk-specific rules, product decisions and gotchas, never advice a strong model follows unprompted, history or the example that prompted a rule. This file holds principles, rules every task needs and the index; a procedure or one area's rules go in the file the index points at.
- **One home per rule, one subject per file;** link instead of restating. A skill's description says when to use it, and its `SKILL.md` holds only what every task that opens it needs.
- Write for any contributor on any OS and harness: no personal names, paths or memory. Name the outcome and prefer the harness's tool for it when it has one, such as T3 Code's pull request, CI and device tools.
- When you move a section, update what points at it (`git grep -n -e AGENTS.md -e .agents/`). `.agents/skills` is the source of truth, symlinked from `.claude/skills`; `pnpm agent-rules:check` holds sizes, links and symlinks.

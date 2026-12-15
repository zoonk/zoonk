---
name: verify
description: Use when work is finished, before calling it done, committing, or opening or updating a PR.
---

# Verify

Tests, types and lint prove what they exercise; using the change the way people will and measuring it proves it does what was meant. Run this loop when you finish work, before each commit and before handing off: pick the steps the change needs, run them, fix what fails, and report the evidence. In Claude Code this skill replaces the built-in `/verify`.

A check is a lead, and a guard against a fault coming back. A pass says what was measured holds, not that the work is good: look at what you made either way ([designer's eye](../../../AGENTS.md#principles)).

## 1. Size it to the change

Run `pnpm verify:diff --plan` (with `--base <base branch>` for the whole branch). It reads the changed paths and prints the checks to run before each commit and before the PR is marked ready, each with what it needs running (a database, `pnpm start`, a device) and what to report, then the questions a path can't answer. Answer each question: a yes adds the steps it names. A one-line copy fix and a new route don't need the same pass; a typecheck alone verifies neither.

What a path can't size:

- Copy, or a small visual tweak on one screen: measure that page at a phone and a laptop (`--viewports phone,laptop`), its [alignment](references/pages.md#alignment) passing; screens, flows and waits get every screen, their [scenarios](references/pages.md#scenarios) reached and every touched page [pressed](references/presses.md).
- Marking a PR ready takes the plan for the whole branch and, for a learner-visible change, step 7 and the [picture read](../zoonk-commit/references/picture-read.md). Merging the base into an open PR takes the [focused conflict checks](../../guides/checks.md).

## 2. Run the automated checks

Format, lint, typecheck and the affected tests for the change ([checks for a change](../../guides/checks.md)), then find the owner of every shared rule you touched and answer each item `pnpm verify:diff` lists: [automated checks](references/automated-checks.md).

## 3. Try the changed path end to end

In the [running app](references/running-app.md), do what the change is for. Finish the lesson, reload to see it saved and come back as the same learner. For each new or changed entry point, also [attack it](references/attack.md).

Fixtures can settle deterministic changes. When success depends on model behavior, including an eval's readers or checkers, run representative cases through the affected path end to end with live models within the task's authorization. Inspect the results, fix failures and rerun. Report actual spend, including experiments and failed attempts, and what remains unverified.

If a cap, a no-spend instruction or required approval blocks that check, ask the designated decision maker to authorize the smallest useful run as soon as you see the gap. Say what offline checks can't prove, what you've spent and what the run would cost. Honor the restriction until explicitly changed. The check stays open until verified.

## 4. Measure the pages

`pnpm verify:pages <path...>`, on `pnpm start`, loads each path on a phone, tablets, a laptop, a desktop and a wide screen, in light and dark. It fails on errors, layout shift, blank frames, slow paints, blocking, sideways scrolling, accessibility, misaligned shared pieces and a learner's data reaching someone else, and lists leads to look at. `pnpm verify:pages --help` has the flags; [measuring pages](references/pages.md) says how to read a result and what usually fixes each failure.

- Before you change a page, save a run of it; afterwards pass that folder as `--baseline`. Answer each line its report lists that a learner could read on one side and not the other: removed on purpose, or fixed.
- A still picture can't show a press, so before a PR every touched page runs with `--press`, which fails on what a press moves or draws over text ([presses](references/presses.md)).
- Narrow the run while you fix (`--viewports phone,laptop`), then run every screen once at the end.
- Fix a failure where it starts: an alignment failure in its shared piece, so every screen gets the fix.
- Open each page's contact sheets (`screens.png`, `paints.png`) whether the run passed or not, then a full screenshot where something looks off. A screen that passes and looks worse for a rule is a finding against the rule ([when a rule looks wrong](../../guides/exceptions.md)).
- On a busy machine the report marks timings inconclusive; counts and bytes still hold.

## 5. Review it with fresh eyes, sized to the risk

You can't unsee how you built the change. For anything beyond a small fix, review runs once on the branch before the PR is marked ready, in agents that didn't write it, started together, each given the diff range, the running app's URL and its checklist ([models](../../guides/models.md)). Start only what the diff calls for:

- **Code:** one adversarial review from the other model family, with the [principal engineer](references/review-engineer.md) checklist ([cross-model review](../../guides/cross-model-review.md)). It is the default, and for most changes the only review.
- **Security:** a [security researcher](references/security.md) only when the diff touches entry points (actions, routes, the API), auth, learner data, spend (model calls, uploads) or dependencies.
- **What a learner sees:** one UX reviewer on a design model, only when the change alters a screen, a flow or what a learner reads. It first reads step 7's numbered pictures blind, then walks the change as step 6's personas, with the [designer](references/review-designer.md) checklist, so one agent reads every screen once instead of separate readers.

Each tries to break the change and reports only what it can show or trace ([evidence before findings](../zoonk-code-review/SKILL.md#evidence-before-findings)). The builder [weighs](../zoonk-code-review/SKILL.md#weigh-a-finding) what they find and fixes what's worth it.

## 6. Walk it as learners

For anything a learner can notice, use the product as contrasting personas, a bad day included, from entry to outcome and back the next day ([zoonk-persona-walkthrough](../zoonk-persona-walkthrough/SKILL.md)). Use the screen, don't only look at it: is it clear, quick, honest and recoverable, and is anything there that needn't be? Before a PR, step 5's UX reviewer makes the walk that counts.

## 7. Capture and review every screen the branch touches

Faults get through in what nobody looked at: a size or a language nobody pictured, a state nothing reaches, a screen that imports a changed piece and was never reopened. So before a PR that changes what a learner sees, every screen the branch touches is pictured and read once, by step 5's UX reviewer. Size it to the change: a copy fix covers the screens that show the string, and a shared piece covers every screen that imports it. [Screen coverage](references/screen-coverage.md) has the steps.

## 8. Fix and run it again

Repeat a check when a later fix changes what it covers. Never loosen a budget or skip a check to pass: a budget is a product decision, so propose a change to it with the evidence. A finding you leave is named in the report with the reason.

## 9. Report the evidence

Say what you ran and what it returned, so nobody has to run it again:

- each check's command and result (counts, failures with their output), and your answer to every `verify:diff` item
- shared-rule searches: the owner, the consumers moved, and what stays separate and why
- what you did in the running app, with screenshot paths, and what each attack sent and caused
- the `verify:pages` report path, its failures and what you changed for them, and the key numbers (before and after for speed work)
- each review's findings and what you did about them, and the persona walk in that skill's format
- for screen coverage: the screens pictured at which sizes and languages, the rows you couldn't reach and why, the readers, each blocking cause with its fix, and the issues the rest went to
- every departure from a rule about looks, for the user to accept or overrule
- what you couldn't verify and why

"All checks pass" without the evidence isn't verification.

When a person (or you) catches the same fault on several screens, fix the instruction that asked for it first, then make the catch something the next agent finds: [grow the loop](references/grow-the-loop.md).

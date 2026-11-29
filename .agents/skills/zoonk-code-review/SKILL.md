---
name: zoonk-code-review
description: Use when asked to review a Zoonk diff, branch or pull request, or to judge review comments someone supplied.
---

# Zoonk code review

## Scope and evidence

Review every file in the requested diff and enough callers and contracts to understand the changed behavior. Fix confirmed bugs as the root instructions say, unless the review is findings-only; the skill doesn't authorize commits or posting.

Reconstruct the intended behavior from the request, not the implementation's explanation, and trace the assumptions it needs across callers, shared state and component boundaries: correct parts don't make a correct whole. A constructed reproduction proves its case only when its conditions are possible in this product. A follow-up review covers the fixes and every earlier conclusion a fix changed.

Classify concerns before reporting:

- **Real bug:** A reachable path violates the established product or repository contract with a concrete consequence.
- **Behavior-dependent:** The outcome depends on an unverified product rule, caller, environment, or deployment condition. State that condition and keep it separate from confirmed findings.
- **Non-bug:** Intentional, unreachable, speculative, or preference-only. Explain rejected supplied comments briefly; omit them from findings.

## Evidence before findings

Try to break the change rather than read it for flaws. A concern becomes a finding only with evidence:

- **Shown:** a request, a command or a screen in the running app that shows it, or a failing test. A read-only review puts the test in the finding, for the author to run and keep as the regression test.
- **Traced:** when it can't run here (a deploy window, a race only production timing hits), the path from an entry point (a route, an action, a tap, a workflow step) through each caller to the consequence, with a file and line at each hop.

Before reporting a race, stale state or a missing guard, look for what already prevents it: a lock, a unique constraint, a transaction, a component remounted by its key, the only caller. A concern with neither kind of evidence is behavior-dependent at best.

## Follow the changed behavior

Trace the areas the change reaches rather than running a fixed audit of every subsystem: product and correctness, architecture and simplicity, permissions and privacy, performance, data and workflows, UI and native behavior, the learner's experience, and test coverage. [Review areas](references/areas.md) says what to check in each and where to look things up.

## Checks and output

Start from `pnpm verify:diff --base <base>`, which lists the lines a principal engineer, a security researcher and a designer would each question; the verify skill's checklists for the [engineer](../verify/references/review-engineer.md), the [designer](../verify/references/review-designer.md) and the [security researcher](../verify/references/security.md) say how to check them. Use current CI results, and run local checks only to answer a concrete question or reproduce a defect (check-only commands in a read-only review).

Lead with actionable findings ordered by impact: P0 for immediate catastrophic impact, P1 for high-impact failures, P2 for functional or architectural defects, and P3 for small real defects. Severity describes impact, not certainty, and does not excuse leaving an authorized confirmed fix unfinished.

Each finding needs a title, a file and line, its reachable trigger, its consequence, its evidence, and the simplest fix direction when it isn't obvious. End with what was traced or exercised, which checks passed or failed, and what you couldn't check.

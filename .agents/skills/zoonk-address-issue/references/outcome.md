# Naming the outcome

What [addressing an issue](../SKILL.md#7-name-the-outcome) writes down before choosing an approach.

An issue's Desired outcome often names a fix (a check, a step, a setting), and a table of the options its author ruled out reads like a decision. Both are one person's first idea, written before anyone built it, and a PR that delivers them can still leave the learner where they were. So before you choose an approach, write down, outside the repository:

- **The case:** the learner the Problem describes. When the issue came from production, read their real case with [zoonk-staff-data](../../zoonk-staff-data/SKILL.md): what they asked, answered and got, and what they did next. Then write a synthetic case that keeps what matters about theirs, since their words and account stay out of fixtures, logs and the PR. Otherwise, the closest case you can reproduce.
- **What that learner gets once it's fixed,** worked out from the Problem and the case, not copied from the Desired outcome: what they see, do or learn. A mechanism ("placement is offered", "a check runs") isn't an outcome: ask what it's for until the answer is something the learner gets ("their first lessons start where what they know ends"). It covers everything the Problem says went wrong for them, a part the issue calls by design or out of reach included; only what [only the user can unblock](../../../../AGENTS.md#scope-and-completion) can be left undone.
- **Two or more approaches,** the issue's and at least one it didn't pick, with how much of that outcome each delivers on the case. Try to disprove the issue's first: picture it shipped and follow the case to what the learner meets (the lesson they read, the exercise they do), on every path, an optional step declined included, and name where it still fails them. A reason the issue gives for ruling an option out is a claim to check, like any other.

Build the approach that delivers the most of it, and say in the PR why when it isn't the issue's. When none delivers all of it alone, the task is still the whole outcome.

## Check it on the case

Before you mark the PR ready, run the synthetic case on the finished branch to the end state the learner reaches (the plan they open, the lesson they read, the answer they get), not just the first step your change adds, on each path they can take there (an optional step skipped as well as taken). Use it as that learner would, such as reading the first lessons and doing their exercises rather than counting them in the plan, and compare what you met with the outcome. In the PR body, the synthetic case and what went wrong for that learner are the `## Problem`, what the branch produced on it goes under `## Proof`, and a part it doesn't reach yet under `## Not in this change` ([the PR description](../../zoonk-commit/references/pr-description.md)). Whether it holds up is the [cross-model review](../../../guides/cross-model-review.md)'s call.

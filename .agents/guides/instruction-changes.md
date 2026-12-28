# Writing and testing instructions

What an instruction file holds, and how to check a change to one before you keep it. The root file's [two rules](../../AGENTS.md#maintaining-these-instructions) come first: a tool that catches the mistake beats a sentence, and a decision made in a task is recorded in the repository.

## Writing one

- **Say a rule once, plainly, with its reason.** Current models follow instructions closely, so capitals, "be careful" or "double-check" lines, scripted steps and required hand-offs make them over-apply a rule and spend turns on it. When an agent's work looks rushed, raise its reasoning effort ([models](models.md)) instead of adding emphasis.
- **Keep only what the code can't show:** Zoonk-specific rules, product decisions and gotchas, never a walkthrough of how a script or component works, advice a strong model follows unprompted, history or the example that prompted a rule.
- **Leave out what goes stale without anyone noticing:** how long a build took, how much faster or bigger something got, which release or day it happened in, what an experiment returned. Say what it means for the next task ("continuing from an old build is slower than starting over") and put the numbers in the pull request that made the decision, when they [can go public](public-github.md). A number stays when it's the rule itself: a design value, a limit, a threshold, a budget. This covers every Markdown file agents read, such as a README or `.github/DEPLOYMENTS.md`, and code comments.
- **One home per rule, one subject per file;** link instead of restating. The root file loads in every session and every subagent, so it holds only principles, rules every task needs and the index; a procedure or one area's rules go in the file the index points at. A skill's description says when to use it, and its `SKILL.md` holds only what every task that opens it needs.
- Write for any contributor on any OS and harness: no personal names, paths or memory. Name the outcome and prefer the harness's tool for it when it has one, such as T3 Code's pull request, CI and device tools.
- When you move a section, update what points at it (`git grep -n -e AGENTS.md -e .agents/`). `.agents/skills` is the source of truth, symlinked from `.claude/skills`; `pnpm agent-rules:check` holds sizes, links and symlinks.

## When a new model generation becomes the default

Re-test the rules written for the older one and drop what it no longer needs. Read the maker's guide for the model as claims to check here: measure what our own sessions do first (which checks they run and repeat, how much of these files they read, how many agents they start), since a habit a guide warns about may not show up here, and a rule added for it costs every task.

## Testing a change

A rule that reads well isn't evidence: run agents on the old and new text and compare what they make and what it cost them.

`pnpm agents:eval` does this for the mistakes agents repeat most: it runs them on tasks that used to fail, with this checkout's instructions, hooks and commands, and scores what they did ([agent evals](../../scripts/agents/evals/README.md)). Run its baseline and your change on the cases yours could touch, and add a case for the mistake you're fixing. For anything it doesn't cover:

1. Start the baseline agents before any edit, and leave the files they read alone until they finish, since children that share the lead's checkout read its files.
2. Give every round the same brief with no hint of the hypothesis, read-only on the repository and writing only to a run folder outside it. Repeat a task to see the variance, and treat a difference smaller than it as no result.
3. Include tasks beyond the case that prompted the change, so the rule isn't fitted to it. To test removing a rule, include the failure it was written for: tasks that pass either way can't show the removal is safe.
4. Change one rule per comparison, so a gain or a loss points at its cause.
5. Have blind judges compare pairs in random order, with the key kept from them, against the user's own words. Give fresh readers of each version the same pictures, including ones that should pass.
6. Count the cost beside the quality: agents started, turns and tokens per finished task. A rule that adds checks, hand-offs or turns without better work is a loss.

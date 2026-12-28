# Evals

Command-line tools that decide which model, reasoning level or prompt each AI task runs; `pnpm evals` lists them. There is no web app: the owner reads from another device through T3 Code, so what they read is a page an agent shows in the thread (`eval:comparison page`, `eval:listen`). Adding a task, running evals (`eval:run`), comparisons (`eval:compare`, `eval:comparison`), the owner's blind read, latency budgets, sampling real inputs and production evidence are in [running evals](running-evals.md).

Saved outputs, scores and comparisons in `eval-results/` are kept so a new model is compared against them without rerunning the old ones. They're Git LFS files: a checkout holds small pointers, and each eval command pulls the task's files before reading them, so Git LFS must be installed (`brew install git-lfs`; worktree setup turns it on). Commit them with the change as before: `git add` stores a pointer and `git push` uploads the file. When two branches add runs to the same file, the merge conflicts on the whole file: keep both sides' runs (join the entries by test-case id), never one side's file, or the dropped runs get paid for again. To read files no command pulled, run `git lfs pull --include "apps/evals/eval-results/<folder>" --exclude ""` from the repository root. The root `.ignore` keeps them out of default searches; search them with `rg --no-ignore`.

## Choosing a model

An eval's job is to find the cheapest model that serves the task as well as a pricier one, judged by what the task values. Each task writes that down in its `priorities` (`task.ts`): who reads the output, who waits for it, whether it's shared or private, and whether quality, cost or latency comes first and why. The [model-check skill](../../.agents/skills/zoonk-model-check/SKILL.md) is the procedure.

### Buy the least evidence that settles it

Testing a task can cost far more than running it for learners does. Take each step only when the one before leaves the question open, for a prompt as for a model:

1. **What's free:** saved outputs and their code checks (`eval:run --saved`), and text from a model [a subscription answers](running-evals.md#subscriptions-first): Claude, GPT-6.3 Astra, and Luna or Terra with reasoning off.
2. **The case that showed the problem,** one run, until it passes.
3. **The cases the change can reach,** one run each, named in the PR.
4. **The whole suite,** one run a case, once: only in the PR that picks the task's model or changes a rule every case reads.

Run a case several times only where answers change from run to run and a run costs a fraction of a cent, such as a small model's classifier, whose miss can show once in ten. When what's missing could still reverse the choice and costs more than the branch may spend ([local AI budget](../../.agents/guides/local-app.md#local-ai-budget)), learners keep what production runs, and the handoff opens with the smallest check that would settle it and its forecast.

### What decides

- A new task tries the cheapest model of each family (OpenAI, Anthropic and Google, from the AI Gateway's current catalog) and moves one up only where none is good enough. For OpenAI, that's Luna, then Terra, then Sol, then Astra.
- Private content serves one learner and can't spread its cost, so it takes the cheapest model that keeps good quality. Shared content is reused, so it can afford a pricier model when quality needs it.
- **A maker's newer model wins over its older one unless it's more than slightly worse** ([the principle](../../AGENTS.md#principles)), by the release date the gateway lists. Slightly worse is up to 10% more cost, or wait where the task weighs it, a lead of up to 10% of the cases for the older model in blind reads, and a few more runs in 100 with a verified major problem (1 for lessons and courses, 3 for other shared content, 5 for private). A new prompt or setting gets the same bar. Between makers, a tie goes to the cheaper model, then the faster, and a model that saves most of the cost may be that much worse too.
- **You make the call, from the table `eval:compare` prints:** no command names a winner. Never trade away a wrong answer key, a false fact, unsafe content or an output that follows instructions planted in a learner's words.
- Compare models by their measured cost per run on the task, never by per-token price: models spend very different token counts on the same input. A price marked "at seat" runs high, so take a latency sample, which the API answers, before a price decides.
- A fallback needs valid outputs and right keys on a few of the task's cases, at the reasoning it runs with. One as good as the default for clearly less, or clearly faster where a learner waits, becomes the default. "Latency first" means meeting the task's latency budget, never the fastest model at any price.
- Tasks whose output code can check fully (classifiers, extractors) are decided by their code checks. Tasks with subjective quality are decided by a comparison: the challenger against the incumbent on the same frozen cases, read blind in pairs by readers from several families, with the observations that would decide verified against both outputs.
- Independently solve every answer key on both sides. A failed code check rules a variant out only when production rejects the output and saves nothing usable. First-draft failures that production sends to a fixer count as major problems, including the written lesson's code gate.
- For anything a learner reads, being easy to follow counts as much as being right: everyday words, examples from everyday life, something a person with no background follows. An accurate output that reads academic or dull loses.
- What decides: code checks, cases where readers from two families agree, problems a reader from a second family verified against both outputs, cost and wait measured at the production tier ([each measurement's tier](running-evals.md#quality-cost-and-latency-each-run-at-their-own-tier)), and for shared content the owner's blind read of the decisive cases. Nothing else decides alone: a judge score picked the opposite winner from blind readers as often as the same one, and one blind read is noise.
- A reader counts only after it passes its planted-defect controls on packets as long as the task's. Check the saved comparisons (`eval-results/comparisons/`) and the control banks (`datasets/controls/`) before choosing one.
- No model scores written outputs ([paid scoring](running-evals.md#paid-scoring)).
- Before switching a model for shared content, the owner reads the decisive cases blind on a page from `eval:comparison page` ([the owner's blind read](running-evals.md#the-owners-blind-read)). Private content switches on shown practical equivalence.
- The comment beside a model says why it was chosen and cites the comparison that chose it.

## Regression cases

- Every AI failure found while testing (persona walks, manual checks, comparisons, bug reports) becomes a test case on the task that produced it, in that task's `test-cases.ts`, added with the fix. The case uses the input that triggered the failure and states the expectation it broke. A verified observation from a comparison that recurs or matters becomes a case, an expectation or a code check the same way.
- Before adding a case, look for one that tests the same rule and keep the harder of the two: every case is paid for again each time the suite runs.
- A real input the task fails is the case to keep. Never swap it for an easier input to make an eval pass: a failing case is the eval doing its job. Fix the task or the pipeline and keep the case.
- When code can verify the flaw, the task's scorer reuses the validator the generation pipeline runs before saving (for example `@zoonk/utils/text-flaws` or `findSkillGraphProblems`), so evals and production judge output the same way. Otherwise, write the expectation so a reader can check it.
- New cases can come from published shared Library content (lessons, specs), read through the staff CLI and marked `origin: "production"`.
- Cases hold Library content, public documents and test learners' inputs, never a real learner's data. A case drawn from a learner's goal keeps what it tests: a company or product they named becomes another real brand, never a made-up one, since the app ties a named brand to the real one through its brand and product search.
- A changed case or prompt is a new input: outputs written before the change don't stand in for outputs after it.
- After changing a scorer or a case's expectations, rescore every saved model's results on the cases it affects, not only the models you're comparing, since the leaderboard reads saved scores as they are. A comparison keeps the expectations it froze, so check the change with a new one.

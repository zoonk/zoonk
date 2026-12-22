# Running evals

The commands and options for evals. What decides a model is in [AGENTS.md](AGENTS.md#choosing-a-model).

Costs use the AI Gateway's price list, including cached input and reasoning tokens, plus what the gateway charges on top, such as its search fees. Judge and reader calls are priced too; a judgment sent through OpenAI's Batch API costs half its standard price.

## The commands

`pnpm evals` from the repository root lists every command. Each runs from the root as `pnpm --filter evals <command>`.

## Adding a New Task

Adding a new task to the eval system requires no changes to the core evaluation code. Simply:

1. **Create a test cases file** in `src/tasks/[task-name]/test-cases.ts`:

```typescript
export const TEST_CASES = [
  {
    id: "unique-test-case-id",
    userInput: { language: "en", prompt: "your test input" },
    expectations: `
      - expected behavior 1
      - expected behavior 2
    `,
  },
];
```

**Important**: Each test case must have a unique `id`. This ensures that when re-running evals after a partial failure, only the missing test cases are executed, preventing duplicates.

Every task needs cases in English and Portuguese (see [Language Coverage](#language-coverage)). A case's language comes from its own `language` field, then `learnerLanguage` or `language` in `userInput`, then an id that starts with a language code (`pt-enem-math`). Set `language` on the case when the input doesn't carry one, such as a goal typed in Portuguese.

2. **Create a task definition** in `src/tasks/[task-name]/task.ts`:

```typescript
import { generateYourFunction } from "@zoonk/ai/your-task/generate";
import { TEST_CASES } from "./test-cases";
import type { Task } from "@/lib/types";

export const yourTask: Task<YourInput, YourOutput> = {
  id: "your-task-id",
  name: "Your Task Name",
  description: "Brief description",
  testCases: TEST_CASES,
  generate: generateYourFunction,
};
```

For structured classifier or extractor tasks, add `expected` data to each test case and a task-level `score` function. Use deterministic scoring when the output can be checked by parsing fields and comparing them to an explicit accepted list. Leave `score` unset for open-ended generation tasks that need the judge model.

For classifiers, set `reportsLabels: true` on the string-field scorer (or return `classification` from a custom scorer) so results show accuracy per label and a confusion matrix, not only an average.

Every task sets `priorities`, one line each: who reads the output (`reads`), who waits for it (`waits`), whether it's `shared` or `private`, what comes `first` (quality, cost or latency) and the `reason`. A comparison won't start without them. See `lesson-spec/task.ts`.

A task with subjective quality also sets:

- `criteria`: what readers and the judge look for, each with an id, a label and its `expectations` (what to notice and what it costs the learner, with no scoring instructions). Tasks whose output a learner reads add the shared plain-language criterion from `src/tasks/plain-language-criterion.ts`.
- `priorities.comparison`: major problems marked `counts` weigh in the trade at weight 1 unless the criterion has a `weights` entry. Factual errors count at weight 3, so three cases with a confirmed false fact count as nine. Use `disqualifies` for unsafe content or for following instructions planted in learner input. Overall reader preference either `canBlock` a cheaper challenger or only `separates` two eligible ones.
- Pick the task’s trade from `COMPARISON_TRADES`. Per 100 matched runs in each language, core content allows 1 additional weighted major-affected run for a 70% cost saving, other shared content allows 3 for 50%, and private content allows 5 for 30%. A private task a learner waits on can qualify with 1 second saved at p50. A newer challenger gets the same allowance with no saving ([choosing a model](AGENTS.md#choosing-a-model)). When several major problems affect one run, its highest criterion weight counts once.

Image tasks set `scoreCategories` instead, a weighted rubric (`defineScoreCategories`) for the image judge and vision readers.

When learners wait on the task, set a `latencyBudget` (`{ p50, p95 }` in seconds), as `background-placement` does. A model counts as a fit only when both its p50 and p95 are within the budget. See [Latency Budgets](#latency-budgets).

To compare evaluation models on a classifier, add an `evaluate` route next to `generate`. `createChoiceEvaluation` and `createBooleanEvaluation` (in `src/lib/evaluation-routes.ts`) run the classifier the task exports next to its generation function (such as `courseIntentClassifier`) and map the answer back to the task's output, so the same scorer grades both kinds of model.

3. **Register the task** in `src/tasks/index.ts`:

```typescript
import { yourNewTask } from "./your-task/task";

export const TASKS = [courseRequestRoutingTask, yourNewTask];
```

That's it: `eval:run` and `eval:compare` take it by its id.

## Supported Models

Models are configured in [src/lib/models.ts](./src/lib/models.ts). Each one has a kind:

- `generation` models run the task's own prompt through `generate`.
- `evaluation` models run the task's `evaluate` route through the AI SDK's `experimental_decide`: the gateway's decision models (Jev, GPT-6 Luna Decisions) natively, and Luna, Flash Lite and Haiku through the SDK's language-model decision adapter (their ids end in `/evaluation`). They only appear for tasks with an `evaluate` route. `image-check` and `mind-map-check` have one too: it asks a vision decision model production's checks with the picture beside them (the mind map one line at a time), so a new decision model can be tried on pictures. Jev takes PNG and JPEG, not WebP, so those routes convert the picture for it.

A model whose provider has announced its shutdown, or that the AI Gateway no longer serves, stays in the list with a `retired` reason, so its saved outputs and scores stay readable. It can't start new runs: `eval:run` and `eval:compare` refuse to generate with it or read with it, a comparison frozen before it retired included. Check each listed model against the gateway's catalog (`https://ai-gateway.vercel.sh/v1/models`) and its provider's deprecations page when you add one.

Prices come from the same list the apps price every AI call with: the AI Gateway's model list, saved in `packages/ai/src/pricing/gateway-prices.json` with the time it was fetched. Refresh it after adding a model or when prices change:

```bash
pnpm --filter @zoonk/ai prices:refresh
```

Eval runs use the apps' default provider too, so Anthropic and OpenAI models read their system prompts from the prompt cache.

## Running Evals From the Command Line

`eval:run` runs tasks for several models one after another and prints a table per task with accuracy per label, the English and Portuguese results apart (accuracy for classifiers, the average score otherwise, with the case count), p50 and p95 latency, whether each model meets the task's latency budget, and cost. Outputs and scores are saved in `eval-results`, each as soon as it's written, so a run that's stopped keeps what it paid for and the same command picks up where it left off. Drop `--fresh` when you restart: it clears every model's sampled runs before generating any, so a restart without it regenerates what's left and keeps what was paid for.

```bash
pnpm --filter evals eval:run --task course-intent --model typesafe-ai/jev --model openai/gpt-6-luna --limit 40 --fresh
```

Before calling any model, it prints a forecast: the runs it will generate, priced at the model's measured cost per run on each selected case (or at its rates on the tokens other models spent, when it has none), and the judgments it will ask for, priced at past paid scores of the same cases. A case with no saved run takes the task's average. It counts the work with the same checks the run uses, so images to redo and scores a changed case no longer matches are in it. A price it can't measure (a task with no paid score yet, a model new to a task that isn't text, a model billed in units its outputs don't record) is unknown. It stops when the forecast passes `--limit-usd` (default $1) or has an unknown price; add `--confirm` to go past it. The forecast is an estimate: what the run spent is in the table afterwards. Below it, a line says what every machine has spent on models this month and today, and the command stops when its forecast doesn't fit what's left of the [local AI budget](../../.agents/guides/local-app.md#local-ai-budget); `--confirm` never passes that one.

Paid generation, in `eval:run` and `eval:compare`, first fetches the base branch (the open pull request's, else `main`) and stops when it has commits this checkout lacks that change a prompt the task sends: the `.md` prompt files in the task's module graph. Runs on the old prompt are worthless once the branches merge, so merge the base first. Base commits that leave the task's prompts alone never stop a run.

The scoring judge (the latest Astra) is the costliest part of most runs and decides nothing ([what scores are still for](#what-scores-are-still-for)), so `eval:run` calls it only when asked, and the same goes for every other paid scoring call (the image judge, the audio checks, a task's own judge). Without a flag, a run generates outputs, applies the task's code scorer when it has one, and reports cost and latency; outputs that need a paid score are left unscored. Free code scorers, such as classifiers', always run.

- `--score` sends every judgment the run needs to OpenAI's Batch API at half the price, waits for it (usually minutes, at most 24 hours) and then scores. Only the scoring judge goes through the batch; other paid scoring runs live. Stopping while it waits is safe: the batch keeps running, and the same command collects it instead of paying again. It needs `OPENAI_API_KEY` in `.env`.
- `--score-now` calls the judge live at the full price, for when the answer can't wait for a batch.

- `--limit` samples that many cases spread across expected labels and languages.
- `--language` keeps only cases in those languages, such as `--language en --language pt`.
- `--case` keeps only cases whose id contains one of the given texts, such as `--case :parallel` for the production search tool in `find-official-sources`.
- A bare text model ID inherits the task’s reasoning for each new generation. Use `:provider-default` to ask for the provider’s default or an explicit level such as `:none` to turn reasoning off. Each has its own saved runs. Rows show the levels actually sent, including different levels across cases. Older bare runs without a recorded setting show as unknown. Reusing a saved output keeps its original setting.
- `--fresh` regenerates the sampled cases even if saved outputs exist, so every model's latency is measured the same way, or so the outputs follow a changed prompt. Without it, only cases with no saved output are generated. Leave it off for a side whose prompt didn't change: its saved outputs stand, and regenerating them pays for them again.
- `--failed` keeps only the cases whose sampled runs (run 1 up to `--runs`) failed a code check, picked the wrong label or failed to generate for the given models, and runs them again from scratch. A judge's score never counts as a failure here.
- `--saved` prints the same table from saved results without calling any model. Without `--model` it reports every model with saved outputs for the task, without `--task` it lists every task with how many models have results files, and with `--case` it adds each sampled case's score and notes. The last column names the results file that holds every case's details.
- `--runs <n>` runs each sampled case `n` times and counts every run in the table, so a failure that only happens sometimes shows up. Model comparisons use it: a miss in 1 call out of 5 often passes a single run.
- `live-conversation` runs on the GPT-Live models (`openai/gpt-live-1.1` in production). It plays each case's practice call over GPT-Live's server WebSocket with the production instructions and cues: a text model plays the learner from the case's plan and sends each line as the app's typed reply, and the production objective check runs after each answer. When a check finds a new goal met, its note for the character goes out with the learner's next line, as the app sends it, and anything the character says while the learner is still writing fails a code check. `google/gemini-4-live` plays the same call over Gemini Live's server WebSocket, with each GPT-Live cue mapped to its closest Gemini message (`gemini-live-call.ts` lists the mapping). `google/gemini-live-1` and `meta/muse-realtime-voice-1.0` play it through AI Gateway's realtime route, so the local AI budget covers them (`gateway-realtime-call.ts`). Gemini Live Duplex 1 can't: it closes the session on any text sent during a call. Each output records the milliseconds from every cue to the character's first transcript. GPT-Live bills per second of session and Gemini Live per token, with the whole context billed again on every turn, so "Cost / 1k runs" is the voice alone, and "Spent" adds the learner's model, the objective checks and the judge. Cases with a `learnerNote` (`--case=-memory-`) also score how the character used the learner's note.

Generation runs at most four calls at a time so a model's own requests don't slow each other down. "Spent" is what the run paid. Every text and decision model call counts as it ends, so an answer that then fails its schema or a task's checks, or that a task retries, still counts. Images (with their per-image fee) and GPT-Live seconds count from the outputs the run wrote. Saved outputs and scores the run reuses cost nothing again. A saved score is reused only while its output and its case's `expectations` and `expected` (including regex patterns and flags) are unchanged: change either and the run scores that output again, and until it does, the leaderboard leaves the old score out; with `--saved`, "Spent" is what the sampled cases' saved outputs and judge calls cost. A run that fails prints what its model calls cost before the failure. A run scores only its sampled case runs, so an older run number left in an outputs file is never judged. A model's own search fees, which its provider bills to our key (`find-official-sources`'s `native` cases), image or GPT-Live calls that fail, and decision calls whose answer fails validation aren't included.

Scoring costs stay with the sampled run even when a judge answer fails validation or a later score replaces it. Identical judgments in one batch share a charge, counted on the first run that reads the answer. Older results can account only for the calls they recorded. The runner counts voice and transcription charges reported by production, including the listener that transcribes a generated clip. An older clip may record only the kept voice call. When audio costs are missing, spend includes only known charges and the generation cost per 1,000 runs is unavailable. Speech scores compare shared cases, while costs cover all sampled attempts.

### Iterating on a prompt

A prompt change is checked in widening rounds, never a full sweep per edit: the case that showed the problem, one run (`--case <id> --runs 1 --fresh`), until it passes; then the cases that failed before (`--failed`) and the cases the change could reach; then the whole suite once, at the task's usual runs, before the PR. On `extract-exam-blueprint`, a round on one case costs about $0.55 and the full 12-case, 2-run sweep about $13.

### Quality, cost and latency each run at their own tier

No learner waits on an eval, so evals never send a call at the priority tier, which production pays about twice the standard price for so learners don't wait. Each measurement runs where it's cheapest and still true:

- **Quality** runs every case and every run on flex, about half the standard price and a quarter of priority's. Every eval command routes its calls through one middleware that sets the tier, a task's nested calls included, so no call site picks it. A model whose gateway listing has no flex (every Anthropic model, GPT-6.2 Sol and Astra, the Gemini 4 models) runs at its standard tier. A call with a deadline (a task's `timeout`) runs at standard too, since flex's queue counts against the deadline: on three `extract-exam-blueprint` cases with Gemini 3.8 Flash, flex failed two readings on their deadlines in one sweep and took 416 to 712 seconds in the next, where they took 95 to 543 at standard. Its queue also spreads a reading's topic reads past the cache they share: Matura's hit it 13 times in 30 on flex and 32 in 39 at standard, so its estimate at production's tier came to $0.166 a read against $0.087 (19 Dec 2026). A capacity error or a timeout is a failed run under "Generation failures", never a score, and the next run regenerates it.
- **Cost** needs no production run: "Estimated cost / 1k runs" prices every call a run recorded at the tier production runs the model at for the task (its wait in `TASK_WAITS`; describe the path being compared in `priorities.waits` when the wait varies), and "Spent" is what the eval paid. Forecasts price each saved call at the tier it ran at, and one that ran at priority at standard, since it may have had a deadline.
- **Latency** comes from a small sample at the production tier, and only when the decision weighs the wait: `--latency` runs 10 sampled cases once each (pass `--limit` or `--case` to choose them), reruns saved runs measured at another tier, and leaves runs already at production's tier alone. On saved runs, one run of a case varied little from the next (a median spread of 5 to 28%), and 5 to 20 cases agreed with the full set's budget verdict nearly always for a model well inside or outside the budget, but as rarely as half the time for one within a fifth of it; the table marks that verdict "near: sample more cases", so rerun with a larger `--limit`. p50 and p95 come only from runs whose every call ran at the tier production runs that call's model at; a model with no tiers counts at standard. With none, they show the tier they ran at ("41.20s at flex"), which is that tier's queue and never the learner's wait: a slower tier's pass still meets a budget, its miss shows nothing, and the audit and comparisons compare speed only between production-tier waits.

A saved output's cost is every text call its run made, including drafts it set aside; an output saved before runs were metered counts only its kept answer. A case run that fails keeps its calls beside the outputs: `--saved` counts them in "Spent", and "Cost / 1k runs" spreads them over the runs that succeeded.

## Auditing Model Choices

`eval:audit` reads every task's production chain (`defaultModel`, `defaultReasoning` and `fallbackModels` or `defaultFallbackModels` in the AI task its eval calls, or for a task that decides with a decision model, `EVALUATION_MODEL` or `DECISION_MODEL`, else Jev, and its fallback) against the saved runs and comparisons, without calling a model. A judged task's output on its case's current input is a run without a score. It lists, per task, a text chain whose models all come from one provider, the chain models never run on that task, run only before its cases or expectations changed, or run only at another reasoning level, the families (OpenAI, Anthropic, Google) with no current run, and, for code-checked tasks, any rival run at least twice per case that the task's comparison trade would take: more right (any gain when quality comes first or it costs no more), as right and faster for no more, or as right and saving the trade's share of cost, or its seconds when the learner waits. Then it lists every production file that names a model with a newer one from its maker, for about the same price or less, that has no comparison and has run on fewer than ten cases there (or fewer than the older model has). It reads the file's text, so a chain counts whatever its constant is called and wherever it lives. It ends with the defaults that have a case with fewer than two runs and the AI tasks no eval calls. Each line is a lead for a [model check](../../.agents/skills/zoonk-model-check/SKILL.md), not a verdict. It finds a chain through the AI task modules an eval's `task.ts` or `generate.ts` imports, and skips a module whose task has an eval of its own.

```bash
pnpm --filter evals eval:audit
```

## Language Coverage

`eval:languages` lists every task's cases per language and how many came from production samples. It fails when a task has no English or no Portuguese case, or a case whose language can't be told. Code Quality runs it on every pull request:

```bash
pnpm --filter evals eval:languages
```

A task that never runs in one of them says why in `skippedLanguages`, as `word-ipa` does for English: language audio asks for IPA only for words of other languages. The check prints the reason instead of failing.

## Comparing two variants

`eval:compare` answers one question for one task: should the challenger (a new model, reasoning level or prompt) replace the incumbent (what production runs today)? The [model-check skill](../../.agents/skills/zoonk-model-check/SKILL.md) says when to run one and how to decide; this section is how to run it. Everything a comparison uses and finds is saved in `eval-results/comparisons/<task>/<id>/`, so a later reader can check the decision without running anything.

### From forecast to decision

```bash
pnpm --filter evals eval:compare --task lesson-spec --id gpt-6-2-sol \
  --incumbent openai/gpt-6.1-sol --challenger openai/gpt-6.2-sol@current \
  --question "Should GPT-6.2 Sol replace GPT-6.1 Sol for shared lesson plans?"
```

One command runs every stage in order and stops where you ask (`--stop-after freeze|seal|checks|packet|reads`):

1. **Forecast.** Before anything is generated or read, it prints what the challenger's generation will cost (from its measured cost per run on each selected case, or the task's average for a case it never ran), what the answer-key solves will cost (from the task's measured cost per solve) and what each reader will cost by channel, with reverse and reserve reads priced apart. A cost with no measurement yet shows as `null`, and the command asks for `--confirm`. It stops when the forecast passes `--limit-usd` (default $1); add `--confirm` to go past it.
2. **Freeze and generate.** It freezes the cases (`--case` to limit them), their inputs and expectations, then generates the challenger on flex, two runs a case (`--runs`), four cases at a time. When the task has a latency budget or puts latency first, the first run of the first 10 cases runs at the production tier instead, so the decision has the learner's wait; a challenger whose wait wasn't measured there can't win such a task. A failed run keeps the provider's error message. Write the challenger as `model@current` to generate with today's prompt, the bare model id for its saved outputs on the compared runs when one version of the task made them all, `model@<variant hash>` for saved outputs of an exact variant, or `sealed:<comparison id>:<incumbent|challenger>` to reuse a side of an earlier comparison. Incumbent outputs are reused only when their prompt and input hashes match; a missing match is reported, never filled in from another prompt. `--saved-only` never generates.
3. **Seal.** The outputs, packets, controls, protocols and priorities are stored by hash before anyone reads them. `--seal-only` stops here and costs nothing, which is how you freeze saved outputs for a later read.
4. **Code checks** run on both sides. Keyed tasks require a recorded independent answer-key solve. The command reports runs without one as unchecked. Each solve is kept in `eval-results/key-solves/` by everything it reads (the case, the output as the code checks hand it over and the keys they point at) and by the solver's prompt and model, so a comparison that reuses an output (a sealed side, a saved variant) reuses its solve for free. The forecast runs the same local code checks, so it counts a solve as free exactly when the run will reuse it; a changed scorer or solver prompt makes it paid in both. A schema failure or a final rejection that leaves production with nothing usable to save can rule a variant out. Other failed checks count as major problems at their criterion's weight, including first-draft failures that send written lessons to a fixer. A wrong key counts at weight 3.
5. **Reads.** Each reader reads each pair blind, as A and B, with no tools and no model names. Every packet carries two controls: the same output twice (the right answer is a tie) and a known defect from the control bank (`--bank`, default the task's own in `datasets/controls/`). New comparisons need a planted control for each selected case language before generation. A packet whose reader fails a control or quotes text absent from the named output doesn't count; the attempt is kept. A case the readers leave unresolved gets a reverse-order read in a fresh session, then the reserve reader if one could settle it.
6. **Verification.** Only the major problems that could change the outcome go to a verifier from another family, with both outputs and the case's expectation side by side. Each batch carries a false allegation the verifier must reject and a planted defect it must catch. The verifier gets a control in the case’s language and writes in English, quoting the original words. New comparisons check excerpts between « and » against both outputs and the claim. A batch with a misquote or missing result stays on record with its charge and counts for no claim. Without a matching control the claim stays open. Add a control to the bank and start a new comparison to use it.
7. **Decision.** It prints the decision table and saves `decision.json`: coverage, weighted totals and cases with a verified major problem on each side (English and Portuguese apart), wins, losses, ties and unresolved cases, cost per 1,000 deliveries priced at the production tier, and p50 and p95 wait from the runs measured at the production tier, and the outcome: **switch**, **retain**, **neither qualifies**, **insufficient evidence** or **owner review**. When unresolved cases, unverified claims or missing matches could reverse the choice, the outcome is insufficient evidence, and its reason says what to collect to finish. A higher price alone does not skip blind reads. For **owner review**, show the owner the quality gain, cost and wait. Only the owner can approve the extra cost. The current model stays until then.

Leave out `--incumbent` for an audit: readers list problems in one variant's outputs, with no preference.

### Readers

Pass one reader per family with `--reader <channel:model>`; Claude and GPT readers are required. Use `--claude-reader <model>` and `--gpt-reader <model>` to choose their models, or use `--reader` to choose models and channels together. Before any read, the forecast shows each reader's model and channel. Before choosing a reader for a task, look at how it did on its controls in the comparisons already saved for that task family: a reader that misses planted defects on packets as long as yours (lesson-length packets are long) doesn't count.

- **Seats.** Claude reads text packets on its subscription seat first. Set `CLAUDE_CONFIG_DIR` to choose the login, and use `--claude-reader` to select the model. Each packet runs in a fresh session with MCP servers, hooks, instruction files, memory, user and project settings, session persistence and every tool but the client's structured-output answer disabled. The client checks the answer against the response schema and asks again when it misses. Claude still includes the subscription account's identity. The receipt records that it was present and lists any managed settings keys that qualified. If the seat limit resets within four hours, the command prints the reset time and waits. Otherwise, or if the seat fails, the comparison stops with why; run it again later to resume, since a failed read is never paid for again on the gateway. Seat reads cost $0, and the forecast counts them so. An image packet, which the seat can't read, goes through the AI Gateway and is priced in the forecast.
- **Gateway.** `gateway:<provider>/<model>` reads through the AI Gateway and records its cost.
- **Reserve reader.** A third family (Gemini 4 Neon unless `--reserve <model>` names another) reads every pair when the rivals are a Claude model and a GPT model. Otherwise it is a tie-breaker: it reads only an unresolved case whose result could change the outcome. The default cap is two paid reserve calls across attempts, including interrupted ones. Raise it with `--reserve-cap <calls>` or skip reserve reads with `--reserve none`. The reserve model is fixed when the comparison is sealed; to change it, start a new comparison.

Images are read by vision readers through the gateway, and the image judge's named flaws are shown beside them (see [What scores are still for](#what-scores-are-still-for)).

### Resuming

Run the same command with the same `--task` and `--id` to continue. A comparison that generates pins what its task generates with (the task's own modules, the versions of the packages they import, and the image and audio fixtures it reads from `datasets/images/<task>/` and the `data/` folders its files name), so edits elsewhere in the repository don't stop it from resuming. An edit to any module the task imports, its cases and scorer included, does, since generation may call into it. A sealed comparison keeps its evidence and priorities. An offline policy replay can record its applied priorities and any rerun save checks in the derived decision. A resumed comparison picks up at the first stage that isn't done, and forecasts what is left against this run's `--limit-usd` before it generates, solves or reads, and a read that was already saved isn't counted twice. Only one process can run a comparison at a time. Use `--attempt <name>` to label a new round of reads, for example after a reader failed its controls.

### Export and import a packet

A packet can be read outside the command, by a person or an agent:

```bash
pnpm --filter evals eval:compare --task lesson-spec --id gpt-6-2-sol --packet <id> --export packet.json
pnpm --filter evals eval:compare --task lesson-spec --id gpt-6-2-sol --packet <id> --import response.json --cost-usd 0.01
```

Run either without `--packet` to list the packets you can choose. The export holds the packet, the reader instructions, the response schema and any images. An import must match that schema; `--cost-usd` records what a model's read cost. The owner's packet (one pair per case, no controls) can be exported and imported the same way.

### Reading a comparison

`eval:comparison` reads a sealed comparison without calling a model:

```bash
pnpm --filter evals eval:comparison list --task lesson-spec
pnpm --filter evals eval:comparison report --task lesson-spec --id gpt-6-2-sol
pnpm --filter evals eval:comparison case --task lesson-spec --id gpt-6-2-sol --case <case id>
```

- `list`: the task's comparisons, newest first, with their outcome. It names the models, so never show it to the owner before a reveal.
- `report`: the decision as it stands now, saved to `decision.json`. Run it after the owner's read or ruling instead of rerunning `eval:compare`, which can start paid reads.
- `case`: each run of one case: where both outputs are saved, failed checks, every reader's verdict and the problems they quoted, and what each verifier found. Add `--run 2` to see only the second run.

### The owner's blind read

For shared content, the owner reads the decisive cases blind before a switch. They read from another device through T3 Code, so the read is a page an agent shows in the thread:

```bash
pnpm --filter evals eval:comparison page --task lesson-writer --id <id>
```

It writes `page-1.html` and `page-1.png` for every page in a new temporary folder (`--out` to choose one; `--case` to pick cases), unresolved cases first, and only cases the owner hasn't read. Show the page by passing the contents of `page-N.html` to T3 Code's `html_render`; preview it first to set the frame's height. The HTML is under 2 KB: T3 Code inlines a picture given by absolute path but no script, style or other file, so the page itself (text, style, script, pictures) travels inside the PNG, lossless, and the HTML unpacks it and checks it arrived whole. `page-N-portable.html` is the same page in one file, for any browser.

- Nothing on the page names a model, the comparison or which side is which: the cases are A and B in the order sealed for the owner, and the copied result carries only packet and pair ids.
- Each task draws its output the way its reader meets it: a lesson screen by screen as production stores it after its repairs, with the key marked, each option's feedback and calculation steps; level tests grouped by level; language lessons after production's cleanup; pictures to enlarge and flip between A and B. Other tasks show their fields. The renderers are in `src/lib/read-page/`.
- The owner picks A, about the same or B, may say why, and flags problems on the part where they saw them (serious or small, and what it's about). At the end they copy the result and paste it in the thread.

Record it, then reveal once every page is back:

```bash
pnpm --filter evals eval:comparison import --task lesson-writer --id <id> --result <file or ->
pnpm --filter evals eval:comparison reveal --task lesson-writer --id <id>
pnpm --filter evals eval:comparison rule --task lesson-writer --id <id> --case <case id> --direction incumbent --reason "<why>"
```

- `import` takes the paste as it came, text around it included, and records each case once: a case already read is skipped by name, and of two imports racing on one case the second is refused.
- The owner's blind read settles a case the readers left unresolved, and a problem they mark serious counts right away on that side, without a verifier.
- `reveal` prints who wrote A and B in each case they read, their choice, the readers' votes and which cases they can still rule on. It waits until no case is unread, so a later page is never read knowing an earlier one; `--now` reveals when the owner is done reading early.
- A ruling, with names shown, is only for a case the model readers left unresolved after a blind read. The ruling decides the case and reader agreement. The original blind read stays visible.

### Listening to audio

```bash
pnpm --filter evals eval:listen --case en-word --case pt-sentence
pnpm --filter evals eval:listen --text "Bom dia" --language pt --model google/gemini-3.8-flash-tts --model microsoft/mai-voice-2.1-flash
```

It writes a page of clips to show the same way: each text read by every saved `language-audio` model (`--model` to pick), in a random order per text, with the models named in a fold at the end. `--text` generates the clips now instead, a fraction of a cent each.

## What scores are still for

With `--score`, the text judge reads each output against the task's `criteria` and the case's expectations, lists the problems it finds under each criterion and gives one score out of 10. Code-checked tasks also show how many parts passed and what failed. Each score records its judge's model and version. The judge and the answer-key solver always run on the latest Astra, and upgrading them keeps every saved score and solve, since scores never decide. A version changes only when how the judge scores changes: an older version's scores show "(older judge)" and are never averaged with current ones.

- A score doesn't decide a model. On the 18 Nov sweep it picked the opposite winner from blind readers as often as the same one.
- Use a score to spot a case worth reading, a regression in a task's own runs, or a model clearly worse than the rest.
- For images, read the problems the judge names before its number: it named every planted flaw in a measurement, while its number barely separated close models. Models are chosen by blind pairs with vision readers.
- Audio tasks keep their checks: `assess-pronunciation` and `transcribe-speech` gate by their scores, and `check-word-pronunciation` is decided by its cases.

Classifiers still need about 85% accuracy in English and in Portuguese. Case counts per language are small, so rerun a task before trusting a single miss.

## Latency Budgets

A model can win a task only when it meets the task's latency budget, which the task's `priorities` reuse. Within the budget the wait never holds a model back: a slower one that's more right, or as right for less, wins, and seconds saved only buy misses through the trade. Budgets are tight where learners wait on the answer and absent for work made ahead of time:

| Task                | p50  | p95  | Why                                                                                                                |
| ------------------- | ---- | ---- | ------------------------------------------------------------------------------------------------------------------ |
| `quick-explanation` | 12 s | 18 s | The first screen should show in about 20 seconds, and the generality check, the save and the page load come on top |
| `understand-goal`   | 3 s  | 5 s  | The first wait after a new learner types their goal; a wrong reading costs them more than a second does            |

Measure latency with `--latency` when nothing else is running.

## Sampling Real Inputs

Test cases should come from what learners and the pipeline actually produce. `sample:production` reads a local database (it refuses any other host): the `zoonk` dev database by default, or `zoonk_prod_copy`, the local copy of production. It replaces emails, links, phone numbers and user names and writes `datasets/production-inputs.json`, which git ignores:

```bash
pnpm --filter evals sample:production --limit 50 --database-url postgresql://localhost:5432/zoonk_prod_copy
```

Each section is sampled equally across what production recorded (and language), so rare labels still show up:

| Section              | From                                                                   | Recorded label and provenance                                                    |
| -------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `goals`              | Goals typed in onboarding                                              | The goal kind                                                                    |
| `goalUnderstandings` | What onboarding understood from a typed goal                           | The route and result, with model and prompt version                              |
| `tutorQuestions`     | Tutor questions and answers                                            | The screen or answer they were about, with model and prompt version              |
| `typedAnswers`       | Typed answers to lesson and item questions                             | Whether grading accepted them, with the model and prompt version of the question |
| `evaluationRuns`     | The evaluation-model log (Jev's verdicts), where the input may be kept | Each question's answer and probability, with model and prompt version            |

A section is skipped when the database predates its table, and provenance is empty where it predates those columns.

The labels in that file are what production recorded, not ground truth. Label cases by hand before using them as `expected` values, and mark them `origin: "production"` so `eval:languages` counts them (as `course-intent` and `question-generality` do).

## Shared Learner Dataset

Tasks that take learner context (example lines, memory relevance and reconcile, plan edits, mistake causes and goal understanding) also run cases built from the seed learners that E2E tests and screenshots use: Maya, Sam and a guest in English, and Ana, Lucas, Pedro and Marcos in Brazilian Portuguese. `src/datasets/seed-learners.ts` reads them from `@zoonk/db/prisma/seed/learners/seed-personas` on a fixed Monday (`SEED_LEARNERS_TODAY`) and gives each task their goal as typed and planned, their memory facts, the explanation screens of their lessons and the mistakes in their notebook. Each task's `persona-cases.ts` picks from it and labels the expected result by hand; case ids read `<language>-persona-<learner>-…`.

When the seed changes a learner, lesson, fact or mistake a case points at, loading the task throws with the missing piece, so the case changes with the seed instead of silently testing something else.

## Production Evidence

Two commands read production through the staff CLI, so they need a platform admin's login first (`pnpm zoonk login`):

- `eval:gate-rates` reports how often each lesson writer passed its quality review, how often a review was skipped, and the problems it found most, from the recorded quality decisions. It covers the last 7 days unless you pass `--from` and `--to`.
- `sample:library` samples published shared Library lessons as eval cases marked `origin: "production"`, with the model and prompt version that wrote them, into `datasets/library-sample.json` (`--limit`, `--out`, `--seed`). Never a learner's own data.

```bash
pnpm --filter evals eval:gate-rates --from 2026-11-01
pnpm --filter evals sample:library --limit 12
```

## Grading Real Voices

`eval:spoken-grading` grades the recordings of real people in `data/real-voice` the way a lesson grades a spoken sentence (transcribers, Azure's speech recognizer, the judge and their rules), not one model alone. With a staff login on the machine, it also grades learners' labeled disputed recordings and reports them as a separate private group. It needs `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` in `.env` to grade the way lessons do; without them it grades as a server without Azure would. Run it before and after changing how spoken answers are graded. It prints how many right readings were marked wrong or heard as silence, how many wrong words were caught, how many words said right were flagged anyway, and the wait at p50 and p90, overall and per language and source, for each group. Then it lists every grade that missed its labels, and it exits with an error when a grade failed. `data/real-voice/README.md` says where the recordings come from and how they're labeled.

```bash
pnpm --filter evals eval:spoken-grading --runs 2 --out /tmp/spoken-grading.jsonl
```

- `--runs <n>` grades each recording `n` times (2 by default), since a grader that listens can pass a recording once and fail it the next time.
- `--only <prefix>` keeps the recordings whose id starts with it, such as `--only it-`, `--only en-so762-slip` or `--only disputed-` for learners' recordings alone.
- `--concurrency <n>` grades that many recordings at once (8 by default).
- `--out <file>` saves each grade of a public recording as a JSON line as it lands, to compare runs. Learners' recordings stay out of it.

## Pinned exam documents

The pinned blueprint cases use the [2014 DELE B2 guide](https://pro.cervantes.es/documents/d/global/guia_examen_dele_b2_0?download=true) (NIPO 503-14-011-9) with the 2027 calendar, the five IELTS Academic sources and the [UPSC archive](https://cms.upsc.gov.in/exam-notification/archives/) notice 05/2026-CSE. The case IDs end in `-pinned` so a run saved against the old links cannot fill a new slot. The original names still work with `eval:run --case`, which accepts part of an ID. For `eval:compare` and `eval:comparison`, pass the exact case ID, including `-pinned` for these cases.

Each document's SHA-256 identifies the full PDF bytes or the full UTF-8 page text returned by `parseDocument`. The first read checks the publisher's copy and keeps it under `~/.local/share/zoonk/exam-documents/<sha256>` for offline reads across worktrees. Keep an authorized backup outside Git. If a publisher removes or replaces a document, restore the matching file there. A different edition needs a new case ID and digest.

## Removing Test Cases

To rerun some cases from scratch, remove their saved outputs and results for every model. Pass each case id with its run number, as saved:

```bash
pnpm evals:remove course-intent topic-biology-1 topic-biology-2
```

Run it from the root of the repository. It doesn't touch comparisons, which keep their own copies of the outputs they read.

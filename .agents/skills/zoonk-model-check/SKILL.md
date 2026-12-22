---
name: zoonk-model-check
description: Use when a new AI model comes out, a price or a prompt changes, or someone asks whether a Zoonk AI task should switch models.
---

# Model check

A model check answers one question per task: should the challenger (a new model, reasoning level or prompt) replace the incumbent (what production runs today)? It compares the two on the same cases and decides by the task's written priorities. The rules for choosing a model are in [`apps/evals/AGENTS.md`](../../../apps/evals/AGENTS.md) ("Choosing a model"); the commands and their options are in [running evals](../../../apps/evals/running-evals.md). This skill is the order to do it in.

## 1. Triage

Start from `pnpm --filter evals eval:audit`, never from memory or a search for task names: chains also sit in shared lists (`WRITER_MODELS`, the lesson reviewers) and in core. Register the new models in `apps/evals/src/lib/models.ts` and refresh the prices first: its "Newer models from the same maker" section then lists every production file where each one is unchecked. The check is done when no line names a model you were asked about, or your report says why.

The audit also lists the choices whose evidence falls short: a chain model never run on its task, a missing family, a code-checked rival as good as the default for less. A choice like that stays wrong until someone reruns it, so settle the code-checked leads in every round (they cost cents), and the others whenever the round touches their task, never with judge scores. On every task you check, the incumbent's whole chain is in the field: the default and each fallback, at the reasoning it runs with. The second entry of a list can be a default too (`getLessonWriterModel`).

A maker's newer model replaces its older one when it's no more than slightly worse ([choosing a model](../../../apps/evals/AGENTS.md#choosing-a-model)), so check it wherever it could be about as good, with no strength to show first. Judge its cost by what it spends per run on the task, never by its per-token price: a model at twice the price that writes half the tokens costs the same. `eval:run --saved` gives each model's cost per run; for a challenger with no runs yet, measure it on a few of the task's cases (`--limit 3`) before ruling a task out, unless its price is so far above the incumbent's that no token count could close the gap. Then:

- A newer version of a model in the task's chain, for less or up to about 10% more per run: always check it.
- Another maker's model that costs less per run and isn't much weaker: check it.
- Costs clearly more per run: check it only for a task whose priorities put quality first and where the incumbent has known weaknesses.
- A task whose output code fully checks (classifiers, extractors) needs only its code checks, never a reader.

A model that needs other settings than the default's can still be its fallback ([how a fallback gets its own](../../../packages/ai/AGENTS.md)).

Write the list of tasks you'll check and the reason for each skip in your report.

## 2. Forecast before spending

Before generating anything, forecast the cost: the challenger's generation from its measured cost per run on the selected cases (never from per-token prices), the number of pair reads, and which readers run on subscription seats and which through the AI Gateway. The comparison command prints this forecast and stops for confirmation above a limit. Ask the user before a forecast that goes past the budget they gave.

Buy the least evidence that settles the task; add more only when it's unclear:

- **Merge the base branch first:** outputs from before a merge that changes cases or prompts no longer pair.
- **One draft a case, on about six cases in English and Portuguese** (`--runs 1`, `--case`), for both sides on today's prompt.
- **Free checks first.** Run with `--stop-after checks`: code checks and answer keys print in the table before any reader is paid, and a side they rule out needs no reader. Open a surprising score's outputs: a skipped search's empty list can pass.
- **One decision per shared list.** Tasks that take their models from one list switch together, so compare the most demanding one and run only code checks on the rest.
- **Readers that pass their controls the first time.** On long outputs the default readers fail theirs; Claude Sonnet on its seat is free and GPT-6.1 Terra costs cents.
- **A backup for outages only** needs valid outputs, right keys and no reader calling it clearly worse.

## 3. Run the comparison

Run `eval:compare` for the task ([comparing two variants](../../../apps/evals/running-evals.md#comparing-two-variants)). It freezes the cases and their expectations, generates the challenger (two runs a case), reuses the incumbent's outputs whose prompts and inputs match, runs the code checks on both, and seals the outputs before anyone reads them.

Quality runs on the flex tier, so its waits aren't the learner's. A comparison on a task that weighs the wait samples the challenger at the production tier itself; for a code-checked task decided on `eval:run`, take each finalist's p50 and p95 from `eval:run --latency` ([each measurement's tier](../../../apps/evals/running-evals.md#quality-cost-and-latency-each-run-at-their-own-tier)).

- A writer change across model families also changes the lesson's reviewer (`packages/ai/src/tasks/quality/lesson-check-models.ts`), so compare the delivered pipeline (writer, reviewer and fixer), not the writer alone.
- A prompt change is a new variant: compare the changed cases against the frozen outputs from before the change.
- A verified hard failure on the challenger alone (a wrong answer key, a broken schema) ends the check for that task.

## 4. Readers

Pick readers before you seal: Claude and GPT always, and a third family when the rivals are a Claude model and a GPT model. For each, look up how that reader did on the controls in the task family's saved comparisons and control banks; use the cheapest tier that passed on packets as long as yours, and treat one that never ran there as unproven. Readers get only the packet: no tools, no repository, no model names.

Use subscription seats first ([running evals](../../../apps/evals/running-evals.md) says how to pick the Claude login). When a seat runs out, the run waits if it resets within 4 hours and otherwise reads through the gateway without asking.

For other rivals, the third family is a tie-breaker: it reads only the cases the others leave unresolved. It is the priciest reader, so give it a reserve cap sized from the forecast, and raise the cap only when the cases it would settle are the ones you'd decide on.

Every packet carries controls (an identical pair and a known defect). A packet whose reader fails a control doesn't count; keep the attempt and read it again under a new attempt name.

## 5. Verify

A verifier from another family checks each major problem a reader names, for a fraction of a cent. Only a verified problem counts.

## 6. Decide

You make the call, from the table and [the rule](../../../apps/evals/AGENTS.md#choosing-a-model) under it, in this order:

1. **Can't be used**, a wrong answer key or a followed planted instruction: that side is out.
2. **The newer way** (the maker's newer model, or the new prompt) wins when it ties or falls only slightly short on readers, major problems, cost and wait. It needs no gain.
3. **Another maker's model** has to be better: more right, or as right and cheaper, then faster.
4. **Still missing:** collect what could turn your answer around. "The incumbent stays" for lack of evidence isn't a decision.

Then:

- Shared content (Library lessons, items, courses): before a switch, the owner reads the decisive cases blind. Write the page with `eval:comparison page`, show it in the thread, wait for their pasted result (in a task, the PR holds the switch and the handoff asks for the read; it never moves to an issue), then import it and reveal ([the owner's blind read](../../../apps/evals/running-evals.md#the-owners-blind-read)). Their blind read settles a case the readers left unresolved; a ruling they give afterward overrides it.
- Private content (one learner's own): switch on shown practical equivalence without waiting.

The comment beside the production model cites the comparison.

## 7. Turn what you found into cases

- A verified observation that recurs or matters becomes a case expectation, a new case, or a code check shared with the production pipeline (`apps/evals/AGENTS.md`, "Regression cases").
- New cases come from published shared Library content (lessons, specs), read through the staff CLI ([zoonk-staff-data](../zoonk-staff-data/SKILL.md)) and marked `origin: "production"`. Never a learner's own data.

## Report

For each task checked: your decision and its reason, the table's numbers, the decisive cases, what was verified and what wasn't, which readers passed their controls, gateway spend and seat time. For each task skipped: why.

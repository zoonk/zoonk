# Evidence before a decision

Reading code tells you what might be true: the cause, the saving, the limit. A decision made on that, by you or by whoever you ask, is a guess. So before you propose, choose, build or ask about a change, run the check that settles it and report what it returned.

## What settles what

- **A change meant to make something faster, lighter, cheaper or more reliable:** both sides measured the same way, before you recommend it ([reporting numbers](../skills/zoonk-commit/references/show-the-change.md)). To time an idea without building all of it, make the smallest variant that changes that one thing. Judge speed by what a learner waits for: a count of statements or requests is a lead, never a limit to hold in a test.
- **A cause or a limit** ("this query is the slow part", "it can't go any lower"): a breakdown of where the time, bytes or money goes, from a trace, a profile or the provider's own records. A total shows a target was missed, not what stands in the way.
- **How long a wait is, or how much something costs,** goes with **how often it happens:** the share of requests, learners or runs that meet it in production. A long wait few requests meet and a short one every request pays are different problems, and the share says whether either is worth the work. Whether a bug is worth its fix is [weighed](../skills/zoonk-code-review/SKILL.md#weigh-a-finding) by who hits it and what it costs them, not by a share. Low use is no argument for removing a feature, a language or a page.
- **Moving to a newer option** ([the principle](../../AGENTS.md#principles)): a check that it's no more than slightly worse, never that it's better. A loss is slight when a learner wouldn't notice it: a gap inside the runs' own spread, up to about 10% on speed or cost, or a missing feature that a small rewrite covers. It's more than slight when learners would get more wrong facts or broken flows, when it fails at random, or when something we need has no reasonable way around. For AI models, [choosing a model](../../apps/evals/AGENTS.md#choosing-a-model) has the numbers.
- **Anything else** has a check of its own: a bug's [reproduction](../skills/zoonk-address-issue/SKILL.md#6-verify-them) and what it already did to stored data, the screen you judge opened, model output on representative cases, a dependency [probed](../skills/zoonk-capability-research/SKILL.md).

What the product should be isn't settled by a number: the [principles](../../AGENTS.md#principles) decide it.

## Where to run it

- **Locally, on `pnpm start`:** what our code decides, such as a page's paints, requests and bytes (`pnpm verify:pages`), a query, or a fresh process's first request.
- **On Vercel previews:** what the platform decides, which a local server can't show because it runs the proxy and every route in one process: a cold start, a function of its own, the CDN, regions. Compare two previews that differ in the one thing: the PR's, and a variant on a temporary branch with a draft PR of its own, marked do not merge and closed after the timings ([starting a preview](../skills/zoonk-pull-request/references/preview.md)). That draft is a measuring tool, not a second PR for the task, and this guide is its go-ahead. On it, build only the apps you time, by filtering `PROJECTS` in `deploy()` (`scripts/deploy/deployment.mts`), unless the check signs in, follows links or writes course content. A choice between several options, staying as we are included, gets one preview each, timed in the same run over every read and the everyday saves, not a page or two. Our functions and Neon run in `iad1`, so a time taken from elsewhere is mostly the trip: read Vercel's own (`ttfb_ms`, new and running servers apart) or send the requests from a Vercel Sandbox there, and leave out what a running server answers from its cache. Time both the same way, and never set a local, a preview and a production number side by side as one comparison.
- **In production, read-only:** how often and how many ([production signals](../skills/zoonk-staff-data/references/signals.md)).

A preview is [yours to start](../skills/zoonk-pull-request/references/preview.md), and so is a read-only query of production metrics.

## When the check is blocked

When the check needs what your brief rules out or what you don't have (spend, a deployment, an account), ask whoever can lift it for that check as soon as you see the gap: what it would settle, what it costs and what stays unknown without it. A lead lifts a limit its own brief set; only the user lifts one on spend, safety or learner data. Honor the limit until then, and keep working on the rest. Never ask them to decide what the check would have settled, and report a claim you couldn't check as unknown, with what's missing.

## In a report or a question

Include measured performance changes in the PR. Keep actual usage, business costs and inventory in [private chat](public-github.md). A number says where it came from (a local build, a preview, production) and how it was taken, and a wait or a cost comes with its share, or with why the share is unknown. A question to the user arrives with the result that decides it and your pick: while you can still run the check, it's too early to ask.

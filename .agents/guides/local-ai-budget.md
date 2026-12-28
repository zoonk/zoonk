# Local AI budget

Every paid model call from a contributor's machine or a cloud agent counts toward two amounts in `packages/ai/src/local-spend/local-budget.ts`: what a branch may spend without asking ($3), and what all local work may spend in a month ($100). Only the owner changes them. A call past either is refused before it goes out, whatever made it: an eval, a server, a script or a live call. AI Gateway's own budget for a key is no such wall, since it counts the calls our provider keys pay for without refusing them.

- **Within the branch's amount, run what the task needs** without asking anyone or waiting for another day.
- **Past it, settle the question for free first:** saved results (`eval:run --saved`), an eval [a subscription answers](../../apps/evals/running-evals.md#subscriptions-first), or a persona. When only a paid run can, ask the owner for an amount and say what it settles, with its forecast. Their yes is recorded with `pnpm ai:spend allow <usd> --why "<their words>"`, and the branch may then spend that much more, even past the month's amount.
- **`pnpm ai:spend`** shows this machine's month by branch, command and model, then the whole team's, production included.
- **A local server runs the models production does.** Making a goal there writes its plan and first lessons, so look at a screen as [a persona](../skills/zoonk-persona-walkthrough/references/passes.md), which costs nothing, and make a goal only when the change is in what gets written.

Each call's list price is added to a ledger in `~/.local/share/zoonk/ai-spend`, which every checkout on the machine shares, and once a day AI Gateway's report adds what other machines spent. A local call pays the standard tier where production would pay priority, except an eval's latency sample.

- For a walk, capture, or measurement without paid AI, start with `ZOONK_NO_AI_SPEND=1 pnpm start main api`. This blocks AI Gateway and direct Google requests even with credentials configured, so a generation fails at its first model call. Live calls are unavailable before a reservation is made. `ZOONK_NO_AI_SPEND=hold` blocks the same calls but keeps a generation in progress instead, for walking or capturing a wait such as `pnpm dev:persona pedro --state lesson-writing`.

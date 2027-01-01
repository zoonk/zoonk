# Running the app locally

Nothing needs an environment variable. Read the section for what you're starting.

## Which server

- **`pnpm start` is what you verify, review and walk personas on.** It builds every app, or only the ones you name (`pnpm start api` for a native app's walk), and serves the production builds, which is what learners get: a dev server compiles on demand and shows loading states they never see. Sign-in and the mailbox work as in `pnpm dev`.
- **`pnpm dev` is for hot reload while you change UI.** It starts the apps and the mailbox; name apps to start only those (`pnpm dev main api`). Stop it before `pnpm start`, since both register the same routes, then check the result on `pnpm start`.
- Use the URLs the command prints: both serve through clone- and worktree-scoped Portless routes. `pnpm dev:direct` uses direct ports, and `pnpm dev:prune` stops orphaned servers. A stack's services stop within seconds of its `pnpm dev` or `pnpm start` ending, even when that process is force-killed. To test from another device, request a [Vercel preview](../../.github/DEPLOYMENTS.md#preview-behavior) with `pnpm preview` on the PR branch.
- Both commands print `Ready` with the URLs once every app answers: wait for that line, not for a 200 from a page, since Main's sign-in page answers with a redirect. If a `*.localhost` URL refuses connections, the shared Portless proxy stopped; restarting your stack starts it again. If start says a route is already registered by a running process and `ps -p <pid>` shows an unrelated one, remove only that route from `~/.portless-zoonk/routes.json`.
- Each app's `start:app` is the bare `next start`, which E2E servers run on their own ports. Outside `pnpm start` and E2E, a production build counts as a deployment, so local sign-in refuses it.

## Sign-in

Use an account from `packages/db/src/seed/users.ts`, such as `owner@zoonk.test`, or a new `@zoonk.test` address. Request an OTP and read the newest message for that address in the local mailbox, which keeps messages in memory until its process stops and is unused when a mail provider key is set. A learner at a chosen point of a plan comes from `pnpm dev:persona` ([persona passes](../skills/zoonk-persona-walkthrough/references/passes.md)).

**Codes, logins and invitations are walked here, never on a preview or with somebody's real address:** a preview emails for real, from production's own sender.

The seed has one invented company, Marlowick, claimed and subscribed, with a page, a product, a problem its short course answers and a job. Open it at `http://marlowick.localhost:<port>`, with the port `sites` prints, and sign in as `company-owner@zoonk.test` or `company-member@zoonk.test`; the dashboard is at `/dashboard`. Its problem, plan and lessons open without AI. Subscribing and its invoices use Stripe's test mode, with `STRIPE_SECRET_KEY` in the `.env` of `apps/api`; Sites asks the API and needs none. Stripe's events reach the API only while `pnpm stripe:listen` runs; without it, Billing asks Stripe itself after a checkout.

The seed has invented schools too, with a person of every kind: [signing in to a school](local-schools.md).

A link our apps make to a company's page, such as the one after "Make my page" or a claim, names the shared proxy's port and answers 404, since the proxy knows only our own apps' names. Put the port `sites` prints in its place.

## Databases

- **Query this checkout's development database with `pnpm db:query "<sql>"`** (`pnpm db:query "\d goals"` describes a table, `-At` prints bare values). It finds the database itself, so nothing needs its name, and the `.env` files that hold it are closed to agents.
- With PostgreSQL 18 running, `pnpm install` then `pnpm db:setup` prepare any checkout. In the primary checkout or a fresh clone, `db:setup` creates `zoonk`, `zoonk_test` and `zoonk_e2e` when they're missing (seeding new ones), applies migrations to all three and writes the seed's Library and company to an existing `zoonk` again when they or the seed changed. It connects as `postgres:postgres@localhost:5432` unless `packages/db/.env` names another local server. It never replaces a database it didn't create, and it rebuilds only one its own interrupted run left unfinished.
- In a new linked worktree, run `pnpm worktree:setup` before database-dependent work; worktrees that Codex, Claude Code, or T3 Code with the imported `t3.json` Setup action create already ran it. Keep the generated local database overrides, so migrations, integration tests and E2E tests stay isolated.
- A worktree's development copy starts as a snapshot of the primary checkout's `zoonk`, which can be behind. Setup, `pnpm dev` and `pnpm start` apply the checkout's migrations to the worktree's own copy, then write the seed's Library and company to it again when the migrations or seed changed. So pulling a branch with new migrations or seed changes needs only a restart, and the seed's hand-written lessons stay written after a migration that resets stored lessons.
- Setup drops the database copies of removed worktrees and of those idle for a week; rerun it to restore a worktree's expired copies.

## AI Gateway and Blob

AI Gateway (everything that generates) uses the team's local AI key on every machine, so the [local AI budget](#local-ai-budget) covers it. Vercel Blob (learners' uploads, generated pictures and audio) signs in with the app's Vercel OIDC token, which refreshes itself; there is no Blob read-write token.

- Set `AI_GATEWAY_API_KEY` to the local AI key in each app's `.env`. A model call from a machine refuses the Vercel login, whose report can't tell local work from production, and asks for the key. Without access to Zoonk's Vercel team, set your own key instead; cloud agents use the local AI key too ([cloud agents](cloud-agents.md)).
- For Blob, run `vercel link` once in the primary checkout in `apps/main` (project `zoonk`), `apps/api` (`zoonk-api`), `apps/sites` (`zoonk-sites`, for a company's typefaces) and `apps/evals` (`zoonk`, since evals has no project of its own) and stay signed in to the Vercel CLI; `pnpm worktree:setup` copies the links into worktrees. Also set the store ids each app's `.env.example` lists in its `.env` (scripts read only that file).

### Local AI budget

Every paid model call from a contributor's machine or a cloud agent counts toward two amounts in `packages/ai/src/local-spend/local-budget.ts`: what a branch may spend without asking ($3), and what all local work may spend in a month ($100). Only the owner changes them. A call past either is refused before it goes out, whatever made it: an eval, a server, a script or a live call. AI Gateway's own budget for a key is no such wall, since it counts the calls our provider keys pay for without refusing them.

- **Within the branch's amount, run what the task needs** without asking anyone or waiting for another day.
- **Past it, settle the question for free first:** saved results (`eval:run --saved`), an eval [a subscription answers](../../apps/evals/running-evals.md#subscriptions-first), or a persona. When only a paid run can, ask the owner for an amount and say what it settles, with its forecast. Their yes is recorded with `pnpm ai:spend allow <usd> --why "<their words>"`, and the branch may then spend that much more, even past the month's amount.
- **`pnpm ai:spend`** shows this machine's month by branch, command and model, then the whole team's, production included.
- **A local server runs the models production does.** Making a goal there writes its plan and first lessons, so look at a screen as [a persona](../skills/zoonk-persona-walkthrough/references/passes.md), which costs nothing, and make a goal only when the change is in what gets written.

Each call's list price is added to a ledger in `~/.local/share/zoonk/ai-spend`, which every checkout on the machine shares, and once a day AI Gateway's report adds what other machines spent. A local call pays the standard tier where production would pay priority, except an eval's latency sample.

- For a walk, capture, or measurement without paid AI, start with `ZOONK_NO_AI_SPEND=1 pnpm start main api`. This blocks AI Gateway and direct Google requests even with credentials configured, so a generation fails at its first model call. Live calls are unavailable before a reservation is made. `ZOONK_NO_AI_SPEND=hold` blocks the same calls but keeps a generation in progress instead, for walking or capturing a wait such as `pnpm dev:persona pedro --state lesson-writing`.

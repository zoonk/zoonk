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

The seed has one invented company, Marlowick, claimed and subscribed, with a page, a product, a problem its short course answers and a job. Open it at `http://marlowick.localhost:<port>`, with the port `sites` prints, and sign in as `company-owner@zoonk.test` or `company-member@zoonk.test`; the dashboard is at `/dashboard`. Its problem, plan and lessons open without AI. Subscribing and its invoices use Stripe's test mode, with `STRIPE_SECRET_KEY` in the `.env` of `apps/api`; Sites asks the API and needs none. Stripe's events reach the API only while `pnpm stripe:listen` runs; without it, Billing asks Stripe itself after a checkout.

It also has two that train their people. Finch Home, at `/c/finch-home/`, has one of every role: `finch-victor@zoonk.test` owns it, `finch-maya@zoonk.test` runs it, `finch-leo@zoonk.test` leads Support, `finch-aisha@zoonk.test` writes courses and `finch-nina@zoonk.test` only learns. Clínica Ipê, at `/c/clinica-ipe/`, is eight people in Brazil: `ipe-paula@zoonk.test` owns it, and `finch-carla@zoonk.test` works at both.

A course on a law has no lessons on a machine until somebody puts them there, since they aren't in the repository, and until then its page says it's on its way. With their files, one JSON for each course and language (`<card id>/<language>.json`), run `pnpm --filter @zoonk/core law-lessons try <file or folder>`: it checks each and writes it to this checkout's own database as production has it, so every question opens. Never write a lesson's steps by hand: the player needs the ids it gives their answers. When the sample companies are missing, `pnpm --filter @zoonk/core seed` puts them back.

A link our apps make to a company's page, such as the one after "Make my page" or a claim, names the shared proxy's port and answers 404, since the proxy knows only our own apps' names. Put the port `sites` prints in its place.

## Databases

- **Query this checkout's development database with `pnpm db:query "<sql>"`** (`pnpm db:query "\d goals"` describes a table, `-At` prints bare values). It finds the database itself, so nothing needs its name, and the `.env` files that hold it are closed to agents.
- With PostgreSQL 18 running, `pnpm install` then `pnpm db:setup` prepare any checkout. In the primary checkout or a fresh clone, `db:setup` creates `zoonk`, `zoonk_test` and `zoonk_e2e` when they're missing (seeding new ones), applies migrations to all three and writes the seed's Library and company to an existing `zoonk` again when they or the seed changed. It connects as `postgres:postgres@localhost:5432` unless `packages/db/.env` names another local server. It never replaces a database it didn't create, and it rebuilds only one its own interrupted run left unfinished.
- In a new linked worktree, run `pnpm worktree:setup` before database-dependent work; worktrees that Codex, Claude Code, or T3 Code with the imported `t3.json` Setup action create already ran it. Keep the generated local database overrides, so migrations, integration tests and E2E tests stay isolated.
- A worktree's development copy starts as a snapshot of the primary checkout's `zoonk`, which can be behind. Setup, `pnpm dev` and `pnpm start` apply the checkout's migrations to the worktree's own copy, then write the seed's Library and company to it again when the migrations or seed changed. So pulling a branch with new migrations or seed changes needs only a restart, and the seed's hand-written lessons stay written after a migration that resets stored lessons.
- Setup drops the database copies of removed worktrees and of those idle for a week; rerun it to restore a worktree's expired copies.

## AI Gateway and Blob

AI Gateway (everything that generates) uses the team's local AI key on every machine, so the [local AI budget](#local-ai-budget) covers it. Vercel Blob (learners' uploads, generated pictures and audio) signs in with the app's Vercel OIDC token, which refreshes itself; there is no Blob read-write token.

- Set `AI_GATEWAY_API_KEY` to the local AI key in each app's `.env`. A model call from a machine refuses the Vercel login, whose spend has no budget, and asks for the key. Without access to Zoonk's Vercel team, set your own key instead; cloud agents use the local AI key too ([cloud agents](cloud-agents.md)).
- For Blob, run `vercel link` once in the primary checkout in `apps/main` (project `zoonk`), `apps/api` (`zoonk-api`) and `apps/evals` (`zoonk`, since evals has no project of its own) and stay signed in to the Vercel CLI; `pnpm worktree:setup` copies the links into worktrees. Also set the store ids each app's `.env.example` lists in its `.env` (scripts read only that file).

### Local AI budget

Every machine and cloud agent shares one monthly budget for models, `LOCAL_AI_BUDGET` in `packages/ai/src/local-spend/local-budget.ts`. AI Gateway enforces it as the local AI key's monthly budget, calls our own provider keys pay for included, so it holds whichever machine spends; only the owner changes it, in Vercel and in that file. Vercel's dashboard can't count our provider keys in a key's budget, so the owner sets it through the API: `vercel api /v1/api-keys/<key id>/quota -X PATCH -q teamId=<team> -F limitAmount=100 -F includeByokInQuota=true -f refreshPeriod=monthly`. `pnpm ai:spend` shows what the key spent this month by day, branch and model. `eval:run`, `eval:compare` and `exam:reread` print the same total before they spend and stop when their forecast doesn't fit what's left of the month. Past $10 in a day they only warn: spending today or tomorrow costs the same, so never wait for the next day, and spend only what the task needs. A run of $1 or less just runs, without asking anyone. A live call, which goes to Google directly, starts only while the budget has something left. Asking the owner to spend more, show that line with the forecast. A call from a contributor's machine pays the standard tier where production would pay priority, except an eval's latency sample.

- For a walk, capture, or measurement without paid AI, start with `ZOONK_NO_AI_SPEND=1 pnpm start main api`. This blocks AI Gateway and direct Google requests even with credentials configured, so a generation fails at its first model call. Live calls are unavailable before a reservation is made. `ZOONK_NO_AI_SPEND=hold` blocks the same calls but keeps a generation in progress instead, for walking or capturing a wait such as `pnpm dev:persona pedro --state lesson-writing`.

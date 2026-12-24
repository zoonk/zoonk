# Local databases

Setting up PostgreSQL, the local and worktree databases, and the local curriculum. Conventions for the schema and migrations are in [AGENTS.md](AGENTS.md).

## PostgreSQL setup

Zoonk needs PostgreSQL 18 (migrations call `uuidv7()`) running on this machine. On macOS:

```bash
brew install postgresql@18
brew services start postgresql@18
export PATH="$(brew --prefix postgresql@18)/bin:$PATH"
```

On Ubuntu or a cloud agent, `bash scripts/cloud/setup.sh` installs it with everything else.

Then run `pnpm db:setup` from the repository root. It connects as `postgres:postgres@localhost:5432`, creating that role from your OS user's when it's missing (as on Homebrew), and prepares three databases:

| Database     | Used by                        | When it's new                                           |
| ------------ | ------------------------------ | ------------------------------------------------------- |
| `zoonk`      | `pnpm dev`, `pnpm start`       | Migrated, then the regular seed and core's seed (below) |
| `zoonk_test` | Vitest, as each run's template | Migrated, then the regular seed                         |
| `zoonk_e2e`  | Playwright                     | Migrated, then the regular seed                         |

Existing ones only get new migrations, so rerun it whenever you like. In the primary checkout it never replaces a database it didn't create; the only one it rebuilds is a database its own interrupted run left unfinished.

### Environment variables

None is required. To use another local server or database, set `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`, which migrations prefer) in this package's `.env` and in each app's `.env`. Tests and E2E use the checkout's test and E2E databases on the default server unless ignored `.env.test.local` or `.env.e2e.local` files here name others.

Prisma generates the client we use to talk to the database; `pnpm db:setup`, `pnpm dev` and builds generate it.

## Local curriculum content

The regular Prisma seed creates local users, accounts, subscriptions, organizations and progress, plus a few Library courses and one learner persona per goal kind (`v2-*@zoonk.test`). This package writes each persona's history and what's due this week; core's planner lays out the rest of their plans (`pnpm --filter @zoonk/core seed`, which the Prisma seed runs after the regular one), so a seeded plan is the one the app makes.

To refresh the local curriculum from a database copy, run the regular seed once (it creates the local AI organization), then provide the copy's connection string:

```sh
CONTENT_SOURCE_DATABASE_URL='postgresql://...' pnpm --filter @zoonk/db db:sync-content
```

The content sync accepts only local development databases: `zoonk` or `zoonk_wt_<id>_dev`. It replaces the AI organization's catalog: its courses (updated in place by slug), every public Library chapter, lesson, step, variant, skill, item and image, and it adds or updates the organization's words, sentences and pronunciations. It never imports source users or progress, and it never touches private content or learners' own courses. Local learners' links (plans, study blocks, attempts, mistakes, question threads, mastery and example lines) move onto the matching copied content by natural key. The whole sync rolls back if a link can't be matched, or if other local rows point at content it would replace.

Seeded content stays as the seed wrote it. The seed gives its courses and Library rows UUID version 8 ids (`seedId`), which generated content never has, so the sync never reads those rows from the source and never removes or overwrites them locally. Everything under them stays too (a seeded lesson's steps, including ones generated locally, and the pictures they show), so the `v2-*` personas keep their goals, plans and history. A source row that shares a natural key with a row that stays (a seeded course's slug, a Library chapter, lesson or skill identity, an image's reuse key) is left out along with the rows that need it, and the sync logs how many.

## Worktree databases

Run `pnpm worktree:setup` from a linked worktree's root. Codex, T3 Code, and Claude Code run this automatically when they create a worktree. Setup copies missing local environment files from the primary checkout, installs dependencies, and generates Prisma. When the primary checkout's database URL points to a loopback PostgreSQL server (the default does), it also creates:

| Database             | Initial content                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `zoonk_wt_<id>_dev`  | A consistent snapshot of the local `zoonk` database, then this worktree's migrations; without a `zoonk`, the full seed |
| `zoonk_wt_<id>_test` | This worktree's migrations and regular seed data                                                                       |
| `zoonk_wt_<id>_e2e`  | This worktree's migrations and regular seed data                                                                       |

The ID comes from the worktree's absolute path, so branches can be renamed without losing their database. Test databases contain seeded users, organizations, and progress; they do not copy development content. Setup runs the development copy alongside dependency installation and runs independent migrations and seeds in parallel. It prints its elapsed time when all three databases are ready.

Use Node.js 26 with PostgreSQL 18's `psql`, `pg_dump`, and `pg_restore` on `PATH`. On Windows, add PostgreSQL's `bin` directory to `PATH`; when using WSL, install and run these tools inside WSL. The local connection role needs permission to create databases and read the source. An unreachable local PostgreSQL server stops setup with what to do; start it and rerun setup. Remote source URLs skip isolation. The primary checkout keeps its existing databases.

Setup writes development URLs into `packages/db/.env`, into the `.env` of every app that reads the database (creating it when missing), and into any other environment file that already names a database URL, plus ignored `packages/db/.env.test.local` and `.env.e2e.local` overrides. Vitest, Prisma test commands, Playwright, and E2E builds read the same overrides. A command without a configured URL defaults to the linked worktree's database for its mode on the default server. A URL that names a local database the worktree doesn't own, such as the primary checkout's `zoonk`, stops the app, Prisma or script with an error, even when it comes from the shell, so a worktree never writes to another checkout's data; databases on other hosts are used as given. Next apps check this when `next.config.ts` loads, through `databaseUrlAlias()` from `@zoonk/db/next-config` in their `turbopack.resolveAlias`, so a deployed function only reads `DATABASE_URL` and never ships the lookup; a new Next app that reads the database adds the same alias. CI continues to use its configured URLs. Keep using the regular commands, including `pnpm --filter @zoonk/db db:migrate --name <name>`.

The local `zoonk` can be behind the worktree's branch, so setup applies the branch's migrations to the development copy, and `pnpm dev` and `pnpm start` apply new ones before they start; they never migrate `zoonk` itself. Rerunning setup preserves ready databases and existing secrets. It repairs unfinished database initialization without replacing ready worktree data, and adopts a copy with the worktree's name that it didn't create, keeping its rows and filling in what the seed is missing. Until setup has created a copy, Prisma commands that would use it (`migrate`, `db`, `studio`) stop and say to run setup, since Prisma would otherwise create an empty, unseeded copy. If a database is missing, rerun setup to recreate it. Setup prevents simultaneous attempts for the same worktree; if one is already running, let it finish before retrying. Different worktrees can initialize independently.

Each setup also cleans up. A removed worktree's databases go at once, whichever checkout made them, and so do copies an agent made by hand under that worktree's name (`zoonk_wt_<id>_…`). A worktree that still exists keeps its databases however long it goes unused. A copy without ownership metadata whose name matches no worktree git still lists gets the metadata on first sight, and goes after seven days in which no client connected to it; commit and row counts don't count as use, since PostgreSQL's autovacuum moves them on its own. Cleanup never forces a disconnection. It runs when setup runs, so expiration is opportunistic.

A linked worktree's setup also has the local server check each database for autovacuum every 10 minutes instead of every minute, unless you already chose a value: with hundreds of idle copies, the checks alone take a tenth of a core all day. To keep the default, choose it: `ALTER SYSTEM SET autovacuum_naptime = '1min'`, then `SELECT pg_reload_conf()`.

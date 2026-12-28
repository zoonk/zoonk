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

## Local curriculum content

The regular seed creates local users, accounts, subscriptions, organizations and progress, plus a few Library courses and one learner persona per goal kind (`v2-*@zoonk.test`). This package writes each persona's history and what's due this week; core's planner lays out the rest of their plans (`pnpm --filter @zoonk/core seed`, which `db:seed` runs after the regular one), so a seeded plan is the one the app makes.

To refresh the local curriculum from a database copy, run the regular seed once (it creates the local AI organization), then provide the copy's connection string:

```sh
CONTENT_SOURCE_DATABASE_URL='postgresql://...' pnpm --filter @zoonk/db db:sync-content
```

The content sync accepts only local development databases: `zoonk` or `zoonk_wt_<id>_dev`. It makes the AI organization's and the companies' public catalog match the source's: its courses, every public Library chapter, lesson, step, variant, skill, item, item set, image and recording. It also adds or updates the organization's words, sentences and pronunciations. It never imports source users or progress.

Rows are updated in place, courses by slug and the rest by id, so whatever points at one keeps its link. Only rows the source doesn't have are removed, at the end. What points at one of those moves to the source's row with the same identity (a chapter, lesson or skill's key, a screen's earlier version or else its place in the lesson, an image's reuse key), and the whole sync rolls back, naming the links, when there is none. The example lines, tutor answers and drawings made for a removed screen go with it, as when the app deletes a replaced screen.

It never touches private content or learners' own courses: a company's team course, a question written for a private exam, a private source or a team even when its skill is public, and what a private lesson or chapter links to.

Seeded content stays as the seed wrote it. The seed gives its courses and Library rows UUID version 8 ids (`seedId`), which generated content never has, so the sync never reads those rows from the source and never removes or overwrites them locally. Everything under them stays too (a seeded lesson's steps, including ones generated locally, and the pictures they show, with a seeded question's set and picture), so the `v2-*` personas keep their goals, plans and history. A source row that shares an id or a natural key with a row that stays (a seeded or a team course's slug, a Library chapter, lesson or skill identity, an image's reuse key) is left out along with the rows that need it, and the sync logs how many. An image left out this way is already here, so what shows it points at the local one. A question whose picture, recording or set the source keeps private is left out too.

## Worktree databases

Run `pnpm worktree:setup` from a linked worktree's root. Codex, T3 Code, and Claude Code run this automatically when they create a worktree. Setup copies missing local environment files from the primary checkout and installs dependencies. When the primary checkout's database URL points to a loopback PostgreSQL server (the default does), it also creates:

| Database             | Initial content                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `zoonk_wt_<id>_dev`  | A consistent snapshot of the local `zoonk` database, then this worktree's migrations; without a `zoonk` it can copy, the full seed |
| `zoonk_wt_<id>_test` | This worktree's migrations and regular seed data                                                                                   |
| `zoonk_wt_<id>_e2e`  | This worktree's migrations and regular seed data                                                                                   |

The ID comes from the worktree's absolute path, so branches can be renamed without losing their database. Test databases contain seeded users, organizations, and progress; they do not copy development content. Dependencies install, Git LFS files download and the databases are prepared at the same time.

The first worktree with a given set of migrations, seed and `zoonk` rows builds its databases, then leaves a clone of each as a template (`zoonk_template_<hash>_dev`, and `zoonk_template_<hash>_test` for both test databases). Later ones clone the template's files copy-on-write, which takes about a second and shares the disk space, and worktrees that start together wait for one build instead of each running their own. The hash also covers the day, since the seed writes dates around today ([templates.mts](../../scripts/worktree/templates.mts)). Nothing can connect to a template, and dropping one is safe: the next setup builds it again.

Use Node.js 26 with PostgreSQL 18's `psql`, `vacuumdb`, `pg_dump`, and `pg_restore` on `PATH`. On Windows, add PostgreSQL's `bin` directory to `PATH`; when using WSL, install and run these tools inside WSL. The local connection role needs permission to create databases and read the source. An unreachable local PostgreSQL server stops setup with what to do; start it and rerun setup. Remote source URLs skip isolation. The primary checkout keeps its existing databases.

Setup writes development URLs into `packages/db/.env`, into the `.env` of every app that reads the database (creating it when missing), and into any other environment file that already names a database URL, plus ignored `packages/db/.env.test.local` and `.env.e2e.local` overrides. Vitest, test database commands, Playwright, and E2E builds read the same overrides. A command without a configured URL defaults to the linked worktree's database for its mode on the default server. A URL that names a local database the worktree doesn't own, such as the primary checkout's `zoonk`, stops the app or script with an error, even when it comes from the shell, so a worktree never writes to another checkout's data; databases on other hosts are used as given. Next apps check this when `next.config.ts` loads, through `databaseUrlAlias()` from `@zoonk/db/next-config` in their `turbopack.resolveAlias`, so a deployed function only reads `DATABASE_URL` and never ships the lookup; a new Next app that reads the database adds the same alias. CI continues to use its configured URLs. Keep using the regular commands, including `pnpm db:generate --name <name>`.

A branch older than the local `zoonk` can't copy it: when `zoonk` has a migration the worktree doesn't, setup builds the development database from the branch's own migrations and full seed, which takes up to a few minutes on a busy machine. A branch that has merged `main` before its first setup gets the copy; one that's already built keeps its own database and rows.

The local `zoonk` can also be behind the worktree's branch, so setup applies the branch's migrations to the development copy, and `pnpm dev` and `pnpm start` apply new ones before they start; they never migrate `zoonk` itself. Rerunning setup preserves ready databases and existing secrets. It repairs unfinished database initialization without replacing ready worktree data, and adopts a copy with the worktree's name that it didn't create, keeping its rows and filling in what the seed is missing. Until setup has created a copy, commands that would migrate it stop and say to run setup. If a database is missing, rerun setup to recreate it. Setup prevents simultaneous attempts for the same worktree; if one is already running, let it finish before retrying. Different worktrees can initialize independently.

Each setup also starts a cleanup that it doesn't wait for, which logs to `~/.cache/zoonk/cleanup.log`. It keeps the four newest templates of each kind. A removed worktree's databases go at once, whichever checkout made them, and so do copies an agent made by hand under that worktree's name (`zoonk_wt_<id>_…`). A worktree that still exists keeps its databases however long it goes unused. A copy without ownership metadata whose name matches no worktree git still lists gets the metadata on first sight, and goes after seven days in which no client connected to it; commit and row counts don't count as use, since PostgreSQL's autovacuum moves them on its own. Cleanup never forces a disconnection. It runs when setup runs, so expiration is opportunistic.

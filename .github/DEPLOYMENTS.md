# Deployments

GitHub Actions owns every deployment. The Vercel projects keep the Git connection for fetching the exact commit, but `git.deploymentEnabled: false` prevents automatic deployments, so a push starts no Vercel build unless a workflow asks for one.

| Event                            | Checks and deployment                                                                                                                                                                                                                                                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR opened, updated, or reopened  | Code quality, Vitest (unit, database integration and player browser tests), and main/API/brands/people/sites/schools/teams E2E for PRs targeting `main`; a suite that reads nothing the PR changed replays its last pass from turbo's cache. Code quality fails a PR that adds a release post until production has that release. |
| PR touching the code runner      | Build and check the code runner bases its recipes name (same-repository PRs only).                                                                                                                                                                                                                                               |
| Preview requested                | `pnpm preview [pr]` (or "Run workflow" on PR Preview) gives an open same-repository PR Vercel previews of the apps it changes.                                                                                                                                                                                                   |
| PR closed                        | Every six hours, remove the preview addresses and Neon branch of each PR that closed. Running PR Preview without a number does it now.                                                                                                                                                                                           |
| Push to `main`                   | Code quality, unit/integration tests, main/API E2E, and building and checking new code runner bases.                                                                                                                                                                                                                             |
| Staging requested                | `pnpm staging` (or "Run workflow" on Staging) waits for `main`'s newest commit to pass CI, then migrates and deploys staging.                                                                                                                                                                                                    |
| Push to `main` touching the blog | Deploy the blog to production when the push changes `apps/blog`, the lockfile or `turbo.json`, unless a release post announces a version production doesn't have. "Run workflow" on Blog redeploys `main`.                                                                                                                       |
| Push a `v*` tag                  | Run CI if the exact commit has not already passed CI on `main`. This supports hotfix commits outside `main`.                                                                                                                                                                                                                     |
| Publish a stable GitHub release  | Require successful CI for the tagged commit, check that the apps in the stores can work with it, migrate production once, and deploy every production app concurrently.                                                                                                                                                          |
| Publish a prerelease             | No production deployment.                                                                                                                                                                                                                                                                                                        |
| App build requested              | `gh workflow run apps-build.yml --ref <tag>` builds that release's iPhone and Android apps and puts them in TestFlight and Play's internal testing ([app builds and submissions](#app-builds-and-submissions)).                                                                                                                  |
| App submission requested         | `gh workflow run apps-submit.yml --ref <tag> -f notes=…` sends that release's tested builds to review once the owner approves.                                                                                                                                                                                                   |

Production builds don't take their domains when they finish. Once all builds are ready, the release promotes them together and waits until each domain serves its new build, so a build that fails leaves every app on the last release. Only a failure between the three promotions, such as a Vercel outage, can leave the apps on different releases; re-running the release fixes it. Production releases run one at a time, and a waiting one is never replaced.

Staging is on request, for trying `main` before a release: a push to `main` doesn't deploy it. `pnpm staging` starts the Staging workflow on `main`'s newest commit, which waits for that commit's CI like a release does and fails if CI failed. A new request cancels a running one along with the Vercel builds it started. Staging deploys only `main`, since its shared database must only receive migrations that reached `main`: a run started from another branch is skipped and leaves a running deploy alone.

## Configuration contract

Provider tokens live in GitHub repository secrets. Non-secret resource identifiers and deployment selectors live in repository variables. The workflows read these values:

| Setting                                                                                                                                                                                                                                           | Storage            | Purpose                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------- |
| `VERCEL_TOKEN`                                                                                                                                                                                                                                    | Secret             | Access to the nine Vercel projects.                               |
| `VERCEL_ORG_ID`                                                                                                                                                                                                                                   | Variable           | Team owning those projects.                                       |
| `VERCEL_PROJECT_ID_API`, `VERCEL_PROJECT_ID_MAIN`, `VERCEL_PROJECT_ID_ADMIN`, `VERCEL_PROJECT_ID_SITES`, `VERCEL_PROJECT_ID_SCHOOLS`, `VERCEL_PROJECT_ID_PEOPLE`, `VERCEL_PROJECT_ID_TEAMS`, `VERCEL_PROJECT_ID_BRANDS`, `VERCEL_PROJECT_ID_BLOG` | Variables          | App-to-project mapping.                                           |
| `NEON_API_KEY`                                                                                                                                                                                                                                    | Secret             | Neon branch management and connection strings.                    |
| `NEON_PROJECT_ID`                                                                                                                                                                                                                                 | Variable           | Neon project selected by the GitHub integration.                  |
| `NEON_PRODUCTION_BRANCH`                                                                                                                                                                                                                          | Optional variable  | Production branch name or ID; defaults to `production`.           |
| `NEON_STAGING_BRANCH`                                                                                                                                                                                                                             | Optional variable  | Staging branch name or ID; defaults to `staging`.                 |
| `NEON_DATABASE`, `NEON_ROLE`                                                                                                                                                                                                                      | Optional variables | Explicit selection when a branch has multiple databases or roles. |
| `TURBO_TOKEN`, `TURBO_TEAM`                                                                                                                                                                                                                       | Secret, variable   | Turborepo remote cache for CI.                                    |

The workflow resolves the two existing Neon branches and refuses to proceed if either is missing or both resolve to the same branch. The pinned Neon CLI retrieves pooled and direct connection strings and automatically selects a database/role when the branch has only one of each. Ambiguous selection fails instead of choosing arbitrarily. Connection strings are masked and kept within the deployment job.

The Neon project keeps 7 days of history (`history_retention_seconds`), so production can go back to any moment of them. A restored copy with school records is cleaned first ([core schools](../packages/core/src/schools/AGENTS.md)).

PR branches are children of staging, named `preview/pr-<number>`, and are reused by later previews of the same PR. The official Neon create-branch action receives the database/role resolved from the staging parent. The migration owner stays in the job. Set `NEON_ROLE` to that owner when Neon needs a choice.

After migrations, [the same grants as the tests](../packages/db/src/app-role.ts) prepare `zoonk_service` for every database app. Both connection strings use it. It owns no tables and only a transaction that switches roles can read school records. Its password follows the owner's password, so redeploy all apps when rotating it. A preview derives its shared secrets from the service connection.

On the first rollout, the previous release keeps its owner connection until it drains. Rolling back to that release restores its owner connection. The service login and grants can stay in place.

Set the repository variable `VERCEL_PROJECT_ID_SITES` to the ID of `zoonk-sites`. Sites serves the wildcard `*.zoonk.app` and verified company domains. The reserved host `sites.zoonk.app` receives cache invalidations. Set `VERCEL_PROJECT_ID_PEOPLE` to the ID of `zoonk-people`, which serves the wildcard `*.zoonk.me` and people's own verified domains; its reserved host is `people.zoonk.me`. Set the same `APP_CACHE_SECRET` across apps in each environment.

Each Vercel project has a custom environment named `staging` and its own domain:

| App     | Staging             | Production          |
| ------- | ------------------- | ------------------- |
| API     | `api.zoonk.dev`     | `api.zoonk.com`     |
| Main    | `main.zoonk.dev`    | `www.zoonk.com`     |
| Admin   | `admin.zoonk.dev`   | `admin.zoonk.com`   |
| Sites   | `sites.zoonk.dev`   | `sites.zoonk.app`   |
| Schools | `schools.zoonk.dev` | `schools.zoonk.com` |
| Teams   | `teams.zoonk.dev`   | `teams.zoonk.com`   |
| Brands  | `brands.zoonk.dev`  | `brands.zoonk.com`  |
| People  | `people.zoonk.dev`  | `people.zoonk.me`   |

Before a release or a staging run migrates or builds anything, `pnpm deploy check-settings` reads the names of every project's settings and its domain, and stops with what each one lacks (`scripts/deploy/project-settings.mts`). The apps go live together, so one missing setting would otherwise stop them all halfway. Add a setting there when new code can't run without it.

API, Main, Sites, Schools, Teams, Brands and People report server errors to their own Sentry project (`zoonk-api`, `zoonk`, `zoonk-sites`, `zoonk-schools`, `zoonk-teams`, `zoonk-brands`, `zoonk-people`). Create the project before giving the app `SENTRY_AUTH_TOKEN`: with it, the build uploads source maps there. An error on a company's site carries its address as the tag `site.host`.

App settings and service credentials are scoped to the deployment environment. The six database-connected apps people sign in to (API, Main, Admin, Sites, Schools and Teams) share their non-production authentication secret and database; production uses its separate credentials. People reads the same database and gets no authentication secret.

A company's or a person's own domain is attached to the project that serves it with that project's own token: `BRAND_DOMAINS_TOKEN` for Sites and `PEOPLE_DOMAINS_TOKEN` for People, both on the API and Main (and the first on Sites). App/API URLs are supplied explicitly for staging and production.

### Protected API requests

Preview and staging use Vercel Standard Protection and Trusted Sources rules allowing main/admin/sites/schools/teams to call the API in the same environment, and the API, main and admin to call sites, people, teams and schools, whose caches they expire. Server requests attach their short-lived OIDC token in `x-vercel-trusted-oidc-idp-token`. Zoonk's own user authentication and authorization still apply.

Main's browser API calls use its same-origin `/v1` proxy when Vercel's built-in `NEXT_PUBLIC_VERCEL_ENV` is `preview`. Custom environments, including staging, also report `preview`; `NEXT_PUBLIC_VERCEL_TARGET_ENV` identifies their custom name. Vercel supplies these variables automatically with system environment variables exposed. The proxy preserves paths, queries, bodies, streams, and application bearer headers while adding platform authentication on the server. It removes ambient browser cookies and rejects unsafe requests from other origins. `/v1/auth` is excluded; central login and provider callbacks remain on the API host.

Production and local development retain direct API requests and omit these OIDC headers.

Vercel project settings select the build machine for every environment, including production. Admin and Blog use Standard. Main, the API, Sites, Teams, Brands and People use Elastic, which Vercel sizes from each app's last builds, since Main's can run out of memory on Standard.

Only a repeat preview of Main, the API or Admin continues from a saved build, the branch's last one. Every other build starts from nothing: releases, staging, a branch's first preview, the one after a failed preview (a saved build can crash Turbopack, and a failed build doesn't replace it), and Sites, Schools, Teams, Brands, People and Blog always (`fromNothing` in `scripts/deploy/config.mts`). Turbopack holds the saved build's work in memory beside its own, so continuing from an old build is slower than starting over and can run out of memory.

`VERCEL_FORCE_NO_BUILD_CACHE_UPLOAD` tells Vercel not to save a build that nothing will continue from, since it bills the saving like the build. Each app's `next.config.ts` reads it too, and then writes no Turbopack cache. A saved build leaves out the packages no function needs (`scripts/deploy/trim-build-cache.mts`), and a `node_modules` trimmed that way can't be installed over, so the installs remove a restored one first.

Each app's `vercel.json` runs a frozen pnpm install filtered to the app and its workspace dependencies (`--filter <app>...`; pnpm also installs the root tools, including Turbo), then only the app's own build (`--only`), without Turborepo's cache (`--cache=local:,remote:`). With the cache on, Turborepo ends every build by compressing the finished one, and in a release by uploading that copy too. No build can use it: each deployment's URL and ID are part of its hash. Keep this a flag: for a build that starts from nothing Vercel sets `TURBO_FORCE`, and Turborepo then ignores `TURBO_CACHE`. The catalogs aren't extracted again, since CI refuses a commit whose catalogs don't match its code, so a preview of a commit that CI hasn't passed can show a new string's ID. A build's log gives each phase, and its deployment's `duration.timeToContainerExit` is what Vercel bills.

The public sites' pictures (`public/marketing/stills` in Main and in the brands, schools and teams apps) are Git LFS files. Each one's build fetches its own with `pnpm site-pictures:pull <app>`, which fails instead of publishing broken pictures. It's a Turborepo task beside the build, since nothing reads them until Vercel collects `public/` at the end. Keep Git Large File Storage off in the Vercel projects: Vercel ignores `.lfsconfig` and downloads the saved eval results too, on every build.

The API, Main, Admin, Sites, Schools, Teams and Brands build through our own Next.js adapter (`packages/utils/src/build-adapter.ts`), which wraps the one Vercel sets in `NEXT_ADAPTER_PATH`. Sentry's upload of the source maps runs while the pages are written and Vercel packs them, where Next.js would wait for it first, and the build ends when both are done. It also cuts traces to one line in the processes that write pages. So a page that fails to build on Vercel names one line; a local build of the same commit has the whole trace.

Vercel picks the CLI its machines build with. Don't name another in `VERCEL_CLI_VERSION`: each build would install it first.

On-demand concurrency is a Vercel project setting and applies across its environments.

Code runner bases (the Vercel Sandbox snapshots the API forks for each server-run language) are built and checked in CI (`sandbox-bases.yml`), never in a release or a preview, so the ones a release forks already exist and passed. After a push to `main`, the same job removes every base that no deployed, released or open commit can fork, and refuses to when a fact can't be read. A preview still serving an earlier commit of a PR that has since changed a recipe can lose its base: request a new preview. `pnpm --filter @zoonk/core sandbox:prune --dry-run` prints what it would keep and remove.

Firewall rules are set with the Vercel CLI or dashboard, never in a `vercel.json` or anywhere else in this repository: it's public, and a rule anyone can read is a rule anyone can route around.

Vitest and the E2E suites run on every PR and again, without the sites suite, on every push to `main`, whose CI releases and staging require. See [the workflows](workflows/) for check names, matrices, and deployment gates.

## Zoonk for Schools' prices

They're in Stripe and nowhere in our code: two products, each with one monthly price for a student, found by its lookup key (`schools_school_monthly` and `schools_lessons_monthly`). A price is in dollars, with a currency option for every other money a school can pay in. A country whose currency has no option pays in dollars, on the page and in the checkout alike.

**To change an amount,** add a monthly price to the same product, with the new amounts in every currency, and move the lookup key from the old price to it. The public pages show it within fifteen minutes with no release, and the copies of them that AI agents read as Markdown are written by the next one. While neither price has the key, or Stripe doesn't answer, the pages keep the last prices.

**Schools that already pay keep theirs.** Each month only their students are counted again, so don't archive the old price's product. To move one, update its subscription in Stripe to the new price without prorating: its next bill has it. One that adds lessons pays what lessons cost that day.

Schools reads them while its pages are built and after, with the `STRIPE_SECRET_KEY` the API, Main and Admin have. The build asks Stripe and not our API because both apps go live together, and an API that isn't out yet can't answer. A preview without the key shows invented prices.

## Official lists of schools

A new school picks itself from its country's official list, which staff load from a publisher's own file. Until a list is loaded, the search finds nothing and people type their school's name. Load them once the release that brings the command is out, from a checkout of it:

1. Log in with `pnpm zoonk login`.
2. Download and unzip the newest file of each list into a folder of its own, outside the repository:

   | List   | Schools                | File                                                                                                                                                                | Published        |
   | ------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
   | `gias` | England and Wales      | "Establishment fields CSV" of all establishment data, from [Get Information about Schools](https://get-information-schools.service.gov.uk/Downloads)                | Every day        |
   | `inep` | Brazil                 | `Tabela_Escola` and `Tabela_Matricula` of the school census's [microdata](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar) | Once a year      |
   | `nces` | United States, public  | The school directory (`ccd_sch_029`) of the [Common Core of Data](https://nces.ed.gov/ccd/files.asp)                                                                | Once a year      |
   | `pss`  | United States, private | The CSV of the [Private School Universe Survey](https://nces.ed.gov/surveys/pss/pssdata.asp)                                                                        | Every other year |

3. See what each would change, which writes nothing: `pnpm zoonk staff load-schools inep <Tabela_Escola.csv> <Tabela_Matricula.csv>`, and `gias`, `nces` and `pss` with their one file.
4. Run it again with `--apply`.
5. Search for a school you know in each country at `schools.zoonk.com`.

This computer reads the file and sends only what we keep, in parts. Stopped halfway, run it again. A school that left the list is removed only after the whole file arrived, and never when the file has fewer than 80% of the schools we had. Schools already opened from a list keep everything. A publisher that renames a column needs its reader changed in [`sources.ts`](../packages/core/src/schools/official-schools/sources.ts): the comparison then finds no school, or says that nearly all of them would change.

## Preview behavior

Previews are on request, for a person to try a PR: `pnpm preview` previews the current branch's PR, and `pnpm preview <number>` any open PR from this repository. Both start the PR Preview workflow from the PR's branch, which deploys the PR's current commit. Pushing to a PR deploys nothing; request a new preview to see later commits.

Vercel bills every build, so the workflow stops at two previews of a PR and ten of all PRs in 30 days (`scripts/deploy/preview-limit.mts`), however it was started, and `pnpm preview` says so before it starts one. Past that, `--owner-said "<their words>"`, or the box in "Run workflow", says the owner agreed. A canceled preview counts, since Vercel may have built it; one the limit refused, the owner's and the blog's don't. The agents' command guard refuses the other ways to deploy or to start a Vercel Sandbox (`scripts/agents/billed-commands.mts`).

A preview builds the apps whose folder the PR changes, and Main for a change to shared code. The API and Main come with any of them, since people sign in on one and open everything from the other, and Sites with Brands, which leads to a company's page there. `--apps main,sites` names the apps instead. A PR that changes only the blog, such as a new post, gets just the blog, which needs no database; any other creates the PR's Neon branch.

When both deploy, the blog and API share a random newsletter signup secret for that run. The blog gets the API’s PR address at build time and sends its OIDC token with each signup. In the API project’s Trusted Sources, allow the blog’s Preview environment to call Preview. A blog-only preview has no signup form.

Every preview gets its own authentication and follow-up secrets, made from its database's address and shared by the five apps people sign in to. A company can subscribe there with a Stripe test card. Main is told its PR address as its own, because a passkey is bound to the address it was made at.

Previews and staging send email through production's account, so they send only to `@zoonk.com` addresses and skip every other one without an error. Test email on the [local app](../.agents/guides/local-app.md#sign-in), whose mailbox keeps every message.

A preview has no `*.zoonk.app`, so one address serves every company, one at a time: `https://zoonk-sites-pr-<number>-zoonk.vercel.app/?site=<slug>` opens that company's page and `/dashboard?site=<slug>` its dashboard. The choice stays in a cookie until another `?site=`. Links from the other apps already carry it, and production ignores it. A company's own domain can't be connected in a preview, Stripe's events don't reach one, and no schedule runs there.

The people's pages have no wildcard there either: `https://zoonk-people-pr-<number>-zoonk.vercel.app/?name=<name>` opens the page at `<name>.zoonk.me`, until another `?name=`.

The brands site is static and gets no database address. Its server asks the API for a company's page at `/internal/brand-pages` with `BRAND_PAGES_SECRET`: a preview's two projects get one made from its database's address, and staging and production need the same value set on both. In the API project's Trusted Sources, allow the brands project from the same environment, as for the blog. A release checks and moves only the database-connected apps' Skew Protection before migrating.

In production the blog draws its newsletter form only when its Vercel project has `NEWSLETTER_SIGNUP_SECRET` at build time, and the form posts to the API's `/internal/newsletter`, which ships with a release. Set the same value on the API project first, publish the release, then set it on the blog project and run the Blog workflow: a release doesn't redeploy the blog.

These apps build at once. Each points at the others through its PR address, `<project>-pr-<number>-<team>.vercel.app` (for example `zoonk-pr-123-zoonk.vercel.app`), which the workflow moves to each app's new deployment once it's ready, so it always serves the PR's latest preview whatever the branch is called: main/admin receive the API's as `NEXT_PUBLIC_API_URL`, and the API receives main's as `MAIN_APP_URL` for links back to the app and for course cache notifications. An app left out of a preview has no address there, so nothing calls it and a link to it opens production: name the app with `--apps` to follow one. Sign-in pages link back to the trusted app that started the sign-in. Every app with a database receives the same PR database URLs. The API preview uses its own Vercel hostname for self-references. Preview URLs appear in the Actions job summary.

A new request cancels the previous run for the same PR and its queued/building API, Main and Admin deployments; a blog build is short and finishes on its own. Cancellation cleanup is scoped to that run, so it cannot cancel a newer run. Every preview submission and readiness poll verifies that its PR is still open. Pushing to the PR doesn't stop a running preview: it finishes deploying the commit it started with. Fork PRs can't be previewed: the workflow refuses a PR whose branch isn't in this repository.

## Releases and hotfixes

For the regular release, choose a commit that passed CI on `main`, create a `v*` tag on it, and publish a stable GitHub release. The tag workflow reuses successful CI for that exact commit, and the release starts as soon as any CI run of the commit has passed. Publishing the release is the production deployment trigger; no schedule publishes one.

The release job checks out only the deploy scripts, the contract's scripts, the migrations and the workspace manifests, installs only the root and `@zoonk/db`, then requires CI, checks every project has its settings and that every app build in the stores can work with the release, loads the database credentials, checks the web apps run one release, migrates and deploys. The settings check names what a project still needs. CI made the store check too, so it fails only for a build submitted since: its message says what the API has to keep, in a new release. Any other failure is the commit's CI, a migration or build that fails, or a provider outage. Re-run the failed job after an outage: migrations already applied are skipped, and the apps build and go live together again. A failed migration or build needs a fix and a new release.

For a patch, branch from the last successfully deployed release tag, apply the fix, and push a new patch `v*` tag. CI runs for that commit, even when it is outside `main`. Publish its stable GitHub release; the release workflow waits for that commit's CI to succeed. Bring the fix back to `main` through a PR, using a cherry-pick when merging the hotfix branch would reintroduce unrelated release history. Hotfix branches must include this deployment automation; tags predating its introduction need the automation brought forward first.

App builds never migrate a database. Each deployment workflow migrates once before starting the builds. Migrations must support the previously deployed apps while the new builds run and switch domains. So before migrating, a production release stops if its apps serve different releases, as an outage between promotions can leave them, and moves each project's Skew Protection boundary to the deployment its domain serves, so open tabs stop reaching older deployments. Hotfix migrations must not depend on unreleased migrations from `main`.

## App builds and submissions

Two workflows of their own ship the apps, so neither can hold back or fail a web release. [zoonk-app-release](../.agents/skills/zoonk-app-release/SKILL.md) has the procedure and [its setup reference](../.agents/skills/zoonk-app-release/references/setup.md) every secret, environment and store permission.

**`apps-build.yml`** runs by hand on a release's tag, when that release is about to go to the stores. A new run replaces one still building. Its `ios` and `android` jobs run apart, in the `app-testing` environment, whose keys can upload builds to testers and nothing else. `ios` packages the app `apple.yml` compiled on main, and compiles only when there is none for that commit ([store builds](../apps/apple/setup.md#store-builds)). `ios-processed` then waits until Apple can review the build. `ios-tests` runs the iPhone suite meanwhile, and `apps-submit.yml` refuses an iPhone app whose tests didn't pass (`scripts/deploy/require-app-tests.mts`). Version and build number come from the tag (`scripts/deploy/app-release.mts`), and a build the store already has ends as a success. So does Android's while Google is reviewing a version, without building: committing anything to Play cancels that review (`changesInReviewBehavior`), so the upload refuses to unless the run was started with `replace-review`.

**`apps-submit.yml`** runs by hand on a tag:

- `protect` holds no store key. It cancels a submission still waiting for approval, checks the notes (`store-notes.mts`), tags the release's commit `ios-v*` and `android-v*`, and only then checks that the builds can read the API at production and on `main` (`check-candidate.mts`). In that order a contract change can't slip between: one merged before is on `main` when the check runs, and one merged later has CI that sees the tags.
- `ios` and `android` wait for the owner in the `app-stores` environment, then send the build testers have to review with [fastlane](../scripts/deploy/fastlane/Fastfile). They build nothing, hold no signing key, and do nothing when the build was already sent, so a failed one can be re-run.
- `clean` deletes the tag of a build whose store job never started (`store-tags.mts`), since nobody has it. The next submission's `protect` does the same for a run that ended without it.

**`apps-pictures.yml`** runs by hand on a tag. After the owner approves, it uploads that release's new App Store pictures and puts them on the next version's page ([store_pictures.rb](../scripts/deploy/fastlane/store_pictures.rb)). No submission runs it or waits for it.

The approval is a convention for agents, not a lock: they use the owner's GitHub login, so `scripts/agents/guard-command.mts` blocks the commands that approve a deployment or change an environment.

## Local verification

Run `pnpm test:deploy` for deployment orchestration tests and `pnpm --filter @zoonk/utils test src/url.test.ts src/origin.test.ts` for API URL/origin behavior. Tests intercept the provider HTTP calls and Neon CLI execution; they never deploy or migrate a live database.

Local tests exercise orchestration at the provider boundaries. They do not verify live credentials, remote builds, migration permissions, or Vercel-protected cross-project requests.

## Code runner base names

Each API deployment records `ciSandboxManifest`, a SHA-256 digest of the ordered names in [sandbox-bases.json](../scripts/deploy/sandbox-bases.json) and its `ciCommitSha`. The list travels in Git because staging and production check out only part of the repository. Regenerate it after a recipe change from the repository root with `pnpm --filter @zoonk/core --silent sandbox:manifest > scripts/deploy/sandbox-bases.json`. The Core manifest test checks every name against the recipes, including retired languages.

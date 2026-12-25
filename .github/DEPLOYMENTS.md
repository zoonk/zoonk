# Deployments

GitHub Actions owns every deployment. The Vercel projects keep the Git connection for fetching the exact commit, but `git.deploymentEnabled: false` prevents automatic deployments, so a push starts no Vercel build unless a workflow asks for one.

| Event                            | Checks and deployment                                                                                                                                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR opened, updated, or reopened  | Code quality, Vitest (unit, database integration and player browser tests), and main/API/brands/sites/schools E2E for PRs targeting `main`; a suite that reads nothing the PR changed replays its last pass from turbo's cache. Code quality fails a PR that adds a release post until production has that release. |
| PR touching the code runner      | Build and check the code runner bases its recipes name (same-repository PRs only).                                                                                                                                                                                                                                  |
| Preview requested                | `pnpm preview [pr]` (or "Run workflow" on PR Preview) gives an open same-repository PR Vercel previews of the apps it changes.                                                                                                                                                                                      |
| PR closed                        | Cancel remaining preview builds, remove the PR's preview addresses and delete its Neon branch.                                                                                                                                                                                                                      |
| Push to `main`                   | Code quality, unit/integration tests, main/API E2E, and building and checking new code runner bases.                                                                                                                                                                                                                |
| Staging requested                | `pnpm staging` (or "Run workflow" on Staging) waits for `main`'s newest commit to pass CI, then migrates and deploys staging.                                                                                                                                                                                       |
| Push to `main` touching the blog | Deploy the blog to production when the push changes `apps/blog`, the lockfile or `turbo.json`, unless a release post announces a version production doesn't have. "Run workflow" on Blog redeploys `main`.                                                                                                          |
| Push a `v*` tag                  | Run CI if the exact commit has not already passed CI on `main`. This supports hotfix commits outside `main`.                                                                                                                                                                                                        |
| Publish a stable GitHub release  | Require successful CI for the tagged commit, check that the apps in the stores can work with it, migrate production once, and deploy every production app concurrently.                                                                                                                                             |
| Publish a prerelease             | No production deployment.                                                                                                                                                                                                                                                                                           |
| App build requested              | `gh workflow run apps-build.yml --ref <tag>` builds that release's iPhone and Android apps and puts them in TestFlight and Play's internal testing ([app builds and submissions](#app-builds-and-submissions)).                                                                                                     |
| App submission requested         | `gh workflow run apps-submit.yml --ref <tag> -f notes=…` sends that release's tested builds to review once the owner approves.                                                                                                                                                                                      |

Production builds don't take their domains when they finish. Once all builds are ready, the release promotes them together and waits until each domain serves its new build, so a build that fails leaves every app on the last release. Only a failure between the three promotions, such as a Vercel outage, can leave the apps on different releases; re-running the release fixes it. Production releases are serialized with GitHub's `queue: max`; up to 100 runs can wait without replacing one another.

Staging is on request, for trying `main` before a release: a push to `main` doesn't deploy it. `pnpm staging` starts the Staging workflow on `main`'s newest commit, which waits for that commit's CI like a release does and fails if CI failed. A new request cancels a running one along with the Vercel builds it started. Staging deploys only `main`, since its shared database must only receive migrations that reached `main`: a run started from another branch is skipped and leaves a running deploy alone.

## Configuration contract

Provider tokens live in GitHub repository secrets. Non-secret resource identifiers and deployment selectors live in repository variables. The workflows read these values:

| Setting                                                                                                                                                                                    | Storage            | Purpose                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ----------------------------------------------------------------- |
| `VERCEL_TOKEN`                                                                                                                                                                             | Secret             | Access to the six Vercel projects.                                |
| `VERCEL_ORG_ID`                                                                                                                                                                            | Variable           | Team owning those projects.                                       |
| `VERCEL_PROJECT_ID_API`, `VERCEL_PROJECT_ID_MAIN`, `VERCEL_PROJECT_ID_ADMIN`, `VERCEL_PROJECT_ID_SITES`, `VERCEL_PROJECT_ID_SCHOOLS`, `VERCEL_PROJECT_ID_BRANDS`, `VERCEL_PROJECT_ID_BLOG` | Variables          | App-to-project mapping.                                           |
| `NEON_API_KEY`                                                                                                                                                                             | Secret             | Neon branch management and connection strings.                    |
| `NEON_PROJECT_ID`                                                                                                                                                                          | Variable           | Neon project selected by the GitHub integration.                  |
| `NEON_PRODUCTION_BRANCH`                                                                                                                                                                   | Optional variable  | Production branch name or ID; defaults to `production`.           |
| `NEON_STAGING_BRANCH`                                                                                                                                                                      | Optional variable  | Staging branch name or ID; defaults to `staging`.                 |
| `NEON_DATABASE`, `NEON_ROLE`                                                                                                                                                               | Optional variables | Explicit selection when a branch has multiple databases or roles. |
| `TURBO_TOKEN`, `TURBO_TEAM`                                                                                                                                                                | Secret, variable   | Turborepo remote cache for CI.                                    |

The workflow resolves the two existing Neon branches and refuses to proceed if either is missing or both resolve to the same branch. The pinned Neon CLI retrieves pooled and direct connection strings and automatically selects a database/role when the branch has only one of each. Ambiguous selection fails instead of choosing arbitrarily. Connection strings are masked and kept within the deployment job.

PR branches are children of staging, named `preview/pr-<number>`, and are reused by later previews of the same PR. The official Neon create-branch action receives the database/role resolved from the staging parent. The migration owner stays in the job. Set `NEON_ROLE` to that owner when Neon needs a choice.

After migrations, [the same grants as the tests](../packages/db/src/app-role.ts) prepare `zoonk_service` for every database app. Both connection strings use it. It owns no tables and only a transaction that switches roles can read school records. Its password follows the owner's password, so redeploy all apps when rotating it. A preview derives its shared secrets from the service connection.

On the first rollout, the previous release keeps its owner connection until it drains. Rolling back to that release restores its owner connection. The service login and grants can stay in place.

Set the repository variable `VERCEL_PROJECT_ID_SITES` to the ID of `zoonk-sites`. Sites serves the wildcard `*.zoonk.app` and verified company domains. The reserved host `sites.zoonk.app` receives cache invalidations. Set the same `APP_CACHE_SECRET` across apps in each environment.

Each Vercel project has a custom environment named `staging` and its own domain:

| App     | Staging             | Production          |
| ------- | ------------------- | ------------------- |
| API     | `api.zoonk.dev`     | `api.zoonk.com`     |
| Main    | `main.zoonk.dev`    | `www.zoonk.com`     |
| Admin   | `admin.zoonk.dev`   | `admin.zoonk.com`   |
| Sites   | `sites.zoonk.dev`   | `sites.zoonk.app`   |
| Schools | `schools.zoonk.dev` | `schools.zoonk.com` |
| Brands  | `brands.zoonk.dev`  | `brands.zoonk.com`  |

Before a release or a staging run migrates or builds anything, `pnpm deploy check-settings` reads the names of every project's settings and its domain, and stops with what each one lacks (`scripts/deploy/project-settings.mts`). The apps go live together, so one missing setting would otherwise stop them all halfway. Add a setting there when new code can't run without it.

API, Main, Sites, Schools and Brands report server errors to their own Sentry project (`zoonk-api`, `zoonk`, `zoonk-sites`, `zoonk-schools`, `zoonk-brands`). Create the project before giving the app `SENTRY_AUTH_TOKEN`: with it, the build uploads source maps there. An error on a company's site carries its address as the tag `site.host`.

App settings and service credentials are scoped to the deployment environment. The five database-connected apps (API, Main, Admin, Sites and Schools) share their non-production authentication secret and database; production uses its separate credentials. App/API URLs are supplied explicitly for staging and production.

### Protected API requests

Preview and staging use Vercel Standard Protection and Trusted Sources rules allowing main/admin/sites/schools to call the API in the same environment, and the API, main and admin to call sites and schools, whose caches they expire. Server requests attach their short-lived OIDC token in `x-vercel-trusted-oidc-idp-token`. Zoonk's own user authentication and authorization still apply.

Main's browser API calls use its same-origin `/v1` proxy when Vercel's built-in `NEXT_PUBLIC_VERCEL_ENV` is `preview`. Custom environments, including staging, also report `preview`; `NEXT_PUBLIC_VERCEL_TARGET_ENV` identifies their custom name. Vercel supplies these variables automatically with system environment variables exposed. The proxy preserves paths, queries, bodies, streams, and application bearer headers while adding platform authentication on the server. It removes ambient browser cookies and rejects unsafe requests from other origins. `/v1/auth` is excluded; central login and provider callbacks remain on the API host.

Production and local development retain direct API requests and omit these OIDC headers.

Vercel project settings select the build machine for every environment, including production. Admin, Brands and Blog use Standard. Main and API use Elastic so Vercel can size builds for their resource needs. Main previously ran out of memory on Standard when writing a cold Turbopack cache. Vercel saves every `node_modules` folder in the repository after each build, and no setting skips that: packing all of it took about a minute of every build, which is billed like the build. So each app's `vercel.json` runs a frozen pnpm install filtered to the app and its workspace dependencies (`--filter <app>...`; pnpm also installs the root tools, including Turbo and the translation extractor). After Next builds the app, `scripts/deploy/trim-build-cache.mts` keeps the packages in Vercel's function manifests in place and links the rest to a temporary directory outside `node_modules`, so Vercel skips their contents when it saves the cache. Only the deployment workflows set `ZOONK_TRIM_BUILD_CACHE`. Without the Vercel adapter's file maps the script leaves the install alone.

Main, the API and Admin restore Vercel's build cache for the Turbopack cache their builds write: a warm one takes the API's compile from about 35 seconds to 3. A trimmed `node_modules` can't be installed over, so their installs remove the restored one first. The blog compiles in 3 seconds, so it builds without restoring and writes no Turbopack cache on Vercel. A build's log gives each phase, and its deployment's `duration.timeToContainerExit` is what Vercel bills.

The public sites' pictures (`public/marketing/stills` in Main and in the brands and schools apps) are Git LFS files. Each one's build fetches its own with `pnpm site-pictures:pull <app>`, which fails instead of publishing broken pictures. Keep Git Large File Storage off in the Vercel projects: Vercel ignores `.lfsconfig` and downloads the saved eval results too, 1.4 GB on every build.

Every app keeps Next's default build worker count (one fewer than the cores). On-demand concurrency is a Vercel project setting and applies across its environments. Production deployment requests are submitted concurrently; their actual build start times depend on available build capacity.

Code runner bases (the Vercel Sandbox snapshots the API forks for each server-run language) are built in CI, never in a release. `sandbox-bases.yml` runs on a PR that touches the code runner and in every `main` and tag CI run: it builds each base whose recipe is new and checks a fork of it once (hello prints hello, a broken program reports its line, the learner can't sudo, write outside its directory, connect out or outlive its limit). Since a release requires its commit's CI, the bases it forks already exist and passed. A preview doesn't build bases: the PR's own check built any its recipes name. After a push to `main`, the same job removes every base nothing can fork any more, with its snapshots (deleting a sandbox alone keeps them billed), and forks left over for a day: it keeps the bases named by what production and staging serve, the three production releases before it (a rollback builds nothing), release tags newer than production, every `main` commit since production (any can be released without new CI) and open PRs' heads. A preview still serving an earlier commit of a PR that has since changed a recipe can lose that commit's base, until a new preview is requested. It reads each commit's own naming code, refuses to remove anything when a fact can't be read or production names a base that doesn't exist, and never fails CI. `pnpm --filter @zoonk/core sandbox:prune --dry-run` prints what it would keep and remove.

Firewall rules are set with the Vercel CLI or dashboard, never in a `vercel.json` or anywhere else in this repository: it's public, and a rule anyone can read is a rule anyone can route around.

Vitest and the E2E suites run on every PR and again, without the sites suite, on every push to `main`, whose CI releases and staging require. See [the workflows](workflows/) for check names, matrices, and deployment gates.

## Preview behavior

Previews are on request: `pnpm preview` previews the current branch's PR, and `pnpm preview <number>` any open PR from this repository. Both start the PR Preview workflow from the PR's branch, which deploys the PR's current commit. Pushing to a PR deploys nothing; request a new preview to see later commits.

The workflow deploys only the apps the PR changes. A change under `apps/blog` deploys a blog preview, which needs no database: a PR that changes only the blog, such as a new post, gets just the blog, in about a minute. A change anywhere else creates the PR's Neon branch and deploys the four database-connected apps and the brands site.

When both deploy, the blog and API share a random newsletter signup secret for that run. The blog gets the API’s PR address at build time and sends its OIDC token with each signup. In the API project’s Trusted Sources, allow the blog’s Preview environment to call Preview. A blog-only preview has no signup form.

Every preview gets its own authentication and follow-up secrets, made from its database's address and shared by the four database-connected apps, and an invented `BRAND_AI_PRICE`, so a company can subscribe with a Stripe test card. Main is told its PR address as its own, because a passkey is bound to the address it was made at.

A preview has no `*.zoonk.app`, so one address serves every company, one at a time: `https://zoonk-sites-pr-<number>-zoonk.vercel.app/?site=<slug>` opens that company's page and `/dashboard?site=<slug>` its dashboard. The choice stays in a cookie until another `?site=`. Links from the other apps already carry it, and production ignores it. A company's own domain can't be connected in a preview, Stripe's events don't reach one, and no schedule runs there.

The brands site is static and gets no database address. Its server asks the API for a company's page at `/internal/brand-pages` with `BRAND_PAGES_SECRET`: a preview's two projects get one made from its database's address, and staging and production need the same value set on both. In the API project's Trusted Sources, allow the brands project from the same environment, as for the blog. A release checks and moves only the database-connected apps' Skew Protection before migrating.

In production the blog draws its newsletter form only when its Vercel project has `NEWSLETTER_SIGNUP_SECRET` at build time, and the form posts to the API's `/internal/newsletter`, which ships with a release. Set the same value on the API project first, publish the release, then set it on the blog project and run the Blog workflow: a release doesn't redeploy the blog.

These apps build at once. Each points at the others through its PR address, `<project>-pr-<number>-<team>.vercel.app` (for example `zoonk-pr-123-zoonk.vercel.app`), which the workflow moves to each app's new deployment once it's ready, so it always serves the PR's latest preview whatever the branch is called: main/admin receive the API's as `NEXT_PUBLIC_API_URL`, and the API receives main's as `MAIN_APP_URL` for links back to the app and for course cache notifications. Sign-in pages link back to the trusted app that started the sign-in. All three receive the same PR database URLs. The API preview uses its own Vercel hostname for self-references. Preview URLs appear in the Actions job summary.

A new request cancels the previous run for the same PR and its queued/building API, Main and Admin deployments; a blog build is short and finishes on its own. Cancellation cleanup is scoped to that run, so it cannot cancel a newer run. Every preview submission and readiness poll verifies that its PR is still open. Pushing to the PR doesn't stop a running preview: it finishes deploying the commit it started with. Fork PRs can't be previewed: the workflow refuses a PR whose branch isn't in this repository.

## Releases and hotfixes

For the regular release, choose a commit that passed CI on `main`, create a `v*` tag on it, and publish a stable GitHub release. The tag workflow reuses successful CI for that exact commit, and the release starts as soon as any CI run of the commit has passed. Publishing the release is the production deployment trigger; the weekly cadence is determined by when releases are published.

The release job checks out only the deploy scripts, the contract's scripts, the migrations and the workspace manifests, installs only the root and `@zoonk/db`, then requires CI, checks every project has its settings and that every app build in the stores can work with the release, loads the database credentials, checks the web apps run one release, migrates and deploys. The settings check names what a project still needs. CI made the store check too, so it fails only for a build submitted since: its message says what the API has to keep, in a new release. Any other failure is the commit's CI, a migration or build that fails, or a provider outage. Re-run the failed job after an outage: migrations already applied are skipped, and the apps build and go live together again. A failed migration or build needs a fix and a new release.

For a patch, branch from the last successfully deployed release tag, apply the fix, and push a new patch `v*` tag. CI runs for that commit, even when it is outside `main`. Publish its stable GitHub release; the release workflow waits for that commit's CI to succeed. Bring the fix back to `main` through a PR, using a cherry-pick when merging the hotfix branch would reintroduce unrelated release history. Hotfix branches must include this deployment automation; tags predating its introduction need the automation brought forward first.

App builds never migrate a database. Each deployment workflow migrates once before starting the builds. Migrations must support the previously deployed apps while the new builds run and switch domains. So before migrating, a production release stops if its apps serve different releases, as an outage between promotions can leave them, and moves each project's Skew Protection boundary to the deployment its domain serves, so open tabs stop reaching older deployments. Hotfix migrations must not depend on unreleased migrations from `main`.

## App builds and submissions

Two workflows of their own ship the apps, so neither can hold back or fail a web release. [zoonk-app-release](../.agents/skills/zoonk-app-release/SKILL.md) has the procedure and [its setup reference](../.agents/skills/zoonk-app-release/references/setup.md) every secret, environment and store permission.

**`apps-build.yml`** runs by hand on a release's tag, when that release is about to go to the stores. A new run replaces one still building. Its `ios` and `android` jobs run apart, in the `app-testing` environment, whose keys can upload builds to testers and nothing else. Version and build number come from the tag (`scripts/deploy/app-release.mts`), and a build the store already has ends as a success. So does Android's while Google is reviewing a version, without building: committing anything to Play cancels that review (`changesInReviewBehavior`), so the upload refuses to unless the run was started with `replace-review`.

**`apps-submit.yml`** runs by hand on a tag:

- `protect` holds no store key. It cancels a submission still waiting for approval, checks the notes (`store-notes.mts`), tags the release's commit `ios-v*` and `android-v*`, and only then checks that the builds can read the API at production and on `main` (`check-candidate.mts`). In that order a contract change can't slip between: one merged before is on `main` when the check runs, and one merged later has CI that sees the tags.
- `ios` and `android` wait for the owner in the `app-stores` environment, then send the build testers have to review with [fastlane](../scripts/deploy/fastlane/Fastfile). They build nothing, hold no signing key, and do nothing when the build was already sent, so a failed one can be re-run.
- `clean` deletes the tag of a build whose store job never started (`store-tags.mts`), since nobody has it. The next submission's `protect` does the same for a run that ended without it.

The approval is a convention for agents, not a lock: they use the owner's GitHub login, so `scripts/agents/guard-command.mts` blocks the commands that approve a deployment or change an environment.

## Local verification

Run `pnpm test:deploy` for deployment orchestration tests and `pnpm --filter @zoonk/utils test src/url.test.ts src/origin.test.ts` for API URL/origin behavior. Tests intercept the provider HTTP calls and Neon CLI execution; they never deploy or migrate a live database.

Local tests exercise orchestration at the provider boundaries. They do not verify live credentials, remote builds, migration permissions, or Vercel-protected cross-project requests.

## Report unused code runner bases offline

Each API deployment records `ciSandboxManifest`, a SHA-256 digest of the ordered names in [sandbox-bases.json](../scripts/deploy/sandbox-bases.json) and its `ciCommitSha`. The list travels in Git because staging and production check out only part of the repository. Regenerate it after a recipe change from the repository root with `pnpm --filter @zoonk/core --silent sandbox:manifest > scripts/deploy/sandbox-bases.json`. The Core manifest test checks every name against the recipes, including retired languages.

Run `pnpm deploy:report-bases <API-project-ID> <inventory.json>` on a redacted local export. It makes no service calls. The input has four keys. [The synthetic example](../scripts/deploy/report-sandbox-bases.test.mts) shows the exact fields.

- `deployments`, `sandboxes` and `snapshots` each have `projectId`, `capturedAt` (Unix milliseconds), `complete: true`, `next: null` and `rows`. Combine every page from the same API project within the last hour. Mark incomplete if anything changed during capture or any pages, environments or references might be missing.
- `deployments.productionId` identifies the live release. Rows come from an independent, unfiltered deployment listing with ID, project ID and Git SHA. Include every retained deployment, even rollbacks, staging, previews and pending builds. Never select by metadata availability or age.
- `manifests` has one record per deployment ID with its project ID, actual deployment metadata and the ordered base names from that commit. Set `recipesVerified` only with independent evidence the manifest test passed on that exact SHA. A deployment predating these records blocks the report. The digest checks consistency. It cannot establish that a supplied export is complete or authentic.
- `sandboxes` and `snapshots` contain the listed bases and their snapshots, joined by `currentSnapshotId`. Include timestamps in milliseconds and reported sizes in bytes. Keep absent values unknown.

A nonempty `blocked` reason rules out every candidate. Otherwise, a row with `hold: null` identifies a stopped, verified base outside the current and deployed manifests with more than 14 days since its last change or use. `candidateBytes` sums those snapshot sizes. The report never deletes anything and gives no authority to delete.

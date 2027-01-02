# Architecture map

Where each part of Zoonk lives and which way imports flow. A workspace's own `AGENTS.md` or `README.md` holds its rules; this page only tells you where to start.

## Packages

Each package's code imports only the ones listed before it; the one exception is `db`'s seed, which types a goal's details with `ai`. So a package's callers sit after it: changing its contract reaches the packages below it and the apps. `import/no-cycle` fails a loop, and a package can import only what its `package.json` lists.

- `utils`: shared data and general helpers, including browser utilities (request lifetimes, cookies, downloads). Imports no other workspace.
- `company-prices`: what a company pays for its page and the words that say it, so its bill and every screen with a price say the same. Its catalog is loaded with the app's.
- `page-markdown`: writes the Markdown an AI agent reads of each public page, and `llms.txt`, from the HTML `next build` wrote. Main, `brands`, `schools`, `teams` and `blog` each list their pages in a `markdown-site.ts`.
- `paper-scan`: answer cards and answer sheets: their layout in millimeters, their drawing, and reading them from a camera's pixels, on the phone, with no picture kept ([README](../../packages/paper-scan/README.md)).
- `usage-data`: whether a visitor may be counted, and Vercel's count of visits, for every web app: their choice, the country that decides where a yes comes first (`/api/country`), and the count itself. What asks for the choice is `learner-web`'s.
- `db`: the database tables, migrations, client and seed ([db](../../packages/db/AGENTS.md)). Its client belongs to `core`, `auth`, `admin`, `evals` and tests; other apps import only its types and enums.
- `ai`: every model call: tasks, prompts, model choice, gateway and pricing ([ai](../../packages/ai/AGENTS.md)). It knows nothing about learners or the database.
- `mailer`: sends email, and catches it in a local inbox in development.
- `i18n`: the translation catalogs and the scripts that build them.
- `testing` and `e2e`: test helpers (database fixtures, the test clock, statement counting) and Playwright's shared setup. Tests import them, and so do the player's previews, which reuse the fixtures.
- `ui`: the design system's components, patterns, hooks, styles and interaction helpers ([boundary](../../AGENTS.md#architecture-shared-by-all-workspaces), [README](../../packages/ui/README.md)).
- `auth`: Better Auth's setup, sessions, accounts and subscriptions.
- `core`: every business rule, permission check, read, write, admission and follow-up ([core](../../packages/core/AGENTS.md)). Apps call it; it never imports an app. What others may see of a person, and every change to someone's own page, follows [people's pages](people-pages.md).
- `learn`: the learner's screens (Learn, Full plan, Practice, Progress, exams, onboarding and the rest) as components that render core's view models; an app injects routes, auth and data ([README](../../packages/learn/README.md)).
- `player`: the lesson player that runs a lesson's screens ([README](../../packages/player/README.md)).
- `review`: a content change before and after, and the bar that decides on it. Admin, Zoonk's approval page and a company's dashboard pass in their own words and actions.
- `print`: what a school prints, as components, and the server step that makes many of them one accessible PDF ([README](../../packages/print/README.md)).
- `learner-web`: what a Next.js app needs to serve `learn`'s and `player`'s screens: their route views, Server Actions, browser session, navigation and words. Main and `sites` mount them; each keeps its route files and says what's its own with `LearnerSiteProvider`.
- `editor`: the lesson editor, where people write and change a lesson as learners read it ([README](../../packages/editor/README.md)). `sites` mounts it and passes in its actions; any app whose people write lessons can.
- `oxlint-plugin` and `tsconfig`: our lint rules and shared TypeScript settings ([plugin](../../packages/oxlint-plugin/AGENTS.md)).

## Apps

Apps deliver: routes, HTTP, pages, translations and metadata. They never import each other. `main`, `api` and `playground` reach the database only through `core`, apart from Main's sitemaps (`zoonk/no-app-database`); `admin` and `evals` are internal tools that also query it directly.

- `main`: the web app learners use ([main](../../apps/main/AGENTS.md)).
- `sites`: every company's learning site, from one app: its proxy puts the request's host before the language (`[host]/[lang]`).
- `people`: somebody's own page, at `name.zoonk.me` or their own domain: one app for everyone's, static, with no sign-in and no script of ours ([people](../../apps/people/AGENTS.md)).
- `api`: the public API the native apps call, plus every workflow that generates content ([api](../../apps/api/AGENTS.md)).
- `apple` and `android`: the native apps, built on the API's contract; `apple` holds two, Zoonk and Zoonk School, on one lesson code ([Apple](../../apps/apple/AGENTS.md), [Android](../../apps/android/AGENTS.md)).
- `admin`: the staff web app for production data ([admin](../../apps/admin/AGENTS.md)).
- `cli`: `pnpm zoonk`, a client of the API with no dependencies, for staff and later for learners ([CLI](../../apps/cli/AGENTS.md)).
- `evals`: command-line comparisons that pick each AI task's model and prompt ([evals](../../apps/evals/AGENTS.md)).
- `playground`: the design system's gallery and screen previews ([playground](../../apps/playground/AGENTS.md)).
- `schools`: where teachers, students, families and a school's staff work, with its static public site ([schools](../../apps/schools/AGENTS.md)).
- `teams`: where a company trains its own people, with its static public site ([teams](../../apps/teams/AGENTS.md)).
- `brands`: the site where companies get a page from their website, static and in every app language ([brands](../../apps/brands/AGENTS.md)).
- `blog` and `mailbox`: the public blog, and the local inbox that shows development email.

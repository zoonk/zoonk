<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# Schools (schools.zoonk.com)

One app for everyone in a school: teachers, students, families, the office and the principal. Its public pages are static; the rest is signed in.

- **Public pages are `[lang]/(site)`,** drawn with the public site's kit ([public site](../../.agents/skills/zoonk-design/references/public-site.md)) and `public-site.css`. Only `/codes` and the forms (`SiteForm`) ask our server anything. A new one joins `src/lib/alternates.ts` and `src/lib/markdown-site.ts`.
- **Pages with the sidebar are `[lang]/(app)`.** Its one layout draws the frame and never remounts. A page the sidebar lists draws `SchoolRootPage` and joins `useSchoolPlaces`; one opened from it draws `PlaceChildPage` from `@zoonk/learn/shell/place-page`.
- **A full-screen task sits beside `(app)`,** with a layout that imports `utilities.css` and wraps `AppMessages` and `SchoolProviders`.
- **The public site says only what the app does today.** A PR that adds or changes something people in a school do updates these pages in the same change, and each sentence on `/safety` is true of the code and tested. Nothing that starts switched off is sold there, and what a country doesn't have (cards to hold up, an official exam) is left out of its language's pages (`src/components/site/own-place.ts`).
- **Prices are Stripe's** (`getPrices` in core), never typed in a page. The visitor's location picks the currency: the proxy serves a static copy of `/` and `/pricing` for each. No other public page names an amount or a discount.
- **Say what a school gets, never how it's made,** such as content written on demand.
- **The pages' pictures** are the studio's `school-*` screens, listed in `src/lib/pieces.ts`. After changing one, or translating its words, run `pnpm --filter studio studio` and `pnpm --filter studio marketing:site-stills --site schools --base http://127.0.0.1:5199`.
- **Read the session inside a `Suspense`,** never in a layout or at a page's top. A page nobody signed in to shows `SignInGate` under its title. A cookie, header or parameter a page reads is named in the root layout's `instant` sample.
- **A class as faces, skills or days is drawn once,** in `components/class`: `FaceGrid` (faces to tap, by thumb or by typing a name), `SkillCells`, `DayCells`, `Face`.
- **A device keeps four things for later,** sealed and two days at most: attendance, a class's questions, tests read from paper and a student's own test ([what it keeps](src/offline/AGENTS.md)). A change that joins them goes to a route, never a Server Action.
- **The camera is `src/camera`** for whatever a phone reads, cards and paper, and nothing keeps, draws or sends a frame ([the camera](src/camera/AGENTS.md)).
- **A test's sheet is printed and read by `getSheetPages`** (`src/lib/tests`). Its measures never change: old sheets still get read.
- **The class's board** (`/board`) is a computer nobody signed in on. It draws only what the teacher's phone put there, sized (`cqw`) for the back row: no student's name, no score, and no answer before "Show the answer".
- **Children use the signed-in screens,** so nothing in them counts visits or presses. Visit counts live only in `(site)/layout.tsx`.
- **Every school and person in a drawing or a test is made up,** and comes from several countries.
- **The icon** is our mark on pencil yellow (`#FFC72C`): web, iOS and Android.
- **Whose school a page shows** comes from `getCurrentSchool`, for its lists and its menu. A page about something finds its school from that thing, and an action names the school its form was drawn for, never the current one.
- **A page nobody may open answers as one that isn't there:** `readyOrMissing` on the capability's answer. A menu shows only what `areas` has.
- **Ways in are `[lang]/(enter)`,** with nothing of anybody around them. What a card's square or an invitation's link holds comes after the address's `#`, so no server writes it down, and leaves the address as soon as it's read.
- **A child signs in on a device somebody else just used.** The page is replaced and never pushed, the browser's storage is cleared (`leave-device.ts`), and an adult signed in here or on Zoonk itself is asked to log out first.
- **A new school starts with one question to a page** (`components/setup`), and is asked nothing we can tell: its country is where the visitor is. It gets from its name to a first lesson with no person of ours, no list of students and nothing signed. The seeded schools already have hours, plans and a year that began, which hides what's missing: before a change to the first hour is done, open a school as somebody new, from the home page to a lesson being written, also in the holidays and in a country whose curriculum we don't have.
- **A labeled box is `TextField`,** a few fields that save together are a `FormSheet`, and a page still being read is `ListPage` or `ReadPage`.
- **A write goes through `useChange`,** which asks for the second step when it's needed and says why a change was turned down (`run-change.ts`).
- **A Server Action can't read the page's language.** It returns which of our pages to open, and the router opens it.
- **Never leave a page right after a Server Action.** One that changed something, even a cookie, draws the whole page again in its answer, and leaving meanwhile shows an error in Safari and Firefox. Getting in, joining and logging out post to `api/enter` instead ([enter-requests.ts](src/lib/enter/enter-requests.ts)), and an action that goes on to Stripe ends with `leaveFromAction`.
- **A student's page has one thing to do now,** then what's next. It never counts what's owed, says late, ranks, scores, sells or links to zoonk.com. Every one of them reaches `/talk` from its menu: a page in the frame through the account menu, a full-screen task with `TalkMenu`.
- **Nothing says who asked for a person** but `/asks` and the card on Today, which only the people the school named get. No screen promises that AI notices when a student isn't fine.
- **A student's change goes to a route** (`api/student-work`), so a page left open on a tablet through a release can still save.
- **A paper is drawn once,** by `@zoonk/print`: the page shows it in a `PrintArea` and `/api/papers` makes a class's file from the same facts. Nothing keeps the file. What marks, terms and report cards are called comes from `getSchoolWords`, since each country has its own words.
- **A child's token never reaches page scripts.** It's an `HttpOnly` cookie on this host, read by core.
- **A family's link is `/m#…`** and shows that one message, in the language of whoever it was sent to, which may be one the app doesn't speak: its words come from core (`ours`), with their own `lang` and `dir`. A page title, a preview and an address never say a child's name. Everything else a family has asks for the code first.
- **A family's screens are for a tired parent on an old phone:** one question, big answers, no menu to learn, and everything readable can be heard (`ReadAloudButton`, whose voice is the phone's own). `/children/<id>` is their page about one child, and `/people/<id>` the school's.
- **A time is the school's,** wherever its reader is: `showSchoolMoment`.
- **Tests:** `pnpm e2e:schools`. They sign in to the database as production does, never as a superuser. `makeSchool` writes one invented school for a test, and `writeFamilyMessage` a message with the link each adult got.

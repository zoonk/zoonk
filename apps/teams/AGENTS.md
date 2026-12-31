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

# Zoonk for Teams (teams.zoonk.com)

A company trains its own people on any subject. The public pages are static, in every app language, English at the root. The signed-in product is beside them, in `[lang]/(app)`, for anybody with an ordinary Zoonk account.

- **The public pages are `[lang]/(site)`,** drawn with the public site's kit ([public site](../../.agents/skills/zoonk-design/references/public-site.md)). `teams.css` holds only what this site alone has. They load `public-site.css`, a small sheet; `(app)` imports `utilities.css` instead.
- **Every page is built in every currency we charge in.** A page is a component that takes a `currency` (`src/components/pages/`), listed in `src/lib/site-pages.ts`. Its own address is in dollars and `/in/<currency>/…` holds the others, which the proxy serves at the page's own address by the visitor's country. A new page adds its path to `src/lib/site-paths.ts`, its entry in that list and its route file.
- **Amounts come from `@zoonk/company-prices/team-amounts`.** Never write one in a page. What AI costs is always "about". Never say how an amount is made up.
- **The price names what's charged:** "a month for each person, plus new lessons and practice", never "the AI you use", which people read as their own ChatGPT. `/pricing` lists everything our AI does that costs, with its price.
- **Our logo says only "for teams",** so each public page names Zoonk in its first screen.
- **Each law has a page of its own,** `/required/<card id>`, made whole from its card in `@zoonk/core/requirements`, so a page never says what the card doesn't. It exists in English and in the card's languages (`src/lib/laws.ts`), and other languages lead to the English one. A new place needs its name in `law-words.ts` and its picture in `law-page.tsx`.
- **The box posts its sentence to `/start/see`,** a plain form that works before scripts load, and that press alone may ask a model. Every other "Start" is a link to `getStartHref` (`src/lib/start-path.ts`), whose page only reads: it opens what `?need=` says by its own words, or shows the box. Never start AI from an address, since crawlers open them all.
- **What a visitor saw is in their browser** (`src/lib/visit.ts`) until they have a company, and `bringVisit` puts it there. A company's own page never takes somebody's words from an address: `carryNeed` hands them over.
- **`/c/<company>/send`** is a small company's whole path: what the group gets, the price for everybody, the link and its message. It opens only while nobody else works there and there's one team at most (`seeChat`), and leads anybody else to the thing's own page, where Give asks who.
- **The guides for a company's own AI** (`/docs`) are the Markdown in `public/docs`, in English only, drawn by `@zoonk/ui/components/site-docs` as Zoonk for Brands' are. A new page goes in `src/docs/slugs.ts` and `index.md`. `tools.md` and `openapi.json` are written by `pnpm openapi:generate`.
- **`/terms`** is ours, in `src/components/pages/terms/<language>.mdx`. What it promises is true of the code, so a change to a price, a limit, what's kept or what a company sees changes it too, in every language it has.
- **"Ready" and a law's lessons show only while they're written** in the page's language (`listReadyLaws`).
- **What a company sees about a person is `@zoonk/core/teams/what-company-sees`.** `/privacy` draws that list, so a change to it changes the page and what the code allows together. Each sentence on `/privacy` and `/pricing` is true of the code.
- **One word for each thing.** People are _taken out_ of a company, and a course is _taken off the list_. A course is _given_, _required_ inside the product and _mandatory_ on the public pages, where people search for it. Somebody _runs training_, never "runs the company"; a conversation is _practiced_, never a "situation". People _log in_. A course has a _day_ or _no date_, and nobody is late.
- **A button that opens who gets something reads "Give it to…",** and "Give a course" on the page of a person or a team. "Ask for a change" has a lesson written again from somebody's words; editing by hand is the lesson's own page.
- **A message about something people still have goes only to whoever's day it is** (`findWhoseDay`), so nobody is told a day that isn't theirs.
- **Every company and person in pictures and tests is made up.**
- **The pages' pictures** are the studio's `team-*` screens, listed in `src/lib/pieces.ts`. Each is this app's own component with made-up data, never a copy. The studio stubs server actions, so only one that reads can't be. After changing one, or translating its words, run `pnpm --filter studio studio` and `pnpm --filter studio marketing:site-stills --site teams --base http://127.0.0.1:5199`. A language with no picture yet shows the English one.
- **Words nobody translated yet show in English,** since a public page with a blank title can't be built.
- **A company's pages are `(app)/c/[company]`:** the address says which company, never a cookie. Its pages with the sidebar go in `(places)`, whose one layout draws the frame. A full-screen task goes beside `(places)`, in a layout that wraps `CompanyGate`.
- **`src/lib/places.ts` is the one list of whose sidebar has what.** A page it lists draws `CompanyRootPage` and reads its company with `getMyPlace`, which answers whoever has no such page like a page that doesn't exist. A page opened from one draws `PlaceChildPage` (`@zoonk/learn/shell/place-page`).
- **Home is one queue for each person,** whatever they are there: `orderQueue` (`core/teams/today`) puts whoever is stopped until they act first, then their own work by its day, then what a law or a change asks, then drafts, so what an AI wrote never comes before a person. Its first is the cover, with one button that does it or opens it, and a card without a page of its own comes up to the cover when it's pressed. What a press did stays there until "Next", so a second press never answers something else. A new thing that waits for somebody is a kind of entry (`components/home/use-queue-item.tsx`), never a section or a page.
- **A picture is the thing's own or none:** a course with no picture shows the book mark, never a sticker picked for it. `getSticker` is for things that aren't a course, such as a signature or a first month.
- **The app is in the language somebody learns in** (`TeamsPerson.language`, picked in the account menu, on the list that brought them, or by the page they joined on). `CompanyGate` opens any page again in it, and a course's title comes in the language of its lessons.
- **Nothing private wears a lock:** it reads as closed or paid. Where it matters, the row's small line says "Only you see it", and somebody's own Zoonk is "Learn anything you want".
- **The search finds what somebody can open,** or a law's course they can add. Each kind follows its page's rule (`core/teams/search`), and new ones join there. A new page of Settings joins `settings-places.ts`, which its list and the search share; one opened from another says which (`inside`).
- **Settings is a list with the open page beside it** (`ListDetailSplit`), in `(places)/settings/layout.tsx`. Each page draws `SettingsPage`, and what it opens opens in that same column.
- **A way into a company, or out of it, is one cover** (`components/join/door-page.tsx`): its mark or the first thing that waits inside, in its color, with one line and one button.
- **Read who is asking inside a `Suspense`,** never at a page's top. In the browser, `useCompany` has the company on screen and what this person is there.
- **An action that changes something calls `showChange()`,** and one that opens Stripe ends with `leaveFromAction` ([why](../sites/AGENTS.md)).
- **What's only somebody's own is under their face** (certificates, Who sees what, their language, their own Zoonk), and on a phone Settings too, for whoever runs training.
- **A menu decides nothing:** each capability checks again who is asking.
- **A sheet that can remove its own button** uses `useSheetHost`.
- **Sign-in is zoonk.com's,** which sends people back with a one-time token (`/login`, `/auth/callback`). Their own Zoonk is another address with a session of its own, so the way there is a plain link through its `/login`.
- **Tests:** `pnpm e2e:teams`.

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

A company trains its own people on any subject. This is the signed-in app, in `[lang]/(app)`, for anybody with an ordinary Zoonk account. The pages anybody can open are in `[lang]/(site)` ([public pages](../../.agents/guides/teams-public-pages.md)).

## How it looks

- **Two things to look at, covers and faces.** A course is one sticker on a ground (`CourseCover`), the same wherever it shows, or the book mark when it has no picture, never one picked for it. A practice is somebody's face and the first thing they say (`PracticeCard`), never a title in a row. A person is their photo, the face they picked or their initials (`toFacePerson`). A list whose rows all wear one icon is drawn again.
- **A ground says whose it is** (`getGround`): the company's color for what it made, neutral for what a law asks, Learn's blue for Zoonk's, teal for a conversation, and amber only for what somebody has to settle. A company's color never touches a button, a meter or a word.
- **Three marks say who has done it:** a check, a ring for under way, nothing for not yet. Faces where there's room, one square a person up to eight, then a bar (`PeopleMeter`). Never two of them for one fact, and never how far somebody is in a course.
- **A page never works out a mark or a day by itself.** Who has a course comes from `getCourseStates` in core, which counts records, never what was given. The day something is for comes from `useDueWords`, or `useDueValues` in a sentence, which has its own words for today (“for today”, “by Friday”): one that passed is for today, and nothing says somebody is late. Any other sentence has the date (`usePlainDate`): no language says “done on today”.
- **Home is one queue for each person** (`orderQueue`): whoever is stopped until they act first, then their own work by its day, then what a law or a change asks, then drafts, an AI's last. Its first is the cover, with the one button that does it, and what a press did stays there until "Next", so a second press never answers something else. A new thing that waits for somebody is a kind of entry (`components/home/use-queue-item.tsx`), never a section or a page.
- **Under it, whoever runs training or leads a team has the days ahead** (`seeDaysAhead`), side by side, never stacked. Who has what is on a team's page and a course's, never a table on Home.
- **Somebody to practice with has one script** (`PersonScript`), read and changed in one place. A draft's page shows only what to check.
- **One press spends, and says about how much beside it,** never in its label. Enter in a field, a step forward and naming a course's lessons cost nothing (`writeCourse` is the press).
- **A law is a course** (`LawBody`): its lessons, four facts at the side and one button, with everything else it says in one sheet (`AllItAsks`). What only the company can do is one card, the next, and how many more (`YourPart`).
- **What's in somebody's way stands first** (`SettleCard`), above who has done it. A reminder names whom it goes to and leaves out whoever can't do it yet.
- **A card says its name and at most one thing more.** No sentence under a title in a list: the rest is one press away, on a page or a sheet that does one thing.
- **It holds for three people and for 5,000:** past what fits a screen, teams stand for people and a search finds one.

## Words

- **One word for each thing.** People are _taken out_ of a company, and a course is _taken off the list_. A course is _given_, _required_ inside the product and _mandatory_ on the public pages, where people search for it. Somebody _runs training_, never "runs the company"; a conversation is _practiced_, never a "situation". People _log in_. A course has a _day_ or _no date_, and nobody is late.
- **A button that opens who gets something reads "Give it to…",** and "Give a course" on the page of a person or a team. "Ask for a change" has a lesson written again from somebody's words; editing by hand is the lesson's own page.
- **Nothing private wears a lock:** it reads as closed or paid. Where it matters, the row's small line says "Only you see it", and somebody's own Zoonk is "Learn anything you want".
- **Companies and people in pictures and tests are made up.**

## How it works

- **Whose records a page shows is in its path,** never in its query (`shown-proof.ts`): a company hands it to an inspector, and a choice that can't be read opens nothing instead of everybody's.
- **What a company sees about a person is `@zoonk/core/teams/what-company-sees`,** and nothing else says it. A menu decides nothing: each capability checks again who is asking.
- **A message about something people still have goes only to whoever's day it is** (`findWhoseDay`), so nobody is told a day that isn't theirs.
- **A company's pages are `(app)/c/[company]`:** the address says which company, never a cookie. Its pages with the sidebar go in `(places)`, whose one layout draws the frame. A full-screen task goes beside `(places)`, in a layout that wraps `CompanyGate`.
- **`src/lib/places.ts` is the one list of whose sidebar has what.** A page it lists draws `CompanyRootPage` and reads its company with `getMyPlace`, which answers whoever has no such page like a page that doesn't exist. A page opened from one draws `PlaceChildPage` (`@zoonk/learn/shell/place-page`).
- **What's only somebody's own is under their face** (certificates, Who sees what, their language, their own Zoonk), and on a phone Settings too, for whoever runs training.
- **The app is in the language somebody learns in** (`TeamsPerson.language`, picked in the account menu, on the list that brought them, or by the page they joined on). `CompanyGate` opens any page again in it, and a course's title comes in the language of its lessons.
- **The search finds what somebody can open,** or a law's course they can add. Each kind follows its page's rule (`core/teams/search`), and new ones join there. A new page of Settings joins `settings-places.ts`, with what it opens from (`inside`).
- **Settings is a list with the open page beside it** (`ListDetailSplit`), in `(places)/settings/layout.tsx`. Each page draws `SettingsPage`, and opens others in that column. A row is icon, name and value (`ValueRow`). A press that costs or risks something asks first.
- **A way into a company, or out of it, is one cover** (`components/join/door-page.tsx`): its mark or the first thing that waits inside, in its color, with one line and one button.
- **Read who is asking inside a `Suspense`,** never at a page's top. In the browser, `useCompany` has the company on screen and what this person is there.
- **An action that changes something calls `showChange()`,** and one that opens Stripe ends with `leaveFromAction` ([why](../sites/AGENTS.md)). A sheet that can remove its own button uses `useSheetHost`.
- **Sign-in is zoonk.com's,** which sends people back with a one-time token (`/login`, `/auth/callback`). Their own Zoonk is another address with a session of its own, so the way there is a plain link through its `/login`.
- **Tests:** `pnpm e2e:teams`.

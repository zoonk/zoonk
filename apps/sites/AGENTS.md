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

# Every company's site and dashboard

One app serves all companies: `name.zoonk.app`, or a company's own domain. Learner screens come from `@zoonk/learner-web`, as in Main, and the lesson editor from [`@zoonk/editor`](../../packages/editor/README.md). The rest of the dashboard is only here.

- **Whose site it is comes from the request's host, never from a path, a query or the browser** (`src/proxy.ts`). Learner routes share one built segment, so a tap opens as fast as on zoonk.com: read the company with `getCompanySite`, and never add its name to a route.
- **The browser reaches the API through this app.** An operation missing from `src/lib/learner-api.ts` is refused. Add one once its core capability is scoped to the site's company, and `e2e/api-access.test.ts` tries it with another company's records.
- **A new page is tested by being there:** `e2e/site.test.ts` and `e2e/dashboard.test.ts` open every route on two companies. A new `[id]` in the dashboard needs its record in `nameRecords`.
- **A page nobody has claimed is private:** no search engine, no link preview, and initials instead of the company's logo.
- **A claimed company is private until it goes live** (`isPrivateSite`): its team opens the real pages, under a bar that says so, and anyone else gets a login. A page reads the company with `getCompanySite`. What answers everyone alike, such as the sitemap, a shared link's card or a page's metadata, reads `getRequestSite`, which has no private company.
- **A person agrees once per company before it sees them,** at "Continue to". Memory, reminders, the subscription and other parts of the Zoonk account stay on zoonk.com.
- **A press in the dashboard shows the next page's content, never its skeleton.** Its read is a `"use cache: private"` function that asks `getBrandReader`, or tags itself with `brandTeamTag`, and a write the team sees expires that tag (`sitePageTags` has it). An action never calls `refresh()` after that: Next.js would then keep every page the browser already prefetched as it was. `e2e/dashboard.test.ts` presses each page from its prefetch alone.
- **The first HTML is the page's own shape.** What the site needs to know first is read inside `SiteFrame`, so until then `FirstShape` draws what a page opened from elsewhere looks like: the company's page (`company-page` in `@zoonk/ui`), its lessons and the claim. The dashboard sits outside the `(site)` group, since its frame needs nothing about the site.
- **The dashboard speaks each person's language,** and the site the languages its company picked.
- **A visitor's lesson plays on their device alone** (`(site)/(lesson)`, `CompanyLessonPlayer` in `@zoonk/learner-web`): no run, session or saved answer. What it counts goes out through `lesson-visit.ts`, and a tap never waits for it.
- **A company's own pages wear its look,** through `CompanyLook` and its `/look.css`; everything else here keeps our design ([a company's look](../../.agents/guides/company-look.md)).
- **A lesson also plays inside anyone's page** (`src/app/embed`, `<slug>.zoonk.app/<lang>/embed/<lesson id>`), the one address of ours that may be framed. It's one kept page for everyone, so its route holds the company's name, which the proxy takes from the host. Nothing there knows who reads it: no cookie, session, tracking or link that leaves the page around it, and its counts never look anyone up.
- **Two stylesheets:** a company's own pages load `site.css`, with only the classes they can draw; a learner or dashboard layout adds `learner.css`. Import a piece directly instead of a registry of many: `pnpm perf:styles` fails when `site.css` grows.
- **Links to zoonk.com** use `getMainPageUrl` on the server and `SITE_URL` in a Client Component, since `MAIN_URL` is read only on the server.
- **Try it locally** at `http://marlowick.localhost:<port>`, with the port `pnpm dev main api sites` prints for `sites` ([the seeded company](../../.agents/guides/local-app.md#sign-in)).
- **A Server Action that sends someone to another site ends with `leaveFromAction`,** never with an address for the browser to open: the action's answer would hold the page drawn again, and Safari and Firefox cut that off as they leave and show an error page. A screen that says it worked before it leaves posts to a route instead (`appPostRoute`), as finishing a claim does. An action that changes what the page shows calls `showChange()`; nothing else draws it again.

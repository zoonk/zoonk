# Web links and prefetching

What a tap shows at once, and why a page that should be there opens on a skeleton. Every app uses Cache Components with Partial Prefetching. Older Next.js advice, and most of what models remember, describes another model.

## What is ready before a tap

A page arrives in stages. What a part of it reads decides the earliest stage it can be in, and the link decides how many stages load ahead: the shell on its own (`next/link`'s default, `"auto"`), the page for its address (`prefetch={true}`, or `router.prefetch(href, { kind: "full" })` for a button), or also what the page holds back with `navigation()` (`"navigation"`).

| A part that reads                                           | Is ready                                                | Loaded ahead by        |
| ----------------------------------------------------------- | ------------------------------------------------------- | ---------------------- |
| nothing, or `"use cache"` data that's the same at every URL | in the route's shell, one copy shared by all its links  | any link               |
| `params` or `searchParams`, then cached data                | in that one link's prefetch                             | `prefetch={true}` only |
| the session, through `"use cache: private"`                 | in that one link's prefetch                             | `prefetch={true}` only |
| anything uncached, `connection()`, the clock                | after the tap, behind the nearest `Suspense`'s skeleton | nothing                |

- **`prefetch={true}` isn't "the whole page, whatever it reads".** It stops at the first uncached read. When a tap opens on a skeleton, check in this order: does the link load the full page, had that finished before the tap, and does the part under the skeleton read anything uncached, or cached for under 5 minutes?
- **There is one `"use cache"`.** A result that depends on the URL is cached like any other, but the shell is shared by every link to the route, so it can't hold it.
- **`next/link` on its own loads only the shell**, so `/users/[id]` opens on its skeleton. Our `Link` components pass `prefetch={true}`, and lint (`zoonk/app-link`) keeps `next/link` out of the apps that have one.
- The session row holds because Main's, Sites' and Teams' root layouts set `ensureStatic = "shell"`, which keeps their shells free of requests. In Admin, which doesn't, the session's cached reads ride in the shell too.
- `await prefetch()` and `await navigation()` from `next/cache` only move cached work to a later stage. Neither caches anything, and a static page still ships what's below them. Reach for one only when a measured prefetch costs more than it saves, never on a learner's own reads.

Next's own pages, for the version installed: `node_modules/next/dist/docs/app/guides/optimizing-prefetching.md` and `optimizing-the-static-shell.md`, and the `next-partial-prefetching-optimizer` and `next-cache-components-optimizer` skills to work on one tap or one first load.

## Which links opt out

- Links to app pages prefetch in full, so a tap shows the page at once. Opt out only for a destination that does something when opened (`prefetch={false}` for practice, which picks a fresh set; `prefetch="auto"` for content that may still be being written, such as a lesson).
- A long list prefetches in full too: Next prefetches only the rows in or near view, and a prefetch that starts on hover or touch lands after a phone's tap, so the tap waits.
- A tap shows at once even when its page isn't there yet: tabs, sidebar links and list rows give way while pressed (`press`), and a tab whose page is still on its way a moment later takes the current tab's look (`useLinkStatus` in main's `LearningLink`; a prefetched page renders before then).
- A plain link that loads another document in the tab, such as sign-in on the API, is a `PendingLink` (`@zoonk/ui/patterns/links/pending-link`): the browser keeps the old page up until the new one answers, and its head script marks it busy even before hydration.

## Checking a tap

- `pnpm verify:pages --nav <from> <to>` on `pnpm start` holds the server's answer back and says whether the page came **from prefetch**. `next dev` never prefetches, so a tap there proves nothing.
- On `next start`, an address behind a rewrite in `next.config.ts` with no query of its own, such as every one that names no language, counts as having none, so a link that changes only the query shows the same page: Next sends an empty `x-nextjs-rewritten-query` ([vercel/next.js#101082](https://github.com/vercel/next.js/issues/101082)), which Vercel's adapter leaves out. Our local and E2E servers drop the header too (`scripts/dev/rewritten-query.mts`), and a bare `next start` doesn't.
- The build's instant check (`instantInsights` in Main and Admin) proves only that a tap shows something, and a skeleton counts. Sites doesn't run it: signed out, its pages stop at the company's gate, so the build never reaches them. `apps/sites/e2e/dashboard.test.ts` taps each page instead.

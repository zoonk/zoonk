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

# Somebody's own page (name.zoonk.me)

One app serves everybody: `name.zoonk.me`, or a domain of their own. Experience, Projects, Skills and Interests are a page each, and so is every project. It reads as that person's own site: nothing of ours but a small mark at its foot.

- **A visit to a page that's already written runs no server.** Which person a request is for, and in which language, is a rewrite from its host and headers (`src/lib/host-routes.ts`), which Vercel answers in its routing, so there's no `proxy.ts`: one would run before every cached page. Pages are written on their first visit and kept (`ensureStatic = "navigation"`), so nothing in them may read a request.
- **Next.js tries every rewrite that matches, one after the other,** on the address the last one made. Keep each rule's hosts apart from the others', and the rule for `/` last.
- **One read makes every page** (`src/lib/read-address.ts`, from core's `findPersonAt`): whom an address opens, or where it sends its visitors. Whoever changes a page tells this app at `/api/cache/tags`; the 15 minutes in `next.config.ts` only cover a notice that never arrived.
- **No sign-in, cookies, analytics, client catalogs or browser error reports, and no `"use client"`.** A filter is a radio and the classes that hide the other rows, a picture is `getImageProps`, and what this app shares with others is in `@zoonk/ui/patterns/person-page`. `e2e/person-page.test.ts` fails when a page gets heavy, and `pnpm perf:styles` when its stylesheet does.
- **Its words are few and in the visitor's language,** from this app's own catalog, around the person's own as they wrote them. The rewrite reads `Accept-Language` into the `[lang]` segment (`src/lib/language.ts`), so each language is a static page at the one address people share, which is also the only one search engines keep. A visitor who asks for none of ours, such as a crawler, gets the language the person published in.
- **A tab with nothing in it isn't shown.** The first one with something is `/`, and its own address leads there.
- **In a preview,** `?name=<name>` opens that person's page at the one address there is, until another `?name=`. It's the only cookie here, and production never reads it.
- **Try it locally** at `http://nora-lindqvist.localhost:<port>`, with the port `pnpm dev people` prints. The seed has an invented person for each state a page can be in (`packages/db/src/seed/people/people.ts`).

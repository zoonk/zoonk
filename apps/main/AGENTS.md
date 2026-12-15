- Every reusable product capability exposed by Main must also be reachable through the public API so native apps, CLI tools, and agents can provide the same behavior. Audit new Main pages against the OpenAPI document; exclude only delivery-specific concerns such as URLs, redirects, metadata, prefetch presentation, and SEO.
- Sitemaps are the one place Main queries the database itself, since only the web indexes pages; `zoonk/no-app-database` sends every other read and write through core.
- A Server Action whose result carries a run the learner follows (such as creating a goal or writing a setup lesson) forwards the whole operation to its API endpoint with `postAsLearner`, instead of calling core and then asking the API to start the work.
- A page blocks on `app/base.css` (the root layout) and on one sheet of classes. A route outside the public frame imports `@/app/utilities.css` in its top layout; a page in the public frame imports `public-site.css`, which generates only the classes public pages can draw, so a visitor's first paint doesn't wait for the app's. `pnpm perf:styles` fails on a page with neither ([styles](../../packages/ui/src/styles/README.md)).
- Every page's App Shell is static (`ensureStatic = "shell"` in the root layout), so a link that prefetches only the shell (`prefetch="auto"`) leaves a private page's content to load after the tap. Main's `Link`, `LearnLink` and `ListRowLink` prefetch in full by default ([links](../../.agents/guides/web-links.md)).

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

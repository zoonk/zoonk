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

# The companies' site (brands.zoonk.com)

A company types its website here and gets its page. Home, Pricing and Terms are static, in every app language, English at the root. It has no database, no session and no `core`.

- **Drawn with the public site's kit** ([public site](../../.agents/skills/zoonk-design/references/public-site.md)). A piece both sites draw goes in `@zoonk/ui`; `brands.css` holds only what this site alone has.
- **No real company appears** before it agrees to. The examples are made up, in the studio's `stand-ins.ts`: their products' screens are drawn once (`booking-screens.tsx`, `robot-screens.tsx`) and their photos are in `brand-courses`, so every scene shows the same product.
- **What a company agrees to** is `src/app/[lang]/terms/<code>.mdx`. Each sentence is true of the code, so a change to who sees people, what a tool reads, billing or canceling updates it and zoonk.com's privacy policy and terms.
- **Prices and their words come from `@zoonk/company-prices`.** Never write an amount in a page. What AI costs is an estimate, always "about", and shows before anyone presses for it.
- **The box sends the website to this app's own server** (`make-page-action.ts`), which checks BotID and asks the API's `POST /internal/brand-pages` (`{ website, locale }` → `{ url }`, 400 for a website it refuses) with `BRAND_PAGES_SECRET`. The browser opens the address that comes back.
- **To try the box without the API,** run `BRAND_PAGES_SECRET=local node e2e/fake-api.mts` here, and `BRAND_PAGES_SECRET=local NEXT_PUBLIC_API_URL=http://localhost:4391 pnpm dev:direct` beside it. `down.example` fails and `refused.example` is refused.
- **Pictures** are the studio's `brand-*` screens, listed in `src/lib/pieces.ts`. After changing one, or translating its words, run `pnpm --filter studio studio` and `pnpm --filter studio marketing:site-stills --site brands --base http://127.0.0.1:5199`. A language with no picture yet shows the English one.
- **Tests:** `pnpm turbo run e2e --filter brands` builds the site against the stand-in API and drives the box.
- **The guide for a company's own AI** (`/docs`) is the Markdown in `public/docs`, in English only: a page renders the file with `@zoonk/ui/components/site-docs`, which Teams' guides share, and the same file is what an AI gets at `/docs/*.md` or by asking for Markdown. A new page goes in `src/docs/slugs.ts` and `index.md`, whose headings and links are the list beside every page. A quote (`>`) is something to say to an AI, drawn with a button to copy it: one message, or a list with one message per item, after a line that says they're examples. `tools.md` and `openapi.json` are written by `pnpm openapi:generate`, from core's capabilities. After changing the skill in `public/.well-known/agent-skills`, update its `digest` in `index.json` (`shasum -a 256`); `docs.test.ts` checks it.
- **Every other page's Markdown** and `llms.txt` are written by the build from the pages themselves (`src/lib/markdown-site.ts`), prices included.
- **The plugin** every AI tool installs is the skill, our address and one manifest per tool, all written by `src/plugin/plugin-files.ts`. `pnpm --filter brands plugin <folder>` writes it, ready to be the root of the public `zoonk/plugin`; run it on a copy of that repository to publish a change, since it refuses one whose `VERSION` tools already have. It writes and removes only the plugin's own files, which it lists in `.plugin-files`. A tool that publishes no document about itself signs in with a client of ours (`packages/utils/src/company-ai-tools.ts`), and its row is a migration.

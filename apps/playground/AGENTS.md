<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Playground

A local tool, never deployed, with three parts:

- **The design system** (`/design`): what every color token, type role, shape, icon, pattern and special moment means and where it goes, beside live specimens in light, dark and both more-contrast modes. Its words live in `src/design-system/`, a typed module agents read too; values live only in `packages/ui/src/styles/globals.css`. A new token needs its row in `src/design-system/color.ts`, and a changed rule also changes the `zoonk-design` skill.
- **The player** (`/`): every activity template, lesson screen kind, picture and language exercise in the real player with the server stood in for (`@zoonk/player/preview/player-preview`, the fixtures the player's browser tests use), on a phone or a desktop. Screens come from `packages/player/src/preview/preview-catalog.ts`; a new activity template shows up once it has a fixture in `@zoonk/testing/fixtures/activity-contents`.
- **Print** (`/print/1-plan-us` and the others it links to): each document of `@zoonk/print`, as a sheet and in the browser's print window.

`pnpm dev` starts it with the other apps and prints its URL; `pnpm --filter playground dev:direct` runs it alone at `http://localhost:3202`. It compiles the player's and learn's `useExtracted` calls in English but never writes their catalogs.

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

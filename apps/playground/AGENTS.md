<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Playground

A local tool, never deployed, with two halves:

- **The design system** (`/design`): what every color token, type role, shape, icon, pattern and special moment means and where it goes, beside live specimens in light, dark and both more-contrast modes. Its words live in `src/design-system/`, a typed module agents read too; values live only in `packages/ui/src/styles/globals.css`. A new token needs its row in `src/design-system/color.ts`, and a changed rule also changes the `zoonk-design` skill.
- **The player** (`/`): every activity template, lesson screen kind, picture and language exercise in the real player with the server stood in for (`@zoonk/player/preview/player-preview`, the fixtures the player's browser tests use), on a phone or a desktop. Screens come from `packages/player/src/preview/preview-catalog.ts`; a new activity template shows up once it has a fixture in `@zoonk/testing/fixtures/activity-contents`.

`pnpm dev` starts it with the other apps and prints its URL; `pnpm --filter playground dev:direct` runs it alone at `http://localhost:3202`. It compiles the player's and learn's `useExtracted` calls in English but never writes their catalogs.

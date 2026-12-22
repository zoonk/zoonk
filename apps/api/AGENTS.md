- Set both `STORE_REVIEW_EMAIL` (a dedicated address we control) and `STORE_REVIEW_CODE` (a secret six-digit code) only in API production. Reviewers request a code as usual, receive no email and enter the fixed code for Zoonk-managed Plus. Removing either variable restores emailed codes. To retire the account, also switch its plan to Free in Admin. Give the pair in Play Console > App content > App access and App Store Connect > App Review Information.
- Treat the public OpenAPI document as a product contract. Reuse runtime Zod boundary schemas in the document, give public operations stable `operationId` and security declarations, stay compatible with the [apps in the stores](#apps-in-the-stores) and with nothing else, and keep Better Auth's infrastructure routes out of the public product API.
- Add public API endpoints to `src/lib/openapi/document.ts`.
- A field's or an operation's description says what the value means and when it's set, never what a client should say or show ([core](../../packages/core/AGENTS.md#capability-boundaries)). `src/lib/openapi/description-wording.unit.test.ts` fails the common forms; it can't catch every wording, so reading the description is still the rule.
- `src/app` and `src/lib` only deliver: the rules a route needs, interactive model calls included, live in core, and the route returns or streams the result.
- A run that does model work for one target (writes missing content, or checks or rewrites what's there) starts with `startOnce` and the target's key as its token, from every place that starts it, so a second request gets the id of the run already doing it and no second run starts. Claim a token inside the run with `claimRunToken` only when the key is known only mid-run, the run takes turns or holds a lock while it runs, or its start can end without a final event a client would wait for (a plan's lesson runs).
- Apps open the auth pages (`src/app/auth/[locale]`) in a new document, so the CDN serves them, prerendered per locale, before any function runs (`ensureStatic = "shell"`). What depends on the request streams in Suspense holes; a decision that must come before the page (a browser that's already signed in, a visit that names no locale) is a `next.config.ts` rewrite to `/auth/open`. next-intl reads the locale from root params, so route handlers and Server Actions pass one (`getBrowserLocale`).
- Workflow files containing `"use workflow"` cannot call Node APIs directly; put those calls in `"use step"` functions. The workflow route loads every step's imports when a server starts, and every run evaluates everything workflow code imports: a heavy dependency that only a rare step path uses (a document parser, PDF.js, Stripe, the auth instance) is imported inside the function that uses it, and a heavy helper (the public suffix list behind domains, large data) runs in a step that hands the workflow its result. Prefer linear waves of independent work with `Promise.allSettled`. Installed workflow docs are in `apps/api/node_modules/workflow/docs/`.
- `vitest.workflow.config.mts` loads `.md` imports as file paths and blocks AI Gateway, so a workflow test never runs a real prompt. `vitest.reread.config.mts` runs a workflow with real models: it loads `.md` as text and sends model calls with the local AI key ([local AI budget](../../.agents/guides/local-app.md#local-ai-budget)). `pnpm exam:reread` runs production's notice re-read through it ([stored content](../../.agents/guides/stored-content.md)); another real run adds its own file beside it, mocks `@zoonk/core/images/upload-image` and logs each call's cost through `@zoonk/ai/provenance/ai-generation-sink`.
- A contract change reaches both native clients. A new or required field needs their JSON test fixtures updated; a new enum value needs Android's exhaustive `when` and Apple's hand-written `Decodable` enums, which compile without it and fail at runtime; a new response code on an operation Apple calls breaks its exhaustive `switch` over the generated output.

## Apps in the stores

Web and the API ship several times a day and the apps about once a week, so an installed app keeps reading production long after it was built. `pnpm openapi:check` compares this version with every supported build, and `production.yml` does it again before it migrates. The builds are the tags `ios-v*` and `android-v*` on origin, from each platform's `oldest` in `apps/store-builds.json` up.

- Keep every operation, field, value and page those builds use. A removed feature answers "nothing" in the shape they know (`null` or an empty list), with no mapping layer and no version switch. A field may be typed `null` only when they already read `null` there, an operation may go once nothing in them leads to it (recorded under `handled`), and a page may redirect.
- **Mark a field or an operation `deprecated`** (`.meta({ deprecated: true })`, or `deprecated: true` on the operation) when only supported builds still read it: this version's apps don't, and neither does web. Keep it required, so the API can't stop sending it. The contracts the apps are generated from leave it out, so no new build learns it, and the check lets it go once the last build that reads it is gone. Don't mark one the apps in this repository still use: their build fails.
- A new enum value or union variant can lose a whole screen in a build with no fallback for it, so the check asks about each one, about a shorter list and about a dropped optional field, for every operation that sends it. Read how each listed build handles it there, then record it under `handled` with why it's safe. It doesn't ask about a field listed in that build's own `unknown-values.json` (in `apps/apple` and `apps/android`), which a test showed its screens to handle.
- `apps/api/openapi.json` is the whole contract the check reads. A stream names the schema of its events with `x-events`, and a push notification's data is listed in `PUSH_EVENTS` (`scripts/deploy/contract-parts.mts`). Write a new stream or push the same way, from the Zod schema the route sends.
- The check also finds the pages of Main and the API that a build's source opens or returns to. It sees shapes and addresses only: a new error code, a changed meaning, the order of a stream's events or another protocol behind the same address (such as a live call's provider) passes it, so read the build's code for those. `stream-status.unit.test.ts` and the routes' tests hold what v2.13.0 needs from each stream.
- **Raise `oldest`** when every build below it had no sessions for 30 days (`sentry release list zoonk/zoonk-ios --period 30d`, or `zoonk/zoonk-android`), or when a change needs it and the build that replaces them has been available to everyone in that store for at least 60 days, by the store's own date. v2.13.0 can't be told to update, so it leaves only by the first. Set `since` to the day and `before` to the oldest build protected until then. Once deployed, `proxy.ts` answers older builds with `Zoonk-Update: required` and never refuses them, and the check protects them for 14 more days. Then delete what the API kept only for them.
- Check a build before it goes to a store with `node scripts/deploy/store-contract.mts --candidate ios-v2.14.0 --candidate android-v2.14.0 --against <production's release> --against origin/main`, after pushing its tags.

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

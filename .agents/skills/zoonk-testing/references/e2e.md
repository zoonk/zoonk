# E2E and HTTP coverage

Use the owning app's existing Playwright fixtures and `apps/<app>/e2e/` tests. Exercise real product routes; do not add app endpoints or pages solely for tests. For endpoint coverage, use real HTTP with real authentication and persistence. Direct handler tests with mocked dependencies are adapter tests.

## The E2E bar

E2E is our most expensive test: a build, a browser, servers, a database and seeded learners for every test, on every push, and it breaks whenever the product changes. A Playwright test earns its place only by guarding a risk:

- **Impact:** if this broke and no test caught it, would it be a big deal for learners? Big deals: a learner can't sign in, get from a goal to a plan, open Today, start or finish a session, lesson or mock, make a call, ask the buddy or subscribe; loses progress, answers or data; is charged wrongly or loses paid access; sees someone else's data or hits a security hole; or AI spend starts without their click.
- **Likelihood:** how often does this kind of thing break? Complex, stateful or concurrent code that changes often (saving answers and progress, sessions, plan changes, entitlements and limits, auth, AI-run waits, live calls) and the server/client seams break; static rendering and simple conditional copy rarely do.
- **Cheaper coverage:** a rule that core's real-database tests, the player's browser tests or the API suite can check belongs there.

Failure paths count as much as happy paths: a lost answer on a bad connection can matter more than the screen that shows it. These don't earn an E2E test: wording and which notice shows, layout and sizes, accessibility scans, SEO (metadata, structured data, sitemaps), analytics events, speed-only checks (prefetching, no skeleton) and keyboard or focus niceties. A bug in one of those gets fixed and checked in the persona walkthrough and the [verify skill](../../verify/SKILL.md)'s page measurements, without a permanent test. The `instant()` test the Next.js optimizer skills ask for proves an optimization while you make it; it ships as a permanent test only when that route clears this bar.

## Queries and waiting

- Prefer `getByRole`, then `getByLabel`, `getByText`, or `getByPlaceholder`. Do not use CSS, `data-testid`, `data-slot`, or `.locator()` selectors. If the UI lacks an accessible query, fix its semantics. Scope queries to a meaningful region rather than hiding ambiguous matches with `.first()`.
- Use Playwright's auto-waiting and assertions for the actual state: a saved indicator, validation message, enabled action, changed URL, or persisted record. Arbitrary sleeps and `networkidle` do not prove readiness, and a load state means nothing after a client-side navigation: `waitForLoadState` after a `<Link>` tap returns at once. Filter `getByRole("alert")` by text, since Next's route announcer is an alert too. `Response.finished()` never settles when a load fails after its headers: for a held route, keep the `Request`, await `request.response()` and assert `request.failure()` is null.
- To act on a page before it hydrates, as a learner on a slow phone does, hold its scripts with `holdScripts` (`@zoonk/e2e/hydration`), act, then release them. `expectHydrated` waits until React owns an element.
- A finished task's story and the day's end show one screen per press, each under its own title. Walk them with `pressThrough` (`apps/main/e2e/study-day.ts`), which presses once and waits for the screen to change before pressing again; a loop that presses until something shows skips screens and presses the next screen's action.
- Visibility does not prove an element is stable or receives pointer events. Investigate overlays, animations, stale elements, and product behavior before considering forced interactions. Do not use `force: true` as the standard fix for a flaky click.
- `page.route()` intercepts browser requests, not downstream calls made on the server. Exercise real validation for server-action error cases or control the narrow external boundary through an existing test harness.
- E2E has no model. A model call inside a workflow run never answers, so the run stays in progress as it does while a model writes; a call a request makes, or a run a request waits for (listed in `apps/api/e2e/gateway-fetch.ts`), fails at once, as an outage would. Write what a run would have written with a fixture instead of waiting for the run, and rely on the outage only for a request's own call.

```typescript
await page.getByRole("button", { name: "Save" }).click();
await expect(page.getByRole("status")).toHaveText("Saved");
```

Consult [Playwright actionability](https://playwright.dev/docs/actionability) or its [load-state guidance](https://playwright.dev/docs/api/class-page#page-wait-for-load-state) when diagnosing timing behavior.

## Coverage

- Add or extend an E2E test only for a risk that clears [the E2E bar](#the-e2e-bar): a big deal for learners if it broke, likely enough to break, and nothing cheaper catches it.
- Before adding a test, look for the flow that already reaches the screen or state and extend it. A new test pays for its own sign-in, fixtures and navigation, so it needs behavior of its own that no existing flow can reach.
- Assert what guards the risk, not the screen's wording, layout or accessibility.

## Isolation and persistence

Use the app's authentication fixtures; for example, `apps/main/e2e/fixtures.ts` owns test-scoped users with progress and subscription states. Reuse helpers from `packages/e2e` and `packages/testing` instead of inventing an authentication route or relying on a shared mutable seed account.

For a mutation, assert the immediate UI outcome before reloading. When persistence is part of the behavior, inspect the affected database record with `expect.poll` or `toPass`, or reopen the product surface when that establishes the user's contract. Reloading is useful when refresh survival is the behavior under test; it must not mask a missing immediate UI update.

Fixture-scope changes need evidence that persisted state cannot leak between tests. Include an ordered mutating/read-only pair using the affected fixture, rather than assuming separate browser contexts are enough.

## Drag and drop

Use semantic drag handles and a deterministic target. If the pointer sensor requires intermediate movement, use `dragTo` with the supported `steps` option. Assert the intended resulting order and persistence. If landing is inconsistent, investigate layout movement and targeting; asserting only that something moved can hide an incorrect reorder.

## Commands

Run from the repository root with an existing test path; the [development guide](../../../guides/local-tests.md#e2e) owns build, database, and sandbox setup.

```bash
pnpm e2e:main e2e/path/to/test.test.ts
pnpm e2e:api e2e/path/to/test.test.ts
```

Keep each test well under 20 seconds locally: CI splits work by test, so one long test sets its shard's time.

For a demonstrated timing or isolation concern, use `--repeat-each=2` or another repetition count justified by the failure; a pass after an unexplained failure is insufficient.

## `instant()` tests

An `instant()` test guards the chosen prefetched UI under the network lock, not a blanket ban on skeletons. Preserve Today's learner-day and Start-button contract. Hard loads and incomplete or absent prefetches may show skeletons: the static shell must respond immediately while content streams. Check blank screens, slow paints and frozen taps in production page measurements and filmstrips.

Under `instant()` the lock cookie also rides on the page's Server Action requests, which then get the prerendered shell instead of running. When the page calls an action on mount, resend it without that cookie (`route.fetch` with the `cookie` header minus `next-instant-navigation-testing`, then `route.fulfill`). A link's runtime prefetch (`next-router-prefetch: 2`) ends as `requestfailed`, because Next cancels its body after the static segment, so a fence waits for it to finish or fail.

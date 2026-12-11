# Attack every new entry point

Part of step 3 of [verify](../SKILL.md). Sequential happy paths never show what a double tap, a second tab, a retry or someone acting in bad faith does, and the repository treats those as ordinary traffic ([admission](../../../../packages/core/AGENTS.md#admission)).

For each new or changed entry point (action, route, API endpoint), send:

- the same request twice, and several at once (background `curl`s with a persona's bearer token, or `Promise.all` of fetches)
- a field the client shouldn't control: another learner's id, an edited `details`, a reported length or count
- an oversized body or file
- the request again after the work failed halfway, or after what it made was merged, shared or updated
- the API down mid-flow: stop its `pnpm start` and start it again. Pausing the server (`kill -STOP`) isn't an outage: it buffers the timed-out writes and runs them all, out of order, on resume

Then count what was charged, recorded, started and published: each happens once, and a refusal comes before anything is spent.

Fix each hole where the decision lives, with one test at the capability that claims or checks, whichever entry point found it ([the keep bar](../../zoonk-testing/SKILL.md#the-keep-bar)). For a race in core, `holdLearnerLock` and `waitForBlockedStatement` (`packages/core/src/_test-utils/learner-lock.ts`) hold the requests at the learner's lock until all of them wait there.

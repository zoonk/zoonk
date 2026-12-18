# Study block scenarios

Start with an existing `pnpm dev:persona` name, flags or `--state`. Run the [scenario runner](alignment.md#scenarios) against `ZOONK_NO_AI_SPEND=1 pnpm start main api`.

- Maya on day 1 has a new block with Start in the bottom bar. Her `reveal` state opens Today with onboarding's first block.
- Pedro's usual history includes an earlier mistake and a lesson finished today, so today's Review is next.
- Ana's `mock-ready` state has an optional mock ready to start.
- `first-set` replaces a fresh Maya's path with three short written lessons and a following block. The runner finishes the first lesson to reach the reminder and finishes all three to reach block completion because this fixture already skipped practice. `failed-lesson` opens the same path in Up next with a failed first lesson.
- `finished-goal` adds a completed level in Maya's course so Today can offer the next one.

Set `writes: true` when a scenario finishes a lesson or saves a choice, so every size uses a fresh learner.
Use a `storyTo` step to reach a named story heading with Continue or Not now when earned beats vary.

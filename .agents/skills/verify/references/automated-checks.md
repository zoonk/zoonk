# Automated checks and the diff audit

Step 2 of [verify](../SKILL.md): the change's checks, the owner of each shared rule, and the diff audit.

## Run the change's checks

`pnpm check`, then the affected tests, with the containing suites when the reach is broad ([checks for a change](../../../guides/checks.md)). Before a PR, run them for the whole branch on the final tree.

## Find the owner of a shared rule

Before introducing or changing a constant, predicate, formula, schema, helper, component or class constant, find where the product already does the same thing: a new name or an inline expression can hide an existing rule.

- **Search** the repository with `rg` for the identifier and for equivalent behavior: literal values with their units, kind lists, arithmetic, validation bounds and the fields a predicate checks. For a piece of UI, search its words, icon and classes ([find the piece](../../zoonk-design/SKILL.md#find-the-piece-before-you-build-one)). Follow imports and callers beyond the changed files.
- **Compare** every relevant definition and its consumers, near copies that drifted included. Decide whether they are one product rule or different domains on purpose; matching numbers alone don't show shared meaning.
- **Keep one owner.** A shared rule lives in its owning feature module (`@zoonk/core` for reusable business behavior), with direct leaf imports. When importing the owner would create a cycle, pass its value into the lower-level dependency. Move every relevant consumer onto it in the same change, and remove superseded definitions, aliases, types and tests.
- **Search again** afterwards for the old names, values and equivalent expressions.

## Answer the diff audit

Run `pnpm verify:diff` (`--base <ref>` for a branch; for copy, run `pnpm i18n:extract` first). It lists what a principal engineer, a security researcher and a designer would question in the change, each with its question.

- Answer every item in your report, by fixing the code or saying why it's right.
- Its items on definitions, class lists and words that read alike are leads, never proof and never blocking. It can't find a rule restated in other words or a piece drawn from other classes: the search above does. The lengths it flags in new strings are targets for a designer to weigh, not limits.
- **A PR that copies code fails:** `pnpm check` runs that part alone (`--copies`), in CI too. Search for the helper you were about to write first; when the block is already there, move both places onto one. Copies that must stay apart carry the reason in the code: `// copied-on-purpose: <why>`. Moving, renaming or splitting a file adds none.
- Credentials, env files, focused tests, a vulnerable dependency the change adds and, with `--base`, tests past half the change's source block too. When those tests are all owed, a `Test-Weight: <why>` trailer on a commit says so once.
- `pnpm check` runs `pnpm verify:catalog`, on every platform's strings ([checks on the source](pages.md#checks-on-the-source)).

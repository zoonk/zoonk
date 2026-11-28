# Translations

These rules apply to every app's user-facing copy. Each platform's own steps are in the [web guide](web.md), the [Apple app](../../apps/apple/AGENTS.md) and the [Android app](../../apps/android/AGENTS.md).

- Translations come from Eloqnt: once a task's English copy is final, run `pnpm --filter <app> i18n` for each app it changed, which first adds the code's new strings to the web and Apple catalogs and fills missing translations with existing translations of the same English from any catalog, then its `i18n:lint`. Every run sends the strings to a model in every language, so translate once per PR, not after each copy edit; on a PR built in lanes, the agent that owns the PR runs it ([orchestration](orchestration.md)).
- The same string reads the same on web, Apple and Android in every locale. When one platform shows a string another already has, reuse that translation, and fix a drift on every platform at once.
- When a translation is wrong or inconsistent, fix it through Eloqnt first: a clearer English source, a translator comment, or a style-guide entry for a recurring term or expression. Then re-translate just that string (`--id <message id>`; on Apple, mark it `needs_review` and run `i18n`).
- To read a catalog message at given counts without the app, format its `msgstr` with `createTranslator` from `use-intl/core`; Main precompiles messages, so `icu-minify`'s `compile` and `format` match production.
- A translator comment says where a string shows or what a placeholder holds. One that has to define a word ("'this sitting' is one go at the test…") means the learner doesn't know the word either: rewrite the English in the [learner's words](../../packages/i18n/.eloqnt/styleguide.en.md#plain-words-first) instead of adding the comment.
- Edit a translation by hand only to reuse another platform's, or when that re-run still gets it wrong.
- Eloqnt sends the shared [style guide](../../packages/i18n/.eloqnt/styleguide.md) and the target locale's `styleguide.<locale>.md` with every request and supplies translation best practices itself, so add only recurring cross-app terms and expressions (`goal → objetivo`, “Brain Power”, the verb for “say” in pronunciation practice), Zoonk's voice, and locale conventions a translator couldn't guess; never individual strings, ordinary UI words like “Save”, generic i18n rules, or grammar a good translator applies anyway. Rules for writing English copy go in `styleguide.en.md`, which translations never receive.

## A string the web already shows

- In the Apple and Android catalogs, a string the web already shows takes the web's exact English (placeholders aside) and its translator comment word for word, or no comment when the web's has none. The reuse step in `i18n` copies a translation only when the comments match, or when neither has one and the English has three words or more, so this gives the string the web's translation in every language and nothing is machine-translated twice.
- A screen that shows two web sentences side by side keeps them as two strings and joins them in code as the web does, never one new combined string.
- A native string that already has its own translations keeps them, and its old comment, until you change both: give it the web's comment, clear its other languages, then run `i18n`.
- Short labels ("Try again", "Back") can need other words in other places, so judge each one by where it shows before giving it the web's comment.

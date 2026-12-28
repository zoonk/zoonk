# Step contract

`Step.content` follows this contract. `Step.kind` picks the content schema and `Step.contractVersion` stores `STEP_CONTRACT_VERSION` (1). Import it from `@zoonk/core/library/steps/contract/step-contract`.

## Kinds

| Kind            | Content                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hook`          | `variant: "guess"` (question, options with one `isCorrect`, `reveal`) or `variant: "text"` (rich text). The guess never counts.                                                                                                                                                                                                                            |
| `explanation`   | Rich `text`, optional `title`, optional `image` request, optional `exampleLineSlot: { line }`, the idea in a moment of daily life, which a sentence about the learner's own life replaces when one is ready. A lesson taught on a drawing or a tool stores none: its "what it's for" gets one as it's read, and the sentence is the last row of that list. |
| `workedExample` | `problem`, 2 or more `steps` (`text`, optional LaTeX `math`) the player reveals one at a time, and `result`.                                                                                                                                                                                                                                               |
| `check`         | Multiple choice: `question`, optional `context`, options with exactly one `isCorrect` and a `reason` on every option. Options can be pictures (2 to 4, each with its own `picture` request, drawn alone and linked through `StepOptionPicture`), or numbers on an `image` whose `parts` the drawing numbers.                                               |
| `typedAnswer`   | `question`, `keyPoints` (graded later), `sampleAnswer`, optional `acceptedAnswers` matched by code and `reason`, shown with the verdict.                                                                                                                                                                                                                   |
| `spokenAnswer`  | `prompt`, `targetText`, `language`, optional `translation` and `romanization`.                                                                                                                                                                                                                                                                             |
| `summary`       | `ideas`: each idea of the lesson in one sentence.                                                                                                                                                                                                                                                                                                          |
| `activity`      | An interactive activity: `{ template, prompt, fields, check, data? }` (see `../../activities/README.md`).                                                                                                                                                                                                                                                  |
| Language kinds  | `fillBlank`, `matchColumns`, `multipleChoice`, `alphabet` and `reply` (`language-exercises.ts`). A `reply` stores the partner, cue and thread for its sentence. `vocabulary`, `reading`, `listening` and `translation` are `{}`: their word or sentence comes from `Step.wordId` or `Step.sentenceId`.                                                     |

An explanation or a check with `heard` belongs to a lesson for children who don't read yet (`stage: "firstReaders"`): a voice says its text, its options and its reasons, every option is a picture, `heard.words` are the few words it shows, and the screen may have a picture beside its picture options. Its clips are the library's shared ones, found by their text (`lesson-player/_utils/heard-voice.ts`).
A lesson taught on one drawing has `drawn` on its `hook`, on each `explanation` and in a `categorize` activity's `fields`: how the screen is drawn and played, from the lesson's `drawing` ([drawings](../../drawings/README.md)). The rest of the content says the same in words, for whatever reads text alone, installed apps from before it included.

Rich text is Markdown limited to emphasis, lists, GFM pipe tables of data, inline code, fenced code blocks named by their language and `$...$` LaTeX. `@zoonk/utils/code-fence` reads a block for the players and the checks alike, and checks and repairs leave its lines exactly as written. A step asks for at most one image with `image: { prompt, alt }`; the generated file is linked through `Step.mediaAssetId`, never stored as a URL in the JSON. `image.parts` (English, in order) has code draw number 1 on the first part, and so on, so a question's answer key comes from the request, never from the drawing; a screen asked about a numbered picture is left out once that picture is gone. Hooks, explanations, worked examples, checks and typed answers may carry a `visual`: a bar or line chart (`categories` and one or more `series` of values) or a timeline (dated `events`), the shape in `@zoonk/ai/tasks/visuals/visual-schema`, which the player draws from data. A screen whose words point at something to see (a picture, a table, a chart, a timeline) shows it: code checks that (`library/quality/_utils/visual-references.ts`). Text fields state a length target in their schema descriptions, so the model sees it too; nothing rejects or cuts text that runs past one.

## Reading and writing

- `stepContentSchemas[kind]`: the zod schema for one kind, for AI output or API docs.
- `safeParseStepContent(kind, content)`: zod's result, for generation loops.
- `parseStepContent(kind, content)`: typed content, throws on invalid data. Use it when reading stored steps.

Every parse first repairs generated JSON (malformed `\u00005c` escapes and NUL characters), so repaired content can be stored in Postgres.

## Changing the contract

Adding an optional field is backwards compatible. Anything else bumps `STEP_CONTRACT_VERSION` and needs a migration of stored steps, because readers throw on content they can't parse.

## Code language identifiers

Code runner and tracer `fields.language` are string IDs in the public API. The authoring and publication schemas validate the IDs against the runtime registry (runners) or the JavaScript and Python trace engines (tracers). Playable runner and tracer steps include `codeLanguage` with the display name, default file name and execution location. A runner's `fields.fileName` is a display override.

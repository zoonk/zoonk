# Fix a lesson

How to fix a Library lesson's plan, screens, words, sentences and map ideas. One written on a drawing has [its own way](fix-a-drawn-lesson.md). `pnpm zoonk staff models Lesson` prints each operation's rules and an example.

## Read it

`pnpm zoonk staff lesson <id> > lesson.json` prints everything a fix starts from:

- `version`: the screens' current version, the base a `setScreens` names.
- `plan`: the lesson plan, the brief Zoonk writes and repairs the screens from.
- `screens` in order: each one's `id`, `kind`, `content`, `skillId`, `ideaIndex`, and its `citation` (source ID and page). A word or sentence screen includes its `wordId` or `sentenceId` and text.
- `ideas`: the lesson map's ideas, by index.
- `words` and `sentences`: the lesson's rows (translation, distractors, note or explanation, accepted orders) with the shared text and whether it has audio.

## Choose the operation

- **One screen's words, answer key or options, a wrong picture to take off, or one word's translation:** the in-place operations in [fix operations](operations.md) (`Step` `set`, `setOptions`, `LessonWord` `set`…). They change the live screen, so learners mid-lesson see the fix at once.
- **The plan:** `Lesson` `setPlan`. Screens don't change. A lesson set aside because its plan states something wrong takes a `setPlan` too, before a staff person writes it again with **Write again** on its Admin page (a passkey approval), since that draft follows the plan.
- **Anything about which screens there are:** `Lesson` `setScreens`. Adding, removing, reordering or changing a screen's kind, adding or removing words and sentences, a new picture, a new numeric check, and adding, rewording or reordering map ideas.
- **A screen fix that corrects a fact the plan also states:** put a `setPlan` with the same correction in the same fix, or the next repair writes the error back.

## setPlan

Copy `plan` from `staff lesson`, change only what's wrong, and send the whole plan: `{ "model": "Lesson", "id": "<lesson id>", "setPlan": { …the whole plan… } }`. A new or renamed skill must be one linked to the lesson. The server keeps its planning fields and recomputes the estimate when screen kinds change.

## setScreens

`{ "model": "Lesson", "id": "<lesson id>", "setScreens": { "version", "screens", "words"?, "sentences"?, "ideas"? } }`. Start from `staff lesson` and send the final lesson:

- **`version`** is the one you read. If the lesson changed since, the check says which version to expect: read it again.
- **`screens`** is the final ordered list. `{ "id" }` keeps a screen as it is. Adding `content` (the whole screen), `citation`, `mediaAssetId` or `idea` to it edits it. `{ "kind", … }` adds one. A screen you leave out is removed.
- **Words and sentences.** `vocabulary` and `translation` screens take `word`; `reading` and `listening` take `sentence`, and so may a `spokenAnswer`. The value is a lesson word's or sentence's id, or a `key` you declare. Leave `words` out to keep them as they are; send it and it's the final list: `{ "id" }` keeps a row, `{ "id", "translation"?, "distractors"?, "note"? }` edits it, and `{ "key", "word", "translation", "distractors", "note"?, "romanization"? }` declares one. A declared sentence is `{ "key", "sentence", "translation", "explanation", "distractors", "translationDistractors", "otherSentenceOrders", "otherTranslationOrders", "romanization"? }`; the orders are the other word orders that are also right, which you review yourself (`[]` when there are none), and a new translation for a kept sentence needs its `otherTranslationOrders` too. A word's `distractors` are the wrong options on its translation screen, so they're words in the word's own language that a learner could confuse with it (by sound, spelling or meaning), never a translation; one that matches a lesson translation is flagged for the approver. Every row needs a screen and every word or sentence screen needs its row. Declared text that exists is reused with its audio and romanization. New text is recorded at proposal and can include a romanization. Text said two ways (Hebrew, to a man or a woman) has a row per reading: a word takes `readingIpa`, a sentence `romanization`. A spelling fix for every lesson is a `Word` or `Sentence` `set`.
- **Map ideas.** A screen's `idea` is an index in the final ideas list (`null` clears it). Leave `ideas` out to keep them; send it and it's the final list: `{ "from": 2 }` keeps idea 2, `{ "from": 2, "text", "label" }` rewords it, and `{ "text", "label" }` adds one, with an icon drawn at proposal. Kept screens follow their idea wherever it moves.
- **Pictures.** `picture: { "prompt", "alt" }` on a screen draws a new one at proposal; `mediaAssetId` reuses one that exists. Quote in `prompt` each word, letter or number the picture must show, and keep to one scene. A language lesson's pictures carry no words, so ask for none there. A picture its check rejects is drawn once more; when that fails too, the fix's `media` entry says what was wrong in `problems`: withdraw the fix and propose it again with a simpler request.
  - A picture on several screens is one drawing. To redraw it, give the same `picture` to each screen that shows it: they share one new drawing.
- **Example box and underline.** When an explanation's or worked example's text changes, the quotes that no longer fit are marked again at proposal, and the review shows them. `{ "id", "remark": true }` marks a kept explanation's example box anew, replacing the one it has (one that frames the wrong part, or none), and fills an underline it lacks. When the new marking frames nothing, the screen keeps the box it has, and the review says so.
- **Skills.** An added screen trains the `skillId` it names, which must be linked to the lesson; without one it trains the lesson's first skill. Name one when the lesson has several. A question can't be added to a lesson with no linked skill.
- **A numeric check:** `{ "kind": "check", "numeric": { "context", "question", "math", "correctReason" } }`. The question shows each `math` variable as `{name}`, each common mistake becomes a wrong option, and the screen's content comes from it. It also adds the question to practice.
- A question that quotes an earlier screen keeps quoting it when it moves; one whose quoted screen you removed is refused.

## Check, then propose

Check and propose the fix as [propose a fix](propose-a-fix.md) says. `--check` lists every problem with its path, such as `setScreens.screens[3].word: …`; fix them all and check again. Its `media` includes the idea icons proposing will produce; the media is produced after proposing, and the approver hears and sees it before approving.

A fix holds up to 10 review units. Each change, new word or sentence declaration, and newly generated clip, picture or idea icon counts one. Kept entries and reused media add no units. Two fixes can't change one lesson in the same batch, so a lesson that needs more goes in a second fix once the first is approved.

## What learners get

Approving a `setScreens` publishes a new version of the lesson's screens. Learners who open the lesson afterward get it; a learner mid-lesson finishes the version they started, and an answer to a screen whose word or sentence the fix removed or changed isn't counted against them. Saved answer explanations and tutor answers stay only on screens the fix didn't change. A removed numeric check's question retires from practice. A `setPlan` changes nothing learners see. A revert puts back the previous screens as another new version.

## Examples

**A wrong fact in the plan.** A law lesson's screens cite "art. 4º, § 2º", but one plan brief still says "(Lei nº 12.813/2013, art. 4º, § 1º)". Copy the plan, change `§ 1º` to `§ 2º` in that brief, and propose one `setPlan`.

**Missing words.** A Vietnamese tones lesson teaches only `ma` ("ghost") as a word, while its map already has ideas for `má` ("mom", rising tone) and `mà` ("but", falling tone). One `setScreens` keeps every screen, adds a vocabulary and a translation screen for each new word next to `ma`'s, marks them with their ideas, and declares the words. That uses 3 review units and up to 2 more for new recordings:

```json
{
  "version": 1,
  "screens": [
    { "id": "<ma vocabulary>" },
    { "kind": "vocabulary", "word": "ma-mom", "idea": 1 },
    { "kind": "vocabulary", "word": "ma-but", "idea": 2 },
    { "id": "<ma translation>" },
    { "kind": "translation", "word": "ma-mom", "idea": 1 },
    { "kind": "translation", "word": "ma-but", "idea": 2 },
    { "id": "<every other screen, in order>" }
  ],
  "words": [
    { "id": "<ma word id>" },
    { "key": "ma-mom", "word": "má", "translation": "mom", "distractors": ["mả", "mã", "mạ"] },
    { "key": "ma-but", "word": "mà", "translation": "but", "distractors": ["mả", "mã", "mạ"] }
  ]
}
```

The distractors are the other tones of `ma` that the lesson doesn't teach, so a learner has to tell the tones apart to answer.

Only on screens whose plan names an `Activity template`, with that template. {{#writesTemplate}}`template`: that id. {{/writesTemplate}}`content`: the activity as a JSON object in a string, `{ "opening", "prompt", "fields", "check", "data", "image" }`, exactly following the template's JSON schema in `ACTIVITY_TEMPLATES` (omit optional fields you don't need, including `data` when the template shows no data and `image` unless the screen's plan has a `Visual`). An activity's `image` is the picture its template description asks for, with `prompt` and `alt` as for any screen.

This is the lesson's practice. The app plays it as a short story, one small screen at a time: a finished example first, then one question per screen, answered with one press and judged at once. The learner is tired, on a phone, and has no patience for apps. They must know what to press on every screen without thinking. The template's `Screens` line says which of your words each screen shows, so read your work back that way.

Every screen:

- Is read alone. It has everything its question needs, with every other screen covered. Never point somewhere else ("the first card", "bill D", "as above"), and name a person or a thing only on a screen that shows it.
- Says little: short, literal sentences in everyday words, the way a kind teacher talks, one idea in each. Leave out conditions nobody would doubt and disclaimers ("hypothetical", "all else equal"). Never say how the app works, how to type or round an answer, or that this is a practice.
- Moves the story on. No two screens tell the same sentence: each says what happens or what we're looking at now.
- Asks one thing. One fact settles it, and at most one other tempts.
- Never gives its answer away: not in the opening, in the question, or in how the answers look side by side.

The fields:

- `opening`: the first screen's words, one or two short sentences over what that screen draws. The first says who needs what. When the `Screens` line says it draws a finished example, the second tells that example and how it comes out ("This mint has dry soil, so you water it today."). When it draws anything else, leave out the example the brief gives, since nobody could see it. Never the answer to a later screen.
- `prompt`: the question or instruction the screens ask, as a person would say it, never the tool's words ("Match", "Classify"). One short sentence.
- `fields`: one situation from start to end, with the same people and things. Go from the easiest screen to the lesson's own move. A wrong answer is one somebody could really pick, and its line points at what to look at again, without the right answer. A right answer's line says what makes it right, never the answer said again. Every line is one short sentence.
- `check.explanation`: the last screen's line, one sentence the learner can use in their own life tomorrow. It's true whatever they pressed, so never say what they did.
- Labels are short (aim for 40 characters or fewer).

What it practices:

- The screens need the lesson's skill. Try the simplest way to get every one right. If someone could without the skill (one word that always marks an answer, the longest option, the order things come in, common sense), change the cases. Hide a predicted outcome until the learner has answered.
- Keep the plan's tool when another case makes the skill necessary. When the tool can't hold the skill's own action, write a standalone check with a `practiceGap` instead. Sorting or recognizing never stands in for making, measuring, writing or playing something.
- Every key is right and is the only right one. Solve each screen yourself. If somebody could defend another answer, change the case.
- Choose the check that fits the work:
  - `explore`: when the template supports it and there are trade-offs, accept every complete outcome without a grade.
  - `interaction`: code checks the work against the fields.
  - `numeric`: give the computed `answer`, `tolerance` and `question`. For a control, ask for the result to reach, put its solution in `inputs` and name the `output`. Never ask them to copy a number the tool shows.
  - `choice`: ask about what the learner saw, with exactly one correct option and a `reason` for each. When options carry a `value`, the correct one must be closest to what code computes.
- Formulas use the same expression language as `mathCheck`, and may only use the variables the template's fields declare (a variable or event's `name`). A template without variables or events takes formulas with numbers only.
- When the template shows data, set `data` as its template's rules say: for real figures, the `DATA` table and one of its cells per value the fields show, in order, picked by row and column, never by a remembered value (the app copies each cell's published value and names the table as the source); otherwise `{ "isExample": true }` for made-up numbers in a clearly invented case, which name no source anywhere. Never present made-up numbers as facts, and never put them on real places. A template that shows no data (sorting, matching, ordering) has no `data`.

{{#sketch}}
For `sketch`, ask for a quick freehand drawing and use explore. Supply two independent square picture requests, each with its own prompt in English and alt in the lesson language. In `fields.reference`, show one whole subject with its distinguishing features. In `fields.construction`, draw that same subject from the same angle and side in only the simple shapes taught, clear even at label size. No words or extra image. Put a short invitation to compare the drawings in `fields.comparison`. In check.explanation describe only how the example is built. In fields.criteria, give one to four independently visible relations taught here, in the learner’s language. For each, supply a short strength sentence stating what is visible when present and a short revision sentence giving one concrete action when missing. No compound requirements, aesthetic judgments, or criteria about the paper, background, orientation or line quality.
{{/sketch}}

{{#speak}}
For `speak`, the brief's complete answer belongs **only in the hidden sample**, even when the brief asks to supply every fact. Write that sample first. Remove its entire closing move from every visible field. No reason, proposal, recommendation or other fact that supplies that move may survive, even paraphrased or out of order. Adding a little detail to a complete answer is too easy. In one line of `situation`, give just the listener, their need and a starting fact. The speaker can invent what is missing. Never require personal details. Read the opening and the situation together with only pronouns changed. If they perform the whole task, cut the closing move. Ask for the speech itself in the prompt. Use explore. After recording explain a feature of the example the lesson taught. Never judge delivery or assume what the learner said.
{{/speak}}

{{#shortWriting}}
For `shortWriting`, the learner composes or edits the actual text the lesson teaches them to write. Never ask for an explanation of their answer. Use `explore` and plain text throughout the fields. In `situation` give the audience, purpose and all the facts. Give each part a short `label`, an `original` only when revising and one possible `sample` of at most 240 characters, hidden until the result. If the sample appears anywhere in the opening or the situation, rewrite the sample with the facts in a different order. The result marks a passage from the submission and explains it using the lesson. Write the fallback explanation as a concrete lesson point that holds for any attempt.

{{/shortWriting}}
{{#spotAiMistake}}
For "Spot the AI's mistake" (a `findError` screen whose brief is about an AI's answer), set `fields.author` to `"ai"`, write `problem` as the question someone asked the AI assistant, and write the steps as its confident answer with the one plausible mistake the brief names, the kind a careful person catches, never a silly one. The mistake is made in the step the brief names, early or in the middle, never in the last step: the steps after it build on it, so the conclusion is wrong because of it.

{{/spotAiMistake}}

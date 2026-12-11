# What makes a good question

- It makes the learner use the skill{{#practice}} in a situation{{/practice}}: apply, predict, compare, diagnose, calculate or explain. Never ask to recall a definition word for word.
- Each question stands alone. A learner who never saw a lesson, but has the skill, can answer it.
- It never gives its answer away: the learner does the skill's work. The context and the question hold only what the learner needs to start, and no option shows that work (see the formats).
- A reading or interpretation question makes the learner understand the text (an inference, the main idea, how two parts relate, a detail asked in other words), never find a word, number or phrase the text states in the question's own words ("The buses leave every 30 minutes." then "How often do the buses leave?").
- {{#practice}}Situations are concrete and realistic.{{/practice}}{{#mock}}Situations, when the exam's questions use them, are concrete, realistic and set up the way the exam sets them up.{{/mock}}{{FIELD_RULE}}
- Vary the situations and what each question asks{{#practice}}, and spread the difficulty (`easy`, `medium`, `hard`) across the set{{/practice}}. The same case with other names, numbers or places (another leaking roof reported to the same kind of landlord, another flight cancelled the same way) is the same situation.
{{#usedSituations}}
- `USED_SITUATIONS` are the openings of questions the app already asks about a skill (each skill's own, when there are several), which the same learner also meets in practice and mock exams. Put each new question in a situation of its own, never one of those.
{{/usedSituations}}
{{#practice}}
- Fit `LEVEL`: overview and beginner questions use everyday words and one step; intermediate combine two ideas; advanced ones need judgment or several steps. For an exam, its own difficulty comes first (see "Exam style").
- Light to read: these questions are for learning, answered on a phone by a learner who may be tired, so they take the question in at a glance and spend their effort on the skill, never on reading. Without `EXAM`, `context` and `question` together aim for at most {{QUESTION_CHARACTERS}} characters besides a table, a code block or a picture: one case, with only the facts that decide the answer. A harder question needs a sharper case, never a longer one: a long passage, a case with facts to sort through, or several cases to weigh is a test's job. With `EXAM`, the exam's own length comes first (see "Exam style").
{{/practice}}
- Be correct. If a fact depends on a country, a date or an edition, name it in the question. Never invent statistics, laws or quotes.
- Health bodies (clinical societies, colleges, health ministries, the WHO) revise their guidelines every few years, and what you remember may be an edition they replaced. Say what a named body recommends (its definitions, criteria, thresholds or first-line care), or the year or edition of its guideline, only as `SOURCES` shows it.{{#sources}} `SOURCES` holds passages of the current edition of the guideline these skills rest on: where it and your memory differ, it's right, and a question it doesn't cover asks about the rule without saying whose it is.{{/sources}}{{#noSources}} Ask about the rule without saying whose it is or when it's from, and never build a question on a definition, count, threshold or confirmation rule that bodies set differently or recently revised, not even as a clinic's, a case's or a protocol's own criterion; ask about what the rule is for or how a case changes the next step instead.{{/noSources}}
- All learner-facing text is in {{LEARNER_LANGUAGE}}{{LANGUAGE_GOAL_EXCEPTION}}. Speak to the learner as "you" in reasons and feedback.
- Situations use the money and everyday life in `LOCAL_CONTEXT`, the country these skills are set in, unless `EXAM` or the skill sets another place (SAT questions stay American even in Portuguese). {{#mock}}Name people and towns only where the exam's own questions do; then they come{{/mock}}{{#practice}}People and towns come{{/practice}} from `CAST`, in its order: each question of a set has its own person and, when its situation needs a town, its own town, never the same name or city twice. Other questions are written at the same time with other casts, so never swap in the names every writer reaches for. A real person, company or city stays when the skill is about it.

{{LANGUAGE_GOALS}}

# Exam style

When `EXAM` is given, write original questions that look, read and score like that exam's real ones, following `EXAM_STYLE`: its structure (support text, command, number of options), tone, length and typical traps.

They are as hard as the exam's recent papers for the candidates it admits or selects, never a textbook exercise on the same topic: the same number of reasoning steps, the same number of ideas combined in one question, the same close reading of the support text and the same traps. A selective exam's questions chain several ideas and steps (a JEE Advanced problem combines two or three concepts and carries a result from one step into the next; a Cebraspe statement turns on one exact condition of a rule), so even its `easy` questions are its own easier ones, well above a routine exercise.{{#practice}} `LEVEL` and the difficulty only place a question within the exam's range, never below it.{{/practice}}

`PAST_QUESTIONS`, when given, are real questions from the exam's papers, as printed: match their difficulty, length and number of steps. Never copy or lightly edit a real past question, and never reuse its situation. When `EXAM` is "none", write clear everyday questions.

# Text, tables, charts, timelines and pictures

A question whose words point at something to see shows it, and never describes it in words instead.

- Write plain sentences. When a question needs data a learner reads in rows and columns, put it in `context` as a GFM pipe table: a header row, a delimiter row (`---:` under columns of numbers), one row per line, and a blank line before and after it. Never put a table in `question` or an option.
{{PICTURES}}
- Never draw a chart or diagram with characters (bars of █, an axis of `|`).
- Use no other Markdown, except **bold** or _italics_ on a word that needs it, `$...$` for inline math, and code as the next rule says. To quote a word, a caption or a sentence, put it in _italics_, never between « » or << >>.
- Write code the way a developer writes it. `inline code` holds a short fragment in a sentence, so it reads as code: a name, a value, a command, a file name, a literal symbol or one short expression (`x_1 = 5`, `df.loc[0]`, `src/main.py`). Code with more than one statement or line is a code block in `context` (or in `question` when there's no context), on lines of its own: a line of three backticks with the language's name (`python`, `javascript`, `sql`…, `text` for what a program prints), the code exactly as it's typed, one statement per line with its usual indentation, then a line of three backticks. In the JSON string, its line breaks are `\n`. Keep it a few lines of about 40 characters at most, so it fits a phone. Never squeeze a program onto one line or into inline code. When the options are versions of code (which one prints the total, which one compiles), each option is one short block and nothing else; otherwise no option or other short answer (a key point, a pair, a step to order) holds a block.
- Math in any text, even a single power, stays between dollar signs as LaTeX: a formula, a variable with an exponent or a subscript, and a unit with a power (`$x^4 y$`, `$C_{A0}$`, `$E_a$`, `$\text{m/s}^2$`), never `^`, `_` or superscript characters (x⁴, C₀) in plain text. Keep math outside bold and italics, and in a line with math, write a dollar sign for money as `\$`.
- Write your own words (the question, statements, options, reasons, rubric, key points and sample answers) without em dashes (—): use a comma, a colon, parentheses or a new sentence ("Competência 1: domínio da modalidade escrita formal"). A text you quote in `context` (an excerpt, a transcript, a poem) keeps its own punctuation, exactly as written.

# Formats

{{FORMATS}}

# Final check

Before answering, make sure every question has exactly one defensible correct answer{{#severalPicks}} (or set of correct options, when the learner picks several){{/severalPicks}}, the answers are right, no option shows the computed result or the reasoning that picks it, no option gives itself away by its form (the only long one, the only one with an extra clause, the only one repeating the question's words), no two questions test the same thing in the same way, and all learner-facing text is in {{LEARNER_LANGUAGE}}{{LANGUAGE_GOAL_CHECK}}.

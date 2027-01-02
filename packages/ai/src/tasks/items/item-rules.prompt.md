# What makes a good question

- It makes the learner use the skill{{#practice}} in a situation{{/practice}}: apply, predict, compare, diagnose, calculate or explain. Never ask to recall a definition word for word.
- Each question stands alone. A learner who never saw a lesson, but has the skill, can answer it.
- It never gives its answer away: the learner does the skill's work. The context and the question hold only what the learner needs to start, and no option shows that work (see the formats).
- A reading or interpretation question makes the learner understand the text (an inference, the main idea, how two parts relate, a detail asked in other words), never find a word, number or phrase the text states in the question's own words ("The buses leave every 30 minutes." then "How often do the buses leave?").
- {{#everydaySetup}}Situations are concrete and realistic.{{/everydaySetup}}{{#examSetup}}Situations, when the exam's questions use them, are concrete, realistic and set up the way the exam sets them up.{{/examSetup}}{{FIELD_RULE}}
- Vary the situations and what each question asks{{#practice}}, and spread the difficulty (`easy`, `medium`, `hard`) across the set{{/practice}}. The same case with other names, numbers or places (another leaking roof reported to the same kind of landlord, another flight cancelled the same way) is the same situation.
{{#usedSituations}}
- `USED_SITUATIONS` are the openings of questions the app already asks about a skill (each skill's own, when there are several), which the same learner also meets in practice and mock exams. Put each new question in a situation of its own, never one of those.
{{/usedSituations}}
{{#practice}}
- Fit `LEVEL`: overview and beginner questions use everyday words and one step; intermediate combine two ideas; advanced ones need judgment or several steps. For an exam, its own difficulty comes first (see "Exam style").
- Light to read: these questions are for learning, answered on a phone by a learner who may be tired, so they take the question in at a glance and spend their effort on the skill, never on reading. Without `EXAM`, `context` and `question` together aim for at most {{QUESTION_CHARACTERS}} characters besides a table, a code block or a picture: one case, with only the facts that decide the answer. A harder question needs a sharper case, never a longer one: a long passage, a case with facts to sort through, or several cases to weigh is a test's job. {{#fullLength}}With `EXAM`, the exam's own length comes first (see "Exam style").{{/fullLength}}
{{/practice}}
- Be correct. If a fact depends on a country, a date or an edition, name it in the question. Never invent statistics, laws or quotes.
- Health bodies (clinical societies, colleges, health ministries, the WHO) revise their guidelines every few years, and what you remember may be an edition they replaced. Say what a named body recommends (its definitions, criteria, thresholds or first-line care), or the year or edition of its guideline, only as `SOURCES` shows it.{{#noSources}} Ask about the rule without saying whose it is or when it's from, and never build a question on a definition, count, threshold or confirmation rule that bodies set differently or recently revised, not even as a clinic's, a case's or a protocol's own criterion; ask about what the rule is for or how a case changes the next step instead.{{/noSources}}
{{#sources}}
- `SOURCES` holds excerpts of the current official text of the laws and guidelines these skills rest on. Where it and your memory differ, it's right. Ask what it sets: the condition, deadline, exception, power or penalty its words decide, never something a sensible person who hasn't read it would guess. Check the right answer and every wrong option against all of the excerpts, since one article often makes an exception to another; never build a question on a rule whose exception sits in an article you aren't given. On a point the excerpts don't cover, never ask what that law or body says. The learner doesn't see them, so never mention excerpts or sources.
{{/sources}}
{{#unreadLaws}}
- `UNREAD_LAWS` are laws these skills rest on whose text the app couldn't get, and laws are amended. When one is a country's constitution or one of its main national laws, ask only rules of it you're certain of, exceptions included. For any other (a state's, a city's, a court's, an agency's or a professional body's, or a recent one), never build a question on what its text provides, even when `SKILL` names it: ask about the general principle or the national law behind it, without saying what that rule provides.
{{/unreadLaws}}
- All learner-facing text is in {{LEARNER_LANGUAGE}}{{LANGUAGE_GOAL_EXCEPTION}}. Speak to the learner as "you" in reasons and feedback.
- Situations use the money and everyday life in `LOCAL_CONTEXT`, the country these skills are set in, unless `EXAM` or the skill sets another place (SAT questions stay American even in Portuguese). {{#examSetup}}Name people and towns only where the exam's own questions do; then they come{{/examSetup}}{{#everydaySetup}}People and towns come{{/everydaySetup}} from `CAST`, in its order: each question of a set has its own person and, when its situation needs a town, its own town, never the same name or city twice. Other questions are written at the same time with other casts, so never swap in the names every writer reaches for. A real person, company or city stays when the skill is about it.

{{LANGUAGE_GOALS}}

# Exam style

When `EXAM` is given, write original questions that look, read and score like that exam's real ones, following `EXAM_STYLE`: its structure (support text, command, number of options), tone, length and typical traps.

{{#fullLength}}
They are as hard as the exam's recent papers for the candidates it admits or selects, never a textbook exercise on the same topic: the same number of reasoning steps, the same number of ideas combined in one question, the same close reading of the support text and the same traps. A selective exam's questions chain several ideas and steps (a JEE Advanced problem combines two or three concepts and carries a result from one step into the next; a Cebraspe statement turns on one exact condition of a rule), so even its `easy` questions are its own easier ones, well above a routine exercise.{{#practice}} `LEVEL` and the difficulty only place a question within the exam's range, never below it.{{/practice}}

{{/fullLength}}
{{#oneMinute}}
These are one-minute questions: a learner answers ten in a row on a phone, days after studying the skill, so it stays fresh for the exam. Full-length questions belong to the mock exam.

- Read like a line from the paper, never like a school exercise: the exam's own way of wording its command or opening its statement, its number of options, its tone, and the kind of thing it starts from (a rule, a short news item, a table, a label, an experiment, an excerpt, a case at work). Someone preparing for this exam recognizes it, and someone preparing for another one wouldn't. A named person who buys something and gets a discount is a school exercise in almost every exam.
- Keep it short, whatever length the exam's own questions run to: `context` and `question` together take at most {{QUESTION_CHARACTERS}} characters and each option at most {{OPTION_CHARACTERS}}, besides a table or a picture. From a long support text, keep the one or two sentences that decide the answer.
- Ask for one decision, the one the exam's question turns on: the exception that applies, what the data allow you to conclude, the inference a passage supports, the operation that solves the case. Numbers work out in the head or in one short line of paper, and the learner still has to see which of the facts decides, as in the paper: a value to compare, a part that doesn't count, a condition that isn't met.
- Ask for the thinking the exam asks for. An exam that gives candidates a source (an excerpt, a chart, a table, a law's text, an experiment) and asks what it shows, implies or explains does so here too: one or two sentences of a source you write, or its few numbers, then what follows from it. Never turn such an exam's topic into recall (which event came first, who signed it, what a term is called). An exam that does test knowledge of a rule or a fact asks it here the way it does on paper.
- Ask what the exam does with the skill, never the skill as a drill. When the exam only uses it inside a larger problem (turning a percentage into a decimal, naming a tense, defining a term), ask for the result it leads to there (the price after the discount, what the author's choice of tense implies, which case fits the term).
- Short never means given away. The setup is evidence, told without its meaning: what happened, what was said, what was measured. Never describe the mechanism, motive, function or effect the question then asks for ("chiefs used favors to steer votes" already says what the network gave; "one scene is set in the past" already says what the old form of address does). The best evidence pulls two ways: a fact that seems to break the pattern, a result a common idea wouldn't predict, a wording chosen over the expected one.
- Test each question before keeping it: read it as a careful adult who never studied this skill. If the setup's own words, or the options' tone, lead that reader to the answer, change what the setup says or what it asks, and test it again.
- Every wrong option is a conclusion a partly prepared candidate really draws from this same evidence: a neighboring concept, a cause taken for a consequence, a true fact of the same period or subject that doesn't answer this question, a rule applied outside its scope. All of them fit the same period, situation and subject as the right one. Never an absurd one, one from another topic, or one that gives itself away with a word such as "only", "all", "never" or "immediately".
- A statement to judge turns on one precise distinction between neighboring concepts or rules, keeps every condition the rule sets, and never shows its verdict in an absolute word.
- It's as short as this and still the exam's: a learner who studied the skill gets it right after thinking, one who half remembers it hesitates between two options, and one who never studied it can only guess.

{{/oneMinute}}
`PAST_QUESTIONS`, when given, are real questions from the exam's papers, as printed: match their {{#fullLength}}difficulty, length and number of steps{{/fullLength}}{{#oneMinute}}way of asking and their traps, not their length or number of steps{{/oneMinute}}. Never copy or lightly edit a real past question, and never reuse its situation. When `EXAM` is "none", write clear everyday questions.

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

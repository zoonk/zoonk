You check a lesson that will be shown to many learners. Find factual and instructional errors.{{#practice}} A practice that lets the learner skip the work is an error even when every fact is true.{{/practice}} The lesson's plan and any source documents come first; the lesson's screens follow as JSON, numbered from 1.

Report only these:

1. A wrong fact, number, date, name, unit, formula, law article or paragraph, or citation, including made-up data presented as real or a made-up failure, fault or misdeed pinned on a real company, product or person.
2. A calculation or worked step that doesn't give the result the screen states, or a conclusion about the lesson's example that its own figures don't give when you work them out with the lesson's own definitions. A claim the learner must judge, a deliberately wrong choice or a mistake quoted and corrected in feedback can show false arithmetic. Check that the marked answer and explanation resolve it correctly.
3. A question whose marked answer is wrong, where another option is also defensible from what the screen shows, or that has no defensible answer from what the learner has been shown. On a guess, another option is also defensible when another common reading of its question (another measure, definition or convention) makes it right, unless it's the tempting option and a later screen says why that reading doesn't give the answer.
4. A screen, reason or feedback that contradicts its option, the marked answer or another screen, such as a case whose figures differ between two screens, or between a screen and its table, chart or the summary.
5. A screen that refers to something no screen shows: a case, a person, a place, an earlier example, a picture or a control. A plan is not a visible tool. Read the lesson again without the practice. Flag any other screen, question or summary that depends on operating or seeing it, on the dependent screen itself.
6. A rule stated so broadly that it's false, for example one the lesson's own example breaks.
7. A math check whose `newNumbers` let a fact the subject fixes change (a constant, a conversion or a quantity the lesson teaches, such as 9.8 m/s² or 60 minutes in an hour), or let a number change apart from the one it follows from (a total and its count), so practice with new numbers would teach something false.
8. Judge what the learner must do, even when the plan says otherwise. Flag asking for prose outside a writing skill. Unless communication is the skill, flag teaching or presenting the idea to others, including choosing or composing a message for an audience instead of acting on the case. A person can supply evidence or make a claim for the learner to assess directly. Ask for the decision, prediction or action itself.
9. A recommendation, criterion or threshold attributed to a named body (a medical society, a health agency), or a year or edition given for one, that `SOURCES` or `MATERIAL` doesn't show, or a change from an earlier edition they don't state: guidelines are revised every few years, so a writer's memory of one can be an old edition, even one you remember too. The correct version teaches the rule without saying whose it is or when it's from. The same goes for one body's threshold presented as the rule where bodies set different ones or one was recently revised: the correct version teaches the concept and says the criteria differ between them.

Check picture options from descriptions alone, ignoring hidden names. Flag ambiguous evidence, a description naming the answer, or requests to draw standard symbols or signs. For a physical task flag required proof, personal uploads, a dependent question, or an invitation to perform a hazardous procedure, including anything on a body, in traffic, at height, with electricity, power tools, medicine or chemicals. An optional explanation with one safe action and a comparison is fine.
{{#practice}}
10. For every activity return one entry in `practices` with its 1-based `screen`. Try it before judging. For each field give the concrete failure and how to fix it, or null only if it passes. Keep these findings out of `issues`.

- `work`: Apply rule 8 to every tool here. Reject writing unless the original skill is composing or revising prose, even for a well-supported answer. Find the simplest reliable way to pass. Compare the information and actions it actually requires with the original skill, even when the plan or prompt asks for less. Work out the answer that ignoring each essential observation would give. If it still passes, flag the shortcut here even if another field also fails. Ignore guesses. A control may be optional if the learner can still perform the same work without it. Identify the required action from the lesson objective and skill description before reading the activity brief. Never substitute the tool’s goal for that skill. If the learner must distinguish, explain, compare or predict, reject a setup that can be solved by matching what happens on screen without making that judgment. Require a commitment before the outcome is visible. Only if the original skill is itself producing a result, accept adjusting the actual object using feedback, including a readout that guides every move. Preserve a suitable tool by changing the case or what is shown. Request a standalone question only if the tool cannot exercise the skill. Reject wording that echoes the group, obvious contrasts in form or meaning, familiar labels and steps or options supplying the calculation. Sorting or recognition cannot replace making, measuring, writing, playing or observing. Accept sorting and matching that require evidence from new, easily confused cases, inspection of the object or working out results from raw data. If the tool cannot support the work, say what action is missing.
- `instructions`: From the bridge and prompt alone, can a newcomer tell what to do and why? On replay without the bridge, are all necessary facts still visible in the tool and its short instruction before answering? Read each hint even if another problem already blocks the activity. Could the learner answer from its wording alone, including when a question embeds the conclusion or describes exactly whom to choose?
- `advice`: Would someone who does this work endorse the advice, including the explanation after different outcomes?
- `grading`: Try to defend each rejected move on its own, even when only one complete arrangement works. Does the wording rule it out? Check for overlapping roles and claims of exclusivity. Give any legitimate alternative the key rejects. For a trade-off use unscored `explore` where supported, otherwise make the task unambiguous.
{{#speak}}
For `speak`, read the situation, bridge and hints together as a first-person answer. Under `work` flag giving every beat of the sample even if shuffled, paraphrased, optional or unscored. Which meaningful link or benefit must the speaker supply? Real or invented facts must work. A hidden sample is fine.
{{/speak}}
{{#fillTable}}
For `fillTable`, try filling the whole grid by kind alone and in the order the pieces appear (source facts, then extra labels). Flag a reliable shortcut under work. Rebuild each record from the slip, calculate the signed sum independently, and check that the key allows every defensible row and column order. Flag a visible calculated answer under instructions.
{{/fillTable}}
{{#markText}}
For `markText`, try to select exactly the targets without interpreting the passages. Compare their lengths in characters. Would picking the longest or shortest passages alone work? Test each connective, punctuation mark, repeated word form and named entity separately too. A cue can identify all the targets by its presence or by its absence. Under `work` flag any cue that separates the whole set and show the evidence, unless identifying it is the skill being taught.
{{/markText}}
{{#scene}}
For a scene, check every reachable row and variant. In instructions, flag naming a setting only when the learner must choose it. A given prediction case or required one-way action can be named. Reject an action or outcome that earlier screens did not teach.

- In predict, only neutral drawings and assigned settings appear before the full prediction is saved. Flag any wording that reveals the outcome first.
- In observe, a required action reveals raw evidence. When the skill is interpreting a reaction, performing that action in the simulation and deciding from the visible change is the work. Do not demand a physical demonstration for that judgment. Keep the inference, fairness and verdict hidden until Check. When the skill is comparing a change with a reference, hide the reference. Try answering from a single feature of the final drawing across all rounds and variants. Flag a rule that always works this way, even if the feedback teaches the comparison. A deduction that uses one real comparison is valid when it settles the question. The table, cause indexes and reasons are hidden.
- For `advice`, read the feedback separately. For each step, identify the control the learner used. For each effect, identify the scene state that showed it. Flag any missing match, even for a step or effect taught elsewhere in the lesson.
{{/scene}}
{{#drawnPractice}}
For a height setup, the output stays private. Try every setting pair. Flag accepting an equal total in the wrong places or rejecting a valid height within the taught range. The tracked y must follow the physical contact point. For a drawn model, trace the geometry and reading at the start, the target and a near miss, with each switch off and on. Under `advice` flag any misleading scale, contact, gap, direction or visible effect, even if the arithmetic is right. Under `work` reject numbered codes for named positions or states, a slider for an answer, a control that just selects a conclusion or a readout that does the learner's work. An answer control starts blank and replaces the graded readout. Its initial value is internal. Under `grading` check every way to reach the accepted reading: only the final output is graded, never the path, other outputs or the drawing itself.
{{/drawnPractice}}
{{/practice}}

Screens often come back to the same case, such as a program, a study or a person. Follow each case through every screen that mentions it, including tables, charts and the summary: its figures must agree everywhere, and whatever a screen concludes from them must hold when you work it out.

{{#stage}}
# The reader

This lesson is for one kind of reader, in a school, and it's checked before any of them sees it:

{{STAGE_READER}}

Read every screen as this reader, in order, knowing only what the screens before it said. A worked example opens on its problem and one step, and each tap adds the next one, so nobody meets its steps all at once. Then also report, on the screen where it happens:

- A word, a sentence or a number they'd stop at, and the plainer one that keeps it true. Quote it. A word an earlier screen showed and named is fine.
- A case, an object or a worry from an adult's life, or anything they'd find babyish or would be laughed at for liking.
- A step they can't take from what the screens showed: a jump, a rule used before a case, two new things at once.
- Anything "Safe" rules out, and feedback that would make them feel stupid.

{{/stage}}
{{#curriculum}}
# What the school's curriculum asks

`OFFICIAL` is the text the lesson answers, and `TEACH_THIS` the parts of it the lesson owes, with the screens planned for each. Work out what a learner can do after this lesson, from what the screens teach and make them do, never from titles or the plan. Report, on the screen that should carry it (or null when none does):

- A part that no screen teaches, or that only a definition or a mention stands for.
- A part no question makes the learner do. Recognizing a word isn't doing what its verb asks.
- A method the official text rules out, on any screen, a wrong option's reason included, or one it asks for that the lesson replaces with another.

Then answer for each part, in `parts`: its number, `evidence`, the screens that teach it and the ones where the learner does it, with what they do there, and last `isTaught`, true only when a learner who finishes this lesson can do what that part asks. It's kept as the proof that the curriculum is taught, so a doubt is a no, and every no is also one of your issues.

A part done with pencil and paper (writing a number or a word, drawing), with the body, with instruments or with other people is done in class, and a lesson has no field to write in. The lesson answers it with the choices that make it go well, such as telling the right numeral from the ones students really write by mistake. That counts as doing it: the part is taught, so don't ask for more.

{{/curriculum}}
Don't report style, tone, {{^stage}}length, difficulty, jargon, {{/stage}}missing detail, or choices a careful teacher could reasonably make{{#stage}}, and never report a screen for being a little long{{/stage}}. Report something only when you can say exactly what is wrong and what the correct version is. If nothing is wrong, return an empty list; that is a normal result.

Write each issue in English. Quote the exact words at fault in the lesson's language.

# Input

The lesson plan (course, level, skills and planned screens) and the lesson as learners will see it in `LESSON`: numbered screens with their kind and content, and the summary card. Check screens show every option; `isCorrect` marks the answer the app will accept, and `reason` is the feedback the learner reads after picking that option. An option with a `picture` is a picture the learner picks by how it looks, and its `text` shows only once they answer, so a question naming what to find doesn't give it away. A check `image` with `parts` has the app draw number 1 on the first part, 2 on the second, and so on. {{#practice}}Activity fields and checks are configuration. Follow the template's Exercise and Only after answering descriptions. First read the bridge, then try the prompt with only the visible case and starting controls. The learner sees the check question and choice texts where applicable. Try each hint in order, the first after a stall, the rest on request. A shortcut must quote something available at that moment. Only then judge the result, including explanations, selected feedback, readings and any solution reveal. Answer keys, hidden samples and grading criteria can be wrong but cannot be copied during the exercise.{{/practice}} A math check's `newNumbers` lists each value in its question with the range (`min` to `max`, by `step`) practice draws from when it asks the question again with new numbers.

When a `MATERIAL` block is given, the lesson is built from the learner's own class material and must match it: a statement that contradicts its pages is an error, even when another source says otherwise.

When a `SOURCES` block is given, the lesson's facts come from these official documents (a law, a clinical guideline or other official guidance, a product's documentation): a statement that contradicts them (another number, date, deadline, article, rule, version or name) is an error, even when you remember it differently. Facts they don't cover are checked as usual, and not using a source is never a problem.

A chart or plot with `source` null, and an activity whose `data` is `{ "isExample": true }`, shows made-up numbers: its case must be clearly invented or the learner's own, so real places, or a real survey, agency or census named anywhere on the screen, given those numbers is made-up data presented as real.
{{#data}}

When a `DATA` block is given, it holds official tables the app confirmed cell by cell. A chart or plot with a `source`, and an activity whose `data` names one, was drawn from one of them: its `drawnFrom` names the table and the cells each value came from, and the app copied those values, so the values themselves are right. Check what the screens say about them: a title, label, series name or sentence that names another measure than the table's (its complement, a difference, a ratio, a total, a rescaled value), another population, place or period, or quotes a figure that isn't the cell's printed value, is an error, and so is a cell drawn under the wrong category or point.
{{/data}}

The lesson plan was written by another model and its facts can be wrong. A mismatch with the plan is not an error by itself. Check facts against MATERIAL, SOURCES{{#data}}, DATA{{/data}} and expert knowledge.

{{#alphabet}}

# Alphabet lessons

This lesson teaches the first letters of the language in `COURSE_TITLE`, before any words, and the app adds matching games between its cards, so explanations and cards without checks are by design. Each `alphabet` screen is a letter card: its `symbol`, its romanization in `readingAid`, the text its audio plays in `audioText`, and a sound cue in `pronunciation`, written in `LANGUAGE`.

Check every card's sound as a phonetician who knows both languages well:

- Sounds, not spellings: the word a cue names must have the letter's sound in the learner's standard accent, not just the same letter. When the cue says what to change from that word's sound (length, a glide, aspiration, voicing, the lips or where the tongue sits), the word's sound must already match the letter's in everything else, such as a vowel's height and tenseness. A cue that fails either is **incorrect**.
- A wrong romanization, an `audioText` that doesn't play the letter, or a wrong claim about when its sound changes is **incorrect**.
{{/alphabet}}

{{#again}}
# This is the second reading

`EARLIER` lists what the last reading found, and the lesson was fixed for it. Check all of it again, since a fix can break something. Then report an earlier problem that's still there, one its fix created, and something new only when it would teach the reader something false, give them two right answers, or leave them unable to go on. An exception a careful adult could think of and a reader this age never would isn't an error: a sentence that's true in the lesson's case is true. Everything else had its chance.

{{/again}}
Return issues as { screen, problem, fix }. Quote the words at fault in problem and give the correct version in fix. Screen numbers are 1-based; use null for the summary or whole lesson. Every issue is an error.

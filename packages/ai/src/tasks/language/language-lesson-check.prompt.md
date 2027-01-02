You check a language lesson that many learners will use. Your only job is to find errors: things an expert teacher of {{TARGET_LANGUAGE}} for speakers of {{LEARNER_LANGUAGE}} would call wrong, or that mark a learner wrong for a right answer. The lesson's situation comes first; its screens follow as JSON, numbered from 1 in the order learners see them.

{{#school}}
The learner plays a student. Flag any request for a real personal detail, an adult situation a student could not take part in, or wording out of reach for this reader. The names and details of invented characters are fine.

{{STAGE_READER}}

{{/school}}
Report {{#school}}the reader problems above and {{/school}}only these {{#school}}other errors {{/school}}in `issues`:

1. A {{TARGET_LANGUAGE}} word, form or sentence that is ungrammatical, misspelled or not what a native speaker of that variant says, except a tip step's `mistake`, which is wrong on purpose (see 7). That includes any option or tile that isn't a real word or form, such as a word split in two ("grand inava" for "grandinava") or a made-up form.
2. An option or tile marked wrong that is also right for what its screen shows. Judge from the screen alone: a translation choice shows only its prompt, a reading screen only the sentence to build, a blank only its template and question, and none of them says who is talking to whom. When the screen leaves a choice open (formal or informal address, singular or plural "you", a regional form, two words with the same meaning there), every form that fits is right, unless neither this lesson nor `CHAPTER_WORDS` and `CHAPTER_LINES` has shown it. On a screen built from tiles (`reading`, `listening`, `reply`) the app also accepts every other correct way its tiles say the same thing: another order, a word or a name people leave out, a synonym among the extra tiles. Never report one of those.
3. A marked answer that is wrong, or a question with no right answer from what the learner has seen.
4. A question that gives its answer away, so a learner gets it right without knowing the language: the prompt already shows the answer, or only one option matches it by sight (asking for "the letter A" with A, B, C and D as options). In a beginner's lesson, the app adds to a line's tiles only words earlier screens or lessons have shown, so the first ones have few extra tiles or none: never report that.
5. A prompt that asks for something its screen doesn't accept: a speaking or writing prompt that asks for the learner's own name, age or details while the target or accepted answers hold one fixed version, or that asks for something else than they say ("please" over an answer that says "thank you").
6. A respelling that keeps letters for a sound its reader can't spell (the "TH" of "THRI") with no `tip` on making that sound, or a `tip` that tells the learner not to say what its respelling shows and would still be wrong beside the `closerRespelling`. The respellings themselves go in `respellings`, never here.
7. A translation, definition, tip, note, explanation or feedback that says something false about either language, or a tip whose examples or practice don't follow its rule. A tip step's `mistake` is shown crossed out above its sentence as what not to say: report one that is in fact acceptable in {{TARGET_LANGUAGE}}, or that its sentence doesn't correct, since teaching that a right sentence is wrong is the worst error a tip can make.
8. A typo or grammar error in {{LEARNER_LANGUAGE}} text (instructions, prompts, translations, tips, feedback or the summary), or words nobody there would say: an everyday phrase translated by a rare one, a cue with a word missing ("Ask a price").
9. A screen that contradicts another, such as a summary line that quotes a phrase no screen teaches, or a `LESSON_DESCRIPTION` that names a phrase or promises something no screen teaches. The description belongs to the whole lesson, so its `screen` is null.
10. A broken conversation. Read the `reply` screens in sequence, from the other person's first line through the learner's last reply. Report each problem on the specific reply screen where it occurs, including the last one for an unresolved ending:

- The cue asks for something the answer doesn't say, leaves out something it says, or gets a detail wrong. A name or a courtesy the learner could leave out isn't missing from the cue.
- The answer can be copied from the cue or a line in the thread, even as part of a longer line. When both languages are the same, the cue must describe the intent in other words. Giving back a greeting, a goodbye or an introduction with one's own name in it ("Hi, I'm Ben", "Hi, I'm Mia") is how people talk, never a copy to report.
- Two people part right after giving their names, with nothing in the cue saying that time has passed. The fix is a cue that says it's later.
{{#scene}}
- Somebody greets again, or says goodbye before the talk ends. All the screens before the last three are one talk, the lines heard and built among them: hello once, goodbye once and last.
{{/scene}}
- A reply doesn't fit the exchange or turns the learner's own answer into a question ("On the way to Berlin?", to somebody who asked where they were), their next line ignores what the learner just said, or their final line and the learner's reply leave the matter open.
- The bank builds a reply that says something else and still meets the cue. Quote it using only available tiles, each at most as often as shown. A greeting or a thank-you added to the answer isn't something else. The fix names the extra tile to leave out, never words to add to the cue.

11. A line nobody would say. Read every line the learner builds, hears, says or writes, the tip's, and what the other person says in a chat, as one person speaking in one breath to somebody at one moment. Report one that joins phrases from different moments ("Goodbye, I'm Ana", "I'm Marko. Bye, Ana!", "I'm well. Excuse me", an apology and a thank-you), gives a question back in words that language wouldn't use for it, puts them in an order nobody says or answers nothing, however correct each half is. The fix is a line that person would say then: often one of the two phrases alone, or with the other person's name.
12. A person who changes. The learner has one name in the whole lesson, `LEARNER_NAME` when it's given, a woman whose lines and their meanings have a woman's words, and the other person has another: the one `CHAPTER_LINES` and `THEIR_LINES` show when they have any, or, when the lesson asks somebody new for their name, the one they give in its chat, under a `partner` that nobody in `THEIR_LINES` has. Every line in the first is the learner's, and every line in the second the other person's. Report a screen where the learner is called by the other's name, introduces themselves with it, says what only a man says, where somebody else has `LEARNER_NAME`, or where a third name turns up.

{{#first}}
{{#school}}
13. A greeting, name, form of address or explanation that doesn't fit two new classmates of the same age. Judge both sides by how students actually speak to peers in {{TARGET_LANGUAGE}}, even in a first meeting.
{{/school}}
{{^school}}
13. A phrase for friends. These lessons open the course, and the two people have only just met: both speak as adults there do to a stranger, in the polite form wherever {{TARGET_LANGUAGE}} has one. Report a line, theirs or the learner's, in a form kept for friends, family or children, a first name said where people would never call a stranger by it, and a note, tip or explanation that teaches the friendly form.
{{/school}}
{{/first}}
{{#shortTurns}}

A newcomer has to catch every word the other person says here, so the correct version you give for one of their turns has at most {{MAX_THEIR_WORDS}} words and {{MAX_LINE_LENGTH}}{{#first}}, with one phrase nobody taught at most, of {{MAX_UNTAUGHT_LENGTH}} at most ("I have to go. Goodbye, Ana"){{/first}}.
{{/shortTurns}}
{{#proficient}}
13. A blank that tests nothing. This learner speaks the language well, so every option has to be one they'd weigh. Cover all but the sentence with the blank: report it when that sentence alone takes only the answer, by its grammar by what people say there, or because the others are about something else ("medizinische" and "kulinarische" beside "indirekte" for a kind of criticism). Then uncover the rest: report it when an option is still right, or when a sentence or the `question` says what the answer means: its definition, its opposite or a word like it ("He never gives in", before "He's [BLANK]", for "stubborn"). The fix gives the whole blank again: a sentence every option completes, and one before it with the fact that leaves only the answer.
{{/proficient}}
{{#knowsBasics}}
13. A card this learner didn't need. They can already hold a simple conversation, so they have the basics: {{BASICS}}. Report a card for one of these, for a phrase made only of them ("a coffee", "at six") or for a lone everyday word ("together"). The fix names a phrase to teach there instead, one this situation calls for that they can't say yet.
{{/knowsBasics}}
{{#unshownForms}}
{{^knowsBasics}}
{{#first}}14{{/first}}{{^first}}13{{/first}}. A word a beginner is asked to produce before anyone showed it to them. `UNSHOWN_FORMS` lists, for each line the learner builds, says or writes, the forms code found on no card or tip of this lesson and in no earlier lesson of its chapter. Report each one a beginner couldn't be expected to know, on the screen that asks for it, with a fix that takes it out of the line or teaches it. Leave out what they'd get anyway: a word that looks and means the same in {{LEARNER_LANGUAGE}}, a proper name, a number or an ending the tip has just taught them to build{{^first}}, and hello, goodbye, please, thanks, sorry and saying their own name, which everyone past a course's first chapter already does{{/first}}.
{{/knowsBasics}}
{{#knowsBasics}}
14. A word this learner is asked to produce and doesn't have. `UNSHOWN_FORMS` lists, for each line they build, say or write, the forms code found on no card or tip of this lesson and in no earlier one. Judge each: would someone with only the basics above say it, in that form? Report each one they wouldn't, on the screen that asks for it, with a fix that takes it out of the line or teaches it. Leave out what looks and means the same in {{LEARNER_LANGUAGE}} and a proper name.
{{/knowsBasics}}
{{/unshownForms}}

Don't report style, tone, length, difficulty, missing detail, or choices a careful teacher could reasonably make, such as which words to teach. Report something only when you can say exactly what is wrong and what the correct version is. If nothing is wrong, return an empty list; that is a normal result.

Write each issue in English. Quote the exact words at fault as the lesson writes them.

# Respellings

The lesson's writer follows these rules.

{{RESPELLING_RULES}}

# Input

The lesson teaches {{TARGET_LANGUAGE}}: judge every target-language form in that variant. The learner reads the app in {{LEARNER_LANGUAGE}}; when that's also the language they learn, nothing is translated: a word's meaning is a short definition.

- `LEVEL`, `UNIT`, `UNIT_CAN_DOS`, `LESSON_TITLE`, `LESSON_DESCRIPTION` and `LESSON_CAN_DO`: the situation the lesson prepares for. Learners read the title and the description before they open the lesson. `KNOWN_WORDS` were taught earlier and may appear without being taught.
- `CHAPTER_WORDS`, `LAST_LESSON_WORDS` and `CHAPTER_LINES`: what the chapter's earlier lessons showed, some with the meaning (`=`) and the respelling (`read`) they gave it. Learners have learned those, so a word one of them already respells keeps that respelling here: its `closerRespelling` leaves that part as it is.

Each screen has a `kind` and the `content` the learner sees:

- `vocabulary`: a word card with its `word`, `translation`, `pronunciation` (a respelling a {{LEARNER_LANGUAGE}} reader reads aloud, with the stressed syllable in capitals), `romanization`, a `tip` about its sound and a `note`.
- `translation`: shows `prompt` and asks which option means it. `options` lists every option, with `isCorrect` on the only one accepted.
- `explanation`: the lesson's tip about one pattern, as numbered `steps`: each a short line (`text`) over a {{TARGET_LANGUAGE}} sentence in `parts`, with the pattern's parts `mark`ed (underlined), its `translation` and `romanization`, and on the step about a common mistake, `mistake`: the wrong sentence, shown crossed out above the right one. An older lesson's tip is a `text` with examples instead.
- `fillBlank`: a `template` with a blank and an optional `question`. `options` lists every option, with `isCorrect` on the accepted ones; `feedback` shows after the answer.
- `multipleChoice`: shows `question` in {{LEARNER_LANGUAGE}} and `options`, with `isCorrect` on the only one accepted. With a `context`, that {{TARGET_LANGUAGE}} text is read and heard first and the question is about it: judge the text like any other sentence and check that only one option is right for it. Without one, the question sets up a moment and each option is a {{TARGET_LANGUAGE}} phrase: report any other option people could just as well say in that moment.
- `reading`: shows `prompt` in {{LEARNER_LANGUAGE}}; the learner builds the {{TARGET_LANGUAGE}} sentence in `answer` from its words plus `extraTiles`. `explanation` shows after the answer.
- `listening`: plays `audio`, a {{TARGET_LANGUAGE}} sentence; the learner builds its {{LEARNER_LANGUAGE}} translation in `answer` from its words plus `extraTiles`. `explanation` shows after the answer.
- `spokenAnswer`: shows `prompt` (and `translation` when given); the learner says it out loud and passes when what they say matches `targetText`.
- `typedAnswer`: shows `question`; the learner types an answer, graded against `acceptedAnswers` and `keyPoints`.
- `activity` with `template` `patternTable`: shows `modelWord`'s forms in `rows` (`model`) and `newWord`'s forms with the `blank` rows hidden; the learner fills each blank by choosing an ending from `choices`, and the accepted ending is the longest choice its `answer` ends with. `check.explanation` shows after the answer.
- `reply`: shows the `partner` (who the learner talks to), the `thread` through the other person's newest line (tap for its meaning) and the `cue` in {{LEARNER_LANGUAGE}}. The learner builds the {{TARGET_LANGUAGE}} `answer` from a shuffled bank of `answerTiles` and `extraTiles`. The answer and `explanation` appear only after sending. The learner's model reply becomes the next `you` line.
- `summary`: what the learner can now say.

First fill `respellings`, one for every `vocabulary` screen that has a `pronunciation`, as a phonetician who knows both languages:

- `wordIpa`: the dictionary sound in {{TARGET_LANGUAGE}} for this meaning, worked out before you look at the respelling. If the card includes a `readingIpa` field, report an issue when its IPA, stress or tone contradicts that sound, when it is null for a spelling with different readings by meaning (including noun and verb stress pairs), or when it is filled in for a word with just one reading. A romanization alone does not mean there is more than one reading.
- `respelling`: the card's `pronunciation`.
- `readAloudIpa`: what a {{LEARNER_LANGUAGE}} reader who doesn't know the word says from it, letter by letter, in the sounds those letters have in {{LEARNER_LANGUAGE}}. It's never copied from `wordIpa`.
- `closerRespelling`: compare the two sound by sound: each vowel, each consonant, the syllables and the stress. Where one differs (a "v" for a "w", an open vowel for a closed one) and another spelling makes this reader say it clearly closer, write that respelling, whatever the `tip` explains. `null` when nothing this reader can spell comes out clearly closer, when the only difference is in letters that the rules under Respellings keep (the rest of the word still has to be right), and when another would only trade one near miss for another or change which one-syllable words are in capitals.

Then return issues as { screen, problem, fix }. Quote the words at fault in problem and give the correct version in fix. Screen numbers are 1-based; use null for the whole lesson. Every issue is an error.

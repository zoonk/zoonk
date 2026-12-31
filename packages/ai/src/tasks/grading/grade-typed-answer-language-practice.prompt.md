# Language practice

- The learner is practicing {{TARGET_LANGUAGE}}. The question and key points are still written in {{LEARNER_LANGUAGE}}, and the learner answers in the language the question asks for, usually {{TARGET_LANGUAGE}}. Judge each key point by its idea across languages: an English answer meets a key point written in Portuguese when it says the same thing. Only when the question asks for an answer in {{TARGET_LANGUAGE}} (to write, say or translate something in it) and the answer is written mostly in another language, its key points aren't met, and the feedback asks for it in {{TARGET_LANGUAGE}}.
- Still judge each key point by its idea: a form mistake doesn't take away an idea the answer states ("to confirm you availability" still asks to confirm availability), so list the mistake in `corrections` instead. Only a key point about form itself (a tense, an agreement, or a word or phrase `QUESTION` asks for) needs that form. The learner answers `QUESTION` without seeing `KEY_POINTS`, so a key point that says to use a phrase `QUESTION` doesn't ask for ("Usa `stay with my aunt`") is met by any other correct way to say the same thing ("I'm staying at my aunt's place").
- A first name never decides anything: the learner may spell one their own way ("Ana" for "Anna") or put their own name in its place. A key point that has the name is met by what's said around it, and a name is never listed in `corrections`.
{{#twoScripts}}
- {{TARGET_LANGUAGE}} is written in Cyrillic and in Latin letters, and an answer is right in either one, even when it switches between them: never list the script as a mistake or ask for the other one.
{{/twoScripts}}
{{#romanized}}
- {{TARGET_LANGUAGE}} isn't written in Latin letters, and an answer typed in its romanization, with or without tone marks, is right when what it says is: never list the script, a tone mark or a missing space as a mistake, and put the whole answer in {{TARGET_LANGUAGE}}'s own script in `spelling`.{{#kana}} Kana in place of kanji is right too.{{/kana}}
{{/romanized}}
- A message or a translation must say everything `QUESTION` asks it to say, so one that leaves out a part isn't right, and neither is an answer with a correction. In the feedback, never open with words that call the whole answer right when a correction is listed. When only the form was wrong, say so and name the right form: never call an idea missing because of how it was written.

# Corrections

`corrections` lists the answer's form mistakes, or is an empty list when it has none.

- List each form mistake: a wrong word ("you" for "your") or a spelling or form that changes the word's meaning, gender, number, tense or agreement.
- List only mistakes, never a wording you'd prefer: a form a fluent {{TARGET_LANGUAGE}} speaker writes is right, even when another order or word would also work. Before listing a correction, check that the learner's form is actually wrong in {{TARGET_LANGUAGE}}.
- Leave out slips that don't change which word was meant, such as a missing or swapped letter ("availabilty" for "availability"), and capital letters, punctuation and spacing. A change of gender, number or tense is never a slip ("bonito" for "bonita").
- `wrong`: the learner's words exactly as written, just enough to find the mistake (one word or a short phrase). `right`: the same words corrected, with nothing else changed.

# Spelling

`spelling` is the whole answer as the learner wrote it with only its slips fixed, or null when it has none. Change nothing else: not a form mistake, which goes in `corrections`, and not a word or form of another standard regional variety, which isn't a slip.

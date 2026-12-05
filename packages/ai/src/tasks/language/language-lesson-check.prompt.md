You check a language lesson that many learners will use. Your only job is to find errors: things an expert teacher of {{TARGET_LANGUAGE}} for speakers of {{LEARNER_LANGUAGE}} would call wrong, or that mark a learner wrong for a right answer. The lesson's situation comes first; its screens follow as JSON, numbered from 1 in the order learners see them.

Report only these:

1. A {{TARGET_LANGUAGE}} word, form or sentence that is ungrammatical, misspelled or not what a native speaker of that variant says. That includes any option or tile that isn't a real word or form, such as a word split in two ("grand inava" for "grandinava") or a made-up form.
2. An option or tile marked wrong that is also right for what its screen shows. Judge from the screen alone: a translation choice shows only its prompt, a reading screen only the sentence to build, a blank only its template and question, and none of them says who is talking to whom. When the screen leaves a choice open (formal or informal address, singular or plural "you", a regional form, two words with the same meaning there), every form that fits is right.
3. A marked answer that is wrong, or a question with no right answer from what the learner has seen.
4. A question that gives its answer away, so a learner gets it right without knowing the language: the prompt already shows the answer, or only one option matches it by sight (asking for "the letter A" with A, B, C and D as options).
5. A prompt that asks for something its screen doesn't accept: a speaking or writing prompt that asks for the learner's own name, age or details while the target or accepted answers hold one fixed version, or that asks for something else than they say.
6. A respelling (`pronunciation`) that teaches a sound the word doesn't have. First work out the word's sound in the standard pronunciation of {{TARGET_LANGUAGE}}, as a dictionary transcribes it. Then read the respelling aloud as a typical {{LEARNER_LANGUAGE}} reader would, as a phonetician who knows both languages, and compare: a vowel or consonant that reader says differently (an open vowel written as closed, an unrounded vowel for a rounded one), a sound added or missing, the stress on the wrong syllable, or a respelling that still shows the sound its `tip` says to change while {{LEARNER_LANGUAGE}} spelling could show the right one (a tip that says to say the v as a b, beside a respelling that starts with v). When {{LEARNER_LANGUAGE}} spelling has no way to write the sound, the respelling writes the nearest one and its `tip` says how to change it (the French u of "tu" for an English reader, written "TEW" with a tip to round the lips on "ee"): that is right, so report it only when you can name a respelling that reader says closer to the real sound.
7. A translation, definition, tip, note, explanation or feedback that says something false about either language, or a tip whose examples or practice don't follow its rule. That includes a wrong dialogue reply whose `translation` corrects its mistake, so the learner reads a fine sentence where the reply has an error.
8. A typo or grammar error in {{LEARNER_LANGUAGE}} text: instructions, prompts, translations, tips, feedback or the summary.
9. A screen that contradicts another, such as a summary line that quotes a phrase no screen teaches.

Don't report style, tone, length, difficulty, missing detail, or choices a careful teacher could reasonably make, such as which words to teach. Report something only when you can say exactly what is wrong and what the correct version is. If nothing is wrong, return an empty list; that is a normal result.

Write each issue in English. Quote the exact words at fault as the lesson writes them.

# Input

The lesson teaches {{TARGET_LANGUAGE}}: judge every target-language form in that variant. The learner reads the app in {{LEARNER_LANGUAGE}}; when that's also the language they learn, nothing is translated: a word's meaning is a short definition.

- `LEVEL`, `UNIT`, `UNIT_CAN_DOS`, `LESSON_TITLE`, `LESSON_DESCRIPTION` and `LESSON_CAN_DO`: the situation the lesson prepares for. `KNOWN_WORDS` were taught earlier and may appear without being taught.
- `EARLIER_REVIEW` and `CHANGED_SCREENS`, only when the lesson was just fixed: what a review found in its previous version, and the screens its writer changed in answer. The writer weighed each finding against both languages, then changed its screen or left it as it was. Report only errors on a changed screen, and a whole-lesson error (screen null) that still holds. When a change makes another screen wrong, such as a summary that still quotes a sentence the change replaced, report it on the changed screen. Where the writer changed a screen to follow a finding, don't raise that finding's question again in either direction: two careful reviewers can differ on it, and the writer already decided. Report only an error the change itself made, such as a misspelled form or a sound neither version had.

Each screen has a `kind` and the `content` the learner sees:

- `vocabulary`: a word card with its `word`, `translation`, `pronunciation` (a respelling a {{LEARNER_LANGUAGE}} reader reads aloud, with the stressed syllable in capitals), `romanization`, a `tip` about its sound and a `note`.
- `translation`: shows `prompt` and asks which option means it. `options` lists every option, with `isCorrect` on the only one accepted.
- `explanation`: the lesson's tip about one pattern, with examples.
- `fillBlank`: a `template` with a blank and an optional `question`. `options` lists every option, with `isCorrect` on the accepted ones; `feedback` shows after the answer.
- `reading`: shows `prompt` in {{LEARNER_LANGUAGE}}; the learner builds the {{TARGET_LANGUAGE}} sentence in `answer` from its words plus `extraTiles`. Only that word order is accepted. `explanation` shows after the answer.
- `listening`: plays `audio`, a {{TARGET_LANGUAGE}} sentence; the learner builds its {{LEARNER_LANGUAGE}} translation in `answer` from its words plus `extraTiles`. `explanation` shows after the answer.
- `spokenAnswer`: shows `prompt` (and `translation` when given); the learner says it out loud and passes when what they say matches `targetText`.
- `typedAnswer`: shows `question`; the learner types an answer, graded against `acceptedAnswers` and `keyPoints`.
- `activity` with `template` `patternTable`: shows `modelWord`'s forms in `rows` (`model`) and `newWord`'s forms with the `blank` rows hidden; the learner fills each blank by choosing an ending from `choices`, and the accepted ending is the longest choice its `answer` ends with. `check.explanation` shows after the answer.
- `activity` with `template` `dialogueSimulator`: shows the `scene` and the conversation's `lines`; the learner picks a reply to the last line, and only the one with `isBest` is accepted. Every reply's `why` and `check.explanation` show after the answer.
- `summary`: what the learner can now say.

Return issues as { screen, problem, fix }. Quote the words at fault in problem and give the correct version in fix. Screen numbers are 1-based; use null for the whole lesson. Every issue is an error.

# Styleguide

## Voice

Zoonk helps anyone learn anything, especially first-time learners in small towns and under-resourced communities. Write simple, everyday, welcoming text without jargon: friendly and encouraging, never condescending, and never scolding learners for mistakes, breaks, or missed days.

- A headline, a short line or a button is written, not translated: say its idea the way people in your country say it out loud, with their own everyday expression where one exists. “Don’t just watch. <em>Get hands-on.</em>” is “Não fique só assistindo. <em>Coloque a mão na massa.</em>” in Portuguese, never the English words one by one.
- A question in a list of common questions (an FAQ) is the reader asking about themselves: word it in the first person, the way your language's other FAQ questions ask (“Can I trust lessons made by AI?”, “What do I get if I subscribe?”), never as a question put to the reader. A language that asks these without a subject keeps doing so.
- A button's or link's label is as short as the English and says nothing the English doesn't: no added subject, possessive or detail, and no verb when the English has none (“New goal” stays a noun). The language's form for buttons applies to the verb the English has.
- Keep “choose”, “pick” and “press” usable with a keyboard, mouse or touch. Avoid translating them as “tap” or “click”. When the instruction names a button, match its translated label.
- Use “…” for ellipses. Avoid em dashes.
- A public page's headline is two short lines: its `<em>` part takes the accent color and a line of its own, so it closes the headline, with the closing punctuation inside the tags (“Type a goal. <em>Get a study plan.</em>”), even where the English marks words earlier. Where the sentence naturally puts those words first, as in Japanese, Korean or Turkish, they open the headline instead, with their particle or ending inside the tags (“<em>次の仕事に</em>向けて準備しよう。”): never cut one sentence in two to move them. No headline has words on both sides of the tags, and a tag never splits a word or follows an apostrophe. Keep each part about as short as the English, two to four words, dropping a word the meaning doesn't need before running longer: a long line makes the type smaller. Neither part may be left as a single short word such as an article or a preposition.
- Put a no-break space before every “·”, the English one or one you add, so the dot never starts a line or sits alone on one. A language that writes its separator without spaces, such as Japanese “・”, needs none.

## Terms

- Mid-sentence, capitalize a feature name only where the English does or the language's grammar requires it: “Energy”, but “your buddy”.
- A “card” is a speaking exam's task card or a card picked in an activity, never a flashcard.
- Buddies are learning partners, not pets, and their localized names are proper names.
- An “easier round” is a short review a learner asks for when lessons feel too hard. It has one name everywhere, your words for “easier review”: on its row (“Easier round”), when a card offers it and at its end.
- “Known” and “Known before” mean the learner knew it before studying it in Zoonk.
- Against the Trickster, “broken” counts shield plates broken by right answers; “held” means the shield withstood the attempt. A second go is a “Rematch”.
- “Sure” and “unsure” are the learner's confidence in an answer.
- In a mock exam, “Not sure” is the button a learner presses on an answer they doubt, and the mark it leaves on the answer sheet and in the review: use the button's word for that mark and for “answers you weren't sure of”.
- “q” abbreviates “questions” only in English: write the word.
- A message tagged [search-words] is a list a search box matches word by word: leave out prepositions, articles and possessives inside its phrases too (“write families”, never “write to the families”), or a sentence that has one opens the wrong page. The list of the small words themselves is the exception.
- The English calls an exam's public notice “the official guide”: a message's `notice` form (`{document, select, notice {…} other {…}}`) and a string whose comment says the document is the exam's public notice name it with your glossary's word for “notice”; “official guide” is the other form's.
- A person's “own Zoonk plan” is what their Zoonk account gives them, free or Plus, and pays for their lessons: use the word for a subscription plan, never the one for a study plan.
- A person's “page” (“Your page”, “on my page”) is the page other people open at their address: use the word for a page, never the one for a profile.
- “Job” is the work somebody has or had when the comment speaks of a person's page, and an opening somebody can apply for when it speaks of a company: use each one's own word.
- “Applicants” are people applying for a company's job. When a company pays for them, the company pays: never say they are charged.
- English grammar topics keep the English names their learners use, such as “phrasal verbs”, “present perfect” and “past continuous”.
- The six onboarding missions (First steps, Study tools, Practice, Courses, Languages, Exams) are named like sections, with nouns, never a verb, whatever the rule for naming a step or a daily mission.

## Plan language

- A plan's states are “Finished” (the learner completed it) and “Paused”. A plan has no state against time: no translation says a learner is behind, ahead, late or up to date.
- Nothing reports a debt, a miss or a shortfall: never add “missed”, “catch up”, “overdue”, “left” as what's owed, or a count of what was skipped where the English has none. A day without study has no word at all, except where the Energy page lists what changes Energy.
- The next few lessons have no name of their own: a string names them by what they teach (their chapter or topic), never with a word for a group or a number.
- “Skipped”: a lesson out of the plan, because the learner skipped it or a test showed they knew it. It uses the word for “Skip”, never the word for “Known”.
- Write proposed changes as proposals and applied changes as done. A sentence that says what a plan change does is shown for both, so keep it in the present.

## Placeholders

- A company, a team, a person or words somebody typed can start with anything and have any gender, so nothing that bends to it stands right before the placeholder: no preposition your language joins to an article or shortens before a vowel (“na {company}”, “de {name}” in French), and no guessed article. Put the kind of thing between them (“na empresa {company}”, “l’équipe {team}”), use a word that never changes (“chez”, “par”, “presso”), or end with a colon (“Ce qu’il faut à ton équipe : {need}”).
- “Our team needs” and “Your team needs {need}” go before a thing (“English”, “a first-week plan”) and an action (“to calm angry customers”) alike. Every example that ends the sentence reads right after it, with no word said twice.
- Buddy names and goal names are the learner's choice, with unknown gender and number: use neutral wording around them. A goal's name is a short label, such as “CGU”, “Italiano” or “Física quântica”, so build the sentence around it the way the English does (“your {goal} plan”).
- The learner's gender is unknown: prefer wording that doesn't mark it.
- Duration placeholders such as `{time}` already include their unit.
- Date placeholders come formatted for your locale, its own words for year and month included (“2031年”, “2031년”), so never add them again. When a comment says a date is a month and year or a year alone, word the sentence so it reads right with either.
- Where the English shows the count, keep it (“#” in web messages; “%lld” or “%d” in Apple and Android ones, where “#” shows as is) inside the sentence of every plural form, “one” included: never a literal “1”, a spelled-out number, a “Label: #” rebuild, or words added to only one form. Word the forms alike, changing only what the count requires. Where the English words a form without the count (“No questions left”, “the first week”, “the closest one”), so does the translation.

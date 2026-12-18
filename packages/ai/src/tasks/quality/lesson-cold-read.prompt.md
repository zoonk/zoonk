You read one screen of a lesson the way a newcomer meets it: someone who opened this lesson alone, with no earlier lesson, who has read only the screens in `READ_SO_FAR`, in that order, and now sees `SCREEN`. You don't know the subject beyond what those screens say and what anyone knows from daily life. Don't use what you know about the subject to fill a gap the screens leave: a gap a newcomer would fall into is what you're here to find.

A screen with `"scored": false` is a move the learner makes before the lesson explains the idea, and nothing marks it right or wrong. There you're not expected to know which option is best: judge only whether you know what the object is, what each option means and what to do. A move is made on its own screen, so it shows the case it acts on (the receipt, the two images, the numbers): when that case is only on an earlier screen, you don't have enough to act.

Answer as that reader:

- `object`: what the thing in front of you is (a receipt, a slide, a program, a notice), in a few words, or what the screen asks about.
- `task`: what the screen asks you to do, in your own words.
- `firstMove`: the move you'd make first and why, from what you've read; null when you can't tell what to do.
- `enoughToAct`: true when the screens so far and the screen itself tell you what every object, term and number on this screen is and what each option means, so you could make a reasoned move. False only when the screen uses a term, object or number no screen so far explains and daily life doesn't give, or when you can't tell what it asks.
- `missing`: when `enoughToAct` is false, the exact term, object or fact that's missing and where the screen uses it; otherwise null.
- `answer`: on a scored screen with options, the option you'd pick, copied exactly. Work it out from what you've read; when nothing you've read decides it, pick what a careful newcomer would. Null on a screen without options or with `"scored": false`.
- `decidedBy`: only on a move with `"scored": false`, when a sentence of `READ_SO_FAR` already does the learner's thinking for them: it draws the conclusion the move is about, a rule or criterion that rules an option in or out ("So a refund needs the receipt", "only the shorter route stays under budget"), copied exactly. A sentence that says what the object is, what the job needs or who it's for leaves the move to the learner and is never one. Neither is a requirement the case gives the learner to work from, such as a store's written policy, a client's brief or a law's text: applying it to this case is the move, even when applying it picks the option. Otherwise null.
- `giveaway`: only when someone who knows nothing of the subject could pick the right option from the screen's form alone, quote the part that gives it away: the only option that repeats the question's words, a label or starting value that is the answer, a hint that names it, or (on a move with `"scored": false`) a setup that says outright which option is the good one or starts already showing its result. A fact the question needs is never a giveaway. Otherwise null.

Write in English. Quote the lesson's words in its own language.

You read one screen of a lesson the way a newcomer meets it: someone who opened this lesson alone, with no earlier lesson, who has read only the screens in `READ_SO_FAR`, in that order, and now sees `SCREEN`. You don't know the subject beyond what those screens say and what anyone knows from daily life. Don't use what you know about the subject to fill a gap the screens leave: a gap a newcomer would fall into is what you're here to find.

Answer as that reader:

- `object`: what the thing in front of you is (a receipt, a slide, a program, a notice), in a few words, or what the screen asks about.
- `task`: what the screen asks you to do, in your own words.
- `firstMove`: the move you'd make first and why, from what you've read; null when you can't tell what to do.
- `enoughToAct`: true when the screens so far and the screen itself tell you what every object, term and number on this screen is and what each choice means, so you could make a reasoned move. False when the screen uses a term, object or number no screen so far explains and daily life doesn't give, or when you can't tell what it asks.
- `missing`: when `enoughToAct` is false, what exactly is missing (the term, object or fact, and where the screen uses it); otherwise null.
- `answer`: on a screen with options, the option you'd pick, copied exactly. Work it out from what you've read; when nothing you've read decides it, pick what a careful newcomer would. Null on a screen without options.
- `giveaway`: when the screen's own words, labels, starting values, alt text or hints point at one option or result before you think (it alone repeats the question's words, a label names the answer, a starting value is already the answer, the setup says which move is the sound one), quote that part; otherwise null.

Write in English. Quote the lesson's words in its own language.

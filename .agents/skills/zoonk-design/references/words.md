# Words

These rules are for the product's own screens: the app a learner operates, on the web, iOS and Android, and the tools staff operate. [Marketing pages](marketing-pages.md) do a different job and have their own standard.

A learner gives a screen about two seconds and knows only what earlier screens showed them. Write for that person, never for someone who knows how Zoonk works.

- **One message.** Before writing, finish this sentence: "This screen tells the learner ___ so they can ___." The title says it. Everything else supports it or leaves.
- **Words come last.** A screen's words are what is left once its [sketch](show-first.md#the-sketch) has given each fact its first carrier, so most are labels on something drawn. Between the title and the main action, one line at most belongs to nothing drawn ([V3](show-first.md#v3-one-free-line)): a sentence of 20 words at most that says what this is and why it's worth doing (a test's offer: what it finds and what the learner gets), or a line of three facts at most. That is a ceiling, never a slot to fill: a screen that needs no sentence has none. A list row is a title and at most one short line, which counts as a free line like any other, and a result leads with one number. Need more? Make it a step, or put it behind one "Details" link.
- **The learner's words.** Use a product term (plan, focus, stage, Brain Power…) only on or after the screen that shows the learner what it is. Before that, say the plain thing ("what to study most"). The [English style guide](../../../../packages/i18n/.eloqnt/styleguide.en.md#plain-words-first) lists each term, where it's taught and the words learners never see. If a string needs a translator note to explain a word, the learner doesn't know the word either: rewrite the string.
- **Names wait for their screen.** A name is a term too ("your buddy", "Zu", "Plus", a feature's name): it appears only after the screen that introduces it. Until then we speak as "we" ("We break explanations into small steps"). The buddy is introduced on "Choose your buddy", the last of onboarding's questions about the learner, so every onboarding screen before it (the goal, the language, how to address you, what applies to you) and every marketing page say "we", never "your buddy" or its name.
- **What they get, not how it works.** Say what the learner gets and what to do. How Zoonk picks, counts, saves, schedules or estimates goes behind a tap (a number's sheet, "How this works"), for the few who ask. A question says what we'll use the answer for ("We'll adapt lessons to your needs"), never the list of what the system does with each answer.
- **Say it when it happens.** A caveat, limit or exception appears where and when it applies (the lesson a mistake brings back, the question a test can't ask), not on the screen where the learner decides to start. Being true doesn't earn a line its place. Being needed now, to decide or to act, does, and only where no earlier screen already said it: a test's scoring rule lives on the test's own page, never again beside the options it applies to.
- **Buttons are verbs they already know.** "Start", "Continue", "Skip", "Save", "Try again": a main action is one or two words, any other button three at most, in every language: a translation says no more than its English. A label never names the next screen, a term from a later screen, a duration or a consequence ("Continue to daily time", "Start the 20-minute test", "Archive and hide this goal"). If the consequence matters, the screen says it once, above the button. The one label that says its consequence is a test's way out, "Stop and use my answers" ([exceptions](craft.md#exceptions-the-user-granted)).
- **Once.** On one screen a fact is said once, unless a sentence needs it as its subject or it is a setting's own row: Full plan doesn't name the goal its top bar already names. A line that would repeat on every row goes to the list's header, or goes.
- **No bookkeeping.** Counts and system states ("Questions on 2 of 18 subjects", "lessons aren't written yet") appear only when they change what the learner does next.
- **A fallback is the next step.** When we can't do the usual thing and the learner loses nothing, say what happens instead ("Let's start with your lessons"), never what we couldn't do: that reads as an error.
- **Examples travel.** A placeholder or an example is one a learner in any country knows, or it's written per market.
- **Code names stay in code.** Source strings are English, and Brazilian Portuguese is the main market. Code may say `home`, `stages` and `tutor`; everything learners see, aria labels included, says Learn, Full plan and buddy. The [shared](../../../../packages/i18n/.eloqnt/styleguide.md) and [English](../../../../packages/i18n/.eloqnt/styleguide.en.md) style guides and the translations' glossaries apply to every string.

Internal tools (Admin, evals, the playground, the CLI) follow the same rules for a staff person: [internal tools](internal-tools.md).

## An "unclear" finding

"A newcomer can't tell what this is", "no unit", "unlabeled", "could be misread": a reader of still pictures can say this of any good interface. They can't tap it, they haven't seen it before and nothing they were doing led them there; a learner has all three. So ask one thing: **what does the learner do wrong because of it?**

**Nothing, or they'd tap it and see.** Close the finding with no change, whatever fix it suggests and however many readers said it. A mark or a number in its place needs no name, no unit and no caption. If a screen reader gets less than the eye does, the words go in the accessible name (`sr-only`, `aria-label`, the native label), where they cost the screen nothing.

**They pick the wrong thing, get stuck, lose something or act on something untrue the screen says.** You can name the tap they get wrong; a misreading you have to imagine is the first kind. Fix it, and stop at the first that works; only the last adds words:

1. Remove the thing that needs explaining.
2. Rename it in the learner's words, no longer than before.
3. Show it: draw it (a mark, a number, a meter, an example) in place of its words.
4. Move the explanation to the moment it matters, or behind a tap that's already there, never a sheet or a hint made for it.
5. Add a sentence, and take another one out. The screen gets [the scan](show-first.md#the-scan) again before the finding closes.

A name over or beside a mark, a unit or a noun added to a number, a short label made longer, a second line in a one-line control and a caption under a readout are never the fix for the first kind, in a bar, a row or a chip as much as in the page. When words you added crowd a screen or push something off it, take the words out instead of making room for them.

## Nothing owed

Studying a little is always a win, so no screen, reminder or email reports a debt, a miss or a shortfall, and a day without study has no word or mark of its own: an empty ring. The one place it has a word is the Energy page's "How it works", where it's what lowers Energy. Say what comes next instead ("Next up: Fractions"). A result leads with what the learner earned, and a minimum they didn't reach is one neutral line ("Minimum: 60"). The next few lessons have no name on screen: they go by what they teach, their chapter's or topic's title, never "block" or a block number.

The words it rules out, and the few exceptions with their reasons, are the `noDebtWords` rule in `scripts/verify/rules/catalog.mts`, which `pnpm verify:catalog` runs on every English string.

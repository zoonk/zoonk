# Signing the words on a student's screen

A country's translator into its sign language (the place's `signing`) is somebody else's program.

- **It runs alone in a sandboxed frame with no origin** ([translator-page.ts](translator-page.ts)), so it can't read the page, a cookie or who's signed in. Never give the frame `allow-same-origin`, and never load its script on a page of ours. Its own rules list the only addresses it reaches.
- **It gets only words of ours,** from the step's or the question's data and never from the screen, where a child writes too. What a teacher wrote may name somebody: the server leaves it out ([find-signing.ts](../../../../../packages/core/src/schools/signing/find-signing.ts)).
- **It's a choice a student makes once,** with the switch in the menu of a lesson, practice or a test, kept with them for any device. Only then is there a button in the header. Nobody else is shown who turned it on, and a school's own download leaves it out.
- **It loads when the switch is turned on, or on the first press in a visit, and stays for that visit.** It's 21 MB, and a browser keeps no files for a frame with no origin.
- **A fraction goes as digits,** a formula's always and one in words ("dois terços") only in mathematics ([written-fractions.ts](written-fractions.ts)). Brazil's signs "um quarto" in words as a bedroom, so it's written as 1/4 only where the question says it's a fraction, and a bedroom stays in words. A top or a bottom of more than one term is in brackets, or it would be another number. The subject is read only for a student who has signing on.

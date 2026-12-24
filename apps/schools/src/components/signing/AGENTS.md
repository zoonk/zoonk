# Signing the words on a student's screen

A country's translator into its sign language (the place's `signing`) is somebody else's program.

- **It runs alone in a sandboxed frame with no origin** ([translator-page.ts](translator-page.ts)), so it can't read the page, a cookie or who's signed in. Never give the frame `allow-same-origin`, and never load its script on a page of ours. Its own rules list the only addresses it reaches.
- **It gets only words of ours,** from the step's or the question's data and never from the screen, where a child writes too. What a teacher wrote may name somebody: the server leaves it out ([find-signing.ts](../../../../../packages/core/src/schools/signing/find-signing.ts)).
- **It loads on the first press and stays for the visit.** It's 21 MB, and a browser keeps no files for a frame with no origin.
- **A formula goes as digits.** Brazil's signs "um quarto" as a bedroom and "1/4" as a fraction.

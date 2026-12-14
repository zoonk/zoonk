# Reading the pictures

Before a PR that changes what a learner sees is ready, an agent that built none of its screens reads the after pictures, and the PR deals with what it finds. You still open every screen yourself: the read doesn't stand in for looking.

1. `pnpm pr:read-sheet` writes `tmp/pr-media/read/READ.md` from the after pictures (`tmp/pr-media/after` by default; name other folders or files, such as Apple or Android renders). It shows each picture whole, as a squint copy for [the scan](../../zoonk-design/references/show-first.md#the-scan) and in original-size tiles, then the alignment numbers measured beside them and each picture's before.
2. Give the sheet to that agent, on a design model ([pick the model](../../../guides/models.md)), with the sketch of any screen the change draws new. It reports its scan answers and its findings.
3. Deal with each finding by what the screen's own before picture shows: the same screen, in the same state, on the same platform. Another platform or another screen showing the same thing doesn't make it the before's, and a screen with no before is new.
   - **The before doesn't show it,** so the change drew it. A scan finding (V1 to V3) [closes only by a redraw](../../zoonk-design/references/show-first.md#the-scan); any other is fixed when it misleads a learner or breaks a named rule.
   - **The before shows it too.** Fix it when the task covers it (the scope the user asked for, more of the same problem, drift); otherwise it goes in the issue that tracks it.
   - **The picture disproves it.** Drop it, with why.
   - **No learner gets that screen,** such as two screens side by side that never share a window or an action shown twice by a preview or a harness. Retake the pair from the real route or drop it, whatever its before shows: a reviewer reads the whole frame as what ships.
4. Retake the screens a fix changed and give the reader only those (`pnpm pr:read-sheet <retaken pictures>`) with its earlier findings: it says whether each is gone and whether anything got worse. When a fix fails that check, question the problem instead of reading a third time.

A merge, or a fix that doesn't change what a pictured screen shows, keeps the pictures and their read.

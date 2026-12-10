# Reading the pictures

Before a PR that changes what a learner sees is ready, an agent that built none of its screens reads the after pictures, and the PR deals with what it finds. You still open every screen yourself: the read doesn't stand in for looking.

1. `pnpm pr:read-sheet` writes `tmp/pr-media/read/READ.md` from the after pictures (`tmp/pr-media/after` by default; name other folders or files, such as Apple or Android renders). It shows each picture whole, as a squint copy for [the scan](../../zoonk-design/references/show-first.md#the-scan) and in original-size tiles, then the alignment numbers measured beside them and each picture's before.
2. Give the sheet to that agent, on a design model ([pick the model](../../../guides/models.md)), with the sketch of any screen the change draws new. It reports its scan answers and its findings.
3. Deal with each finding. Fix one the before picture doesn't show that misleads a learner or breaks a named rule; a scan finding (V1 to V3) on what the change drew is fixed, never explained away. File one main already shows in the issue that tracks it, and drop one the picture disproves, with why. One you judge should ship as it is goes under **Judgment calls**.
4. Retake the screens a fix changed and give the reader only those (`pnpm pr:read-sheet <retaken pictures>`) with its earlier findings: it says whether each is gone and whether anything got worse. When a fix fails that check, question the problem instead of reading a third time.

A merge, or a fix that doesn't change what a pictured screen shows, keeps the pictures and their read.

# Missions

What a learner is asked to do beyond the next lesson: the onboarding missions a new learner explores the app with, then three daily missions. Their colors: [color](color.md).

## Onboarding missions

- **Six missions, one per part of the app**, each a few steps a learner does on purpose and core already records: First steps, Study tools, Practice (facing the Trickster counts, win or lose), Courses, Languages and Exams. The catalog lives in core (`onboarding-missions/catalog.ts`); a page view, a permission, a sign-up or a purchase is never a step.
- **Only a learner's first study goal starts them** (guests included). Someone who had a goal before keeps daily missions. A step is done once the learner did it, never on a GET, and a done step never comes off, even when what earned it is deleted. Only the learner's own acts count: an About-you answer read from their goals (`origin = noticed`), a skipped question (a skip sends no answer, never a default such as "Something else") and a change the system made to their plan (a relearn, a notice) never do. A mission finished once stays finished, whatever steps apply later (an essay a new exam brings), so it never plays twice.
- **They never expire.** A mission or a step can be skipped and brought back while they last. Once every mission is done or skipped they end, and the daily three start the learner's next local day, so a day never changes its missions halfway; until then Today has no daily missions.
- **Where they show:** Today's Missions row keeps its name, ring and place; its second line names the next step and its count is the current mission's. The sheet's mission bar fills from its start, one segment per step. The sheet opens on the current mission, its steps under it with the next one tinted; the other missions are one row each with a count. "Skip this mission" sits at the open mission's foot; "Skip a step" and "Skip all" live in the sheet's ⋯ menu, never on its first view: "Skip a step" puts a Skip beside each open step, and "Skip all" asks first, since it ends them. A skipped mission comes back whole from its foot and a step skipped alone from its own row, both with "Bring back"; each stays listed, dimmed. A step that can't be done now is muted and says why in a few words, the same on every platform (`blockedBy`: "With an account", "Start a course first" / "Start a language first" / "Start an exam first" by its mission, or "After a few lessons").
- **What leads:** `next` is the first open step the learner can do now, First steps then the current goal's own mission; each open step carries where it opens (`opens`), checked again by the write it leads to.

## Your page

- **A row of its own over Missions, never one of the missions:** it's offered to every account from its first finished lesson, whatever happened to their missions. It uses their row, bar and steps (`MissionSheetRow`, `mission-step-parts`), with the person's own photo in the ring, or a person's mark without one. Both rows' ring is the size of the icons beside it, so every row of Today's list starts its words on one line.
- **Its steps read what's on the page now** (a job or a school, the line, a photo of theirs, published), so one taken off opens again. Someone who isn't an adult yet has no "Publish". It ends for good once every step is there together, or with Skip, in the write that did it (`settlePageMission`), and nothing on the page brings it back.

## Finishing one

- **A step done is a small mark:** its row's check and one more arc on Today's ring. No screen, no sound.
- **A whole mission done gets the moment:** one screen on a lesson end's stage, the mission's ring closed in violet with the buddy inside it, the mission's name, "Mission done", the next mission as one row, and Continue. It plays the lesson end's `mission` sound and its two light taps, once.
- **Only right after the press that finished it, never on load.** Every write that can finish one answers with `onboardingMissions`, naming it in `finished` (core's `withOnboardingMissions` or `trackFinishedMissions` collects every settlement the write ran); a read, a retry and another device get it empty, so the moment plays once. A step done later by a run, such as a typed mind map that its run links, shows done on the next read with no moment. After a task it's one screen of the task's end story; after "See plan" it comes before the plan. After the sixth mission the row says "Daily missions start tomorrow." for the rest of that day (Today's `dailyMissionsTomorrow`). On the web a task's story places the moment after the task's own screens, the week, a level and Energy, and before milestones; a mock, a test-out and other results with a story show it there; a test with a plain result plays it on that result's way on (`useHeldMissions`); every other act plays it in place of its screen, then goes where the press was going (`MissionDoneProvider`, `useHearMissions`). The buddy's chat says it in its own line.

## Daily missions

- Three a day, picked from the goal's path when the day's record is saved: one row (`MissionsRow`: the ring and "1 of 3"), its sheet listing the three. No mission pays Brain Power.

# Missions

What a learner is asked to do beyond the next lesson: the onboarding missions a new learner explores the app with, then three daily missions. Their colors: [color](color.md).

## Onboarding missions

- **Six missions, one per part of the app**, each a few steps a learner does on purpose and core already records: First steps (set a goal, personalize, finish a lesson, see your plan), Study tools (ask the buddy, a quick explanation, a mind map, save a lesson, add your material, change the plan), Practice (practice, review, revisit mistakes, face the Trickster, win or lose), Courses (start a course, check your level, a chapter test), Languages (start a language, a conversation, pronunciation, the level test) and Exams (prepare for an exam, choose a focus, a mock, an essay when the exam has writing). The catalog lives in core (`onboarding-missions/catalog.ts`); a page view, a permission, a sign-up or a purchase is never a step.
- **Only a learner's first study goal starts them** (guests included). Someone who had a goal before keeps daily missions. A step is done once the learner did it, never on a GET, and a done step never comes off, even when what earned it is deleted.
- **They never expire.** A mission or a step can be skipped and brought back while they last. Once every mission is done or skipped they end, and the daily three start the learner's next local day, so a day never changes its missions halfway; until then Today has no daily missions.
- **Where they show:** Today's Missions row keeps its name, ring and place; its second line names the next step and its count is the current mission's. The sheet opens on the current mission, its steps under it with the next one tinted; the other missions are one row each with a count. "Skip this mission" sits at the open mission's foot; "Skip a step" and "Skip all" live in the sheet's ⋯ menu, never on its first view. A step that can't be done now is muted and says why in a few words (`blockedBy`: an account, a goal of its kind, or not yet). A skipped one stays listed, dimmed.
- **What leads:** `next` is the first open step the learner can do now, First steps then the current goal's own mission; each open step carries where it opens (`opens`), checked again by the write it leads to.

## Finishing one

- **A step done is a small mark:** its row's check and one more arc on Today's ring. No screen, no sound.
- **A whole mission done gets the moment:** one screen on a lesson end's stage, the mission's ring closed in violet with the buddy inside it, the mission's name, "Mission done", the next mission as one row, and Continue. It plays the lesson end's `mission` sound and its two light taps, once.
- **Only right after the press that finished it, never on load.** Every write that can finish one answers with `onboardingMissions`, naming it in `finished` (core's `withOnboardingMissions` or `trackFinishedMissions` collects every settlement the write ran); a read, a retry and another device get it empty, so the moment plays once. A step done later by a run, such as a typed mind map that its run links, shows done on the next read with no moment. After a task it's one screen of the task's end story; after "See plan" it comes before the plan. After the sixth mission the row says daily missions start tomorrow.

## Daily missions

- Three a day, picked from the goal's path when the day's record is saved: one row (`MissionsRow`: the ring and "1 of 3"), its sheet listing the three. No mission pays Brain Power.

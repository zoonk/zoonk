import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { appSources } from "./app-sources.mts";
import { REQUEST_STATES } from "./request-owner-exemptions.mts";
import { looseRoutesIn, screenFailuresIn, sitesIn } from "./request-owners.mts";

/**
 * Every view that cancels or leaves work as it disappears, and why that disappearance is the right
 * end for it (the rule in `apps/apple/AGENTS.md`, "Requests outlive a layout change"). A view a
 * `PaneSplit`, a `PaneBeside` pane or a size-class switch draws again disappears on a resize while
 * its screen stays, so it must not end a request; the screen that holds the split owns it. A new
 * site fails until it's listed here with its reason, and a listed site that's gone fails too.
 */
const OWNERS: Record<string, string> = {
  "DesignSystem/Characters/CharacterActor.swift: cueTask":
    "An animation cue the character plays, not a request.",
  "Enter/EnterScreen.swift: flow":
    "The way in, a stack of its own with no split: whoever closes it is signed in to nothing.",
  "Family/Answers.swift: recorder":
    "a voice nobody stopped is thrown away with the message it answered; one that's on its way goes on",
  "Family/AwayScreens.swift: change":
    "the page's own, which has no split; OneChange still tells the school what was sent",
  "Family/ChildScreen.swift: takingBack":
    "a child's doors, the one block of their page or of a one-child family's Today; OneChange still saves what was sent",
  "Family/ChildSheets.swift: writing":
    "a sheet the router presents; TalkWriting still sends what was sent",
  "Family/DetailsScreen.swift: choosing, knowing, pickingUp, reaching":
    "the page's own, one for each part; OneChange still saves what was sent",
  "Family/DetailsSheets.swift: asking":
    "a sheet the router presents; OneChange still saves what was sent",
  "Family/DetailsSheets.swift: change":
    "a sheet the router presents; OneChange still saves what was sent",
  "Family/DetailsSheets.swift: telling":
    "a sheet the router presents; OneChange still saves what was sent",
  "Family/FamilyQuestions.swift: answers":
    "Today holds a family's answers above its rows; AnswerFlow and OneChange still send what was pressed, and a late one opens nothing",
  "Family/LinkedMessageScreen.swift: message.flow, message.stopping":
    "held by the window's LinkedMessage, which a layout change keeps",
  "Family/ReportCardScreen.swift: reading":
    "a paper nobody waits for anymore, which the next visit reads again",
  "Features/Account/AccountDeletionView.swift: request":
    "A page of the account sheet's stack, as the profile is; the session store finishes a deletion it leaves.",
  "Features/Account/AccountSheet.swift: signingOut":
    "The account sheet, which holds the PaneBeside its settings list is in.",
  "Features/Account/EmailLoginView.swift: codeEntry, request":
    "A page of the account sheet's stack, as the profile is; the session store finishes a sign-in it leaves.",
  "Features/Account/LoginView.swift: signingIn":
    "A page of the account sheet's stack, or its root; the session store finishes a sign-in it leaves.",
  "Features/Account/PasskeyOfferView.swift: creating":
    "Signing up's last step, the account sheet's root: only Skip and a new passkey leave it, and the store still saves a passkey the device made.",
  "Features/Account/PasskeysSection.swift: visit.changes":
    "Attached to the profile (passkeysVisit), a page of the account sheet's stack, above the rows; the store finishes a change it leaves.",
  "Features/Account/ProfileEditorView.swift: saving":
    "The profile, a page of the account sheet's stack, which keeps its identity beside the list or alone.",
  "Features/Activities/Play/PlayBlock.swift: finishing, set":
    "A block's set holds its split inside the stage; closing it ends the microphone, the sound and the finish still out.",
  "Features/Activities/Play/PlayPractice.swift: set":
    "A lesson's set holds its split inside the stage; leaving it ends the microphone and the sound.",
  "Features/Brands/BrandScreen.swift: ask, people.next":
    "The brand page holds both above the split.",
  "Features/Brands/FollowButton.swift: visit":
    "A page's visit for follows (followVisit), attached to Brands and a brand's page above their layouts; the store finishes a follow.",
  "Features/Brands/JobPlanStart.swift: start":
    "Starting the plan for a job (jobPlanStart), attached to its page and the goal that names it, none with a split.",
  "Features/Brands/Lesson/CompanyLessonScreen.swift: play":
    "A company's lesson, whose player holds its split; leaving sends the company the last screens reached.",
  "Features/Brands/ProductScreen.swift: people.next":
    "The product screen keeps its list request above the split.",
  "Features/Buddy/BuddyScreen.swift: deletion, saving":
    "Buddy holds the split. Changing panes leaves the page in place, and leaving it ends both dialogs.",
  "Features/Certificates/CertificateScreen.swift: nameSave, printing":
    "A certificate's page has no split.",
  "Features/Collection/CollectionScreen.swift: opening, wearing":
    "The collection page has no split; a page pushed over the buddy goes away only when left.",
  "Features/Country/CountryPickerSheet.swift: request":
    "The country sheet itself: closing it is leaving, and the pick saves anyway.",
  "Features/Courses/CatalogStartActions.swift: goalSwitch":
    "Learn and the catalog pages hold the switch above the goal or pane it replaces.",
  "Features/Essay/EssayScreen.swift: closing, finishing":
    "A written task's screen has no split; closing it is leaving the task.",
  "Features/Essay/WritingAnswerScreen.swift: rewriting":
    "A past answer's screen has no split; leaving it drops a rewrite that hasn't opened.",
  "Features/Essay/WritingStartView.swift: asking":
    "The written question's wait has no split; closing it ends following the run, which goes on.",
  "Features/Exam/ExamScreen.swift: dateChange, resultSave":
    "The exam page, which holds its PaneSplit.",
  "Features/Exam/WrittenProjection.swift: writing":
    "Write's own button, in a bottom bar or a sheet's footer, outside any split.",
  "Features/Explain/ExplainScreen.swift: retryRequest":
    "A quick explanation's outline, a task with no split.",
  "Features/FocusTest/FocusTestCheckpoint.swift: proposalSave":
    "The focus test's checkpoint, a task with no split; the decision saves anyway.",
  "Features/FocusTest/FocusTestFlow.swift: tasks": "The focus test has no split.",
  "Features/GoalContent/ChapterScreen.swift: changingLessons, practicing":
    "The chapter page, which holds its PaneSplit.",
  "Features/GoalContent/LanguageUnitScreen.swift: changingLessons, practicing":
    "The unit page, which holds its PaneSplit.",
  "Features/GoalContent/SubjectScreen.swift: cadenceChange, restoring":
    "The subject page, which holds its PaneSplit; the notice and the writing cadence drawn in a pane only borrow them.",
  "Features/Home/LearnGoalView.swift: examChoice, examOver, focusTestDismissal, rebuildRetry, tapTask, undoSkip, uploadDismissal":
    "An active goal's Learn, which holds its PaneBeside: the notices and their requests sit in its panes.",
  "Features/Home/LearnGoalView.swift: uploadComposer":
    "The same page, whose files on their way keep going under a lesson opened from it.",
  "Features/Home/LearnScreen.swift: composer":
    "Learn with no goal, which holds its PaneBeside, above the goal box's pane and rows.",
  "Features/Home/LearnScreen.swift: goalSwitch, resuming": "A paused goal's Learn has no split.",
  "Features/Home/StudySkipOptions.swift: action":
    "A task's toolbar, above its panes or holding no split; the store finishes a submitted skip.",
  "Features/MindMaps/LinkedMindMapScreen.swift: maker":
    "A linked map's page, a task with no split; closing it is leaving the map.",
  "Features/MindMaps/LinkedMindMapScreen.swift: saving":
    "A linked map's toolbar, outside its page, which has no split.",
  "Features/MindMaps/MindMapMaker.swift: maker":
    "The New map sheet, which the router presents above any pane: closing it is leaving.",
  "Features/MindMaps/MindMapsScreen.swift: maker":
    "The Mind maps page, which holds its PaneBeside, above the box drawn in its list.",
  "Features/MindMaps/OwnMindMapScreen.swift: deleting, maker, sharing, stopping":
    "A learner's map, a task with no split; closing it is leaving the map.",
  "Features/Missions/OnboardingMissionsRow.swift: request":
    "The missions sheet, presented over Learn; closing it ends its skips' outcome, and the write itself still saves.",
  "Features/Mock/MockChooserScreen.swift: starting": "The mock chooser, which holds its PaneSplit.",
  "Features/Mock/MockResultView.swift: export":
    "The mock report holds the export above its steps and split until the report closes.",
  "Features/Mock/MockScreen.swift: closing":
    "The learner's own close of the mock, held above its panes.",
  "Features/Onboarding/ChoicesSheet.swift: request":
    "A fact's choices sheet itself: closing it is leaving, and the pick saves anyway.",
  "Features/Onboarding/CourseStartScreen.swift: startTask": "A course's start has no split.",
  "Features/Onboarding/GoalSetupScreen.swift: flow, startingOver":
    "GoalSteps owns the pending dismissal and restart above the step screens that can relayout.",
  "Features/Onboarding/GoalStartScreen.swift: answering, composer, sending, visit.ownMaterial":
    "The start flow has no split.",
  "Features/Onboarding/GoalStartScreen.swift: creation":
    "The draft's visit (DraftCreation): leaving it is the end its create waits for.",
  "Features/Onboarding/PlacementStep.swift: tasks":
    "Placement is the onboarding aside's PaneBeside content, which keeps its identity.",
  "Features/Onboarding/PlanRevealParts.swift: revealStart":
    "Learn or Full plan itself, above its states: the reveal's start ends the reveal, which swaps it for the tab's own page before the step opens.",
  "Features/Onboarding/PlanStep.swift: starting":
    "The plan reveal, which holds its onboarding pane column; Start's request is its own.",
  "Features/Onboarding/UnderstoodView.swift: saving":
    "Leaving the draft's buddy question ends its retry and continuation. The store finishes the write.",
  "Features/People/OwnPageScreen.swift: reading, request, review, switches":
    "The page above its split follows the import and shows the result of a save, a switch or a review request. LearnerSaves finishes the writes.",
  "Features/People/PageEditor.swift: request":
    "The edit form in its own sheet. LearnerSaves finishes its edits.",
  "Features/People/PageEditor.swift: request #2":
    "The photo sheet. LearnerSaves finishes a change to the photo.",
  "Features/People/PageEditor.swift: request #3":
    "The CV sheet starts the import. The page follows it after the sheet closes.",
  "Features/People/PageMissionRow.swift: request":
    "The checklist sheet above Learn's panes. LearnerSaves finishes skipping the checklist.",
  "Features/People/PagePublication.swift: request":
    "The publication sheet above the page's split. LearnerSaves finishes the change.",
  "Features/People/PersonScreen.swift: blocking, following":
    "The visitor's page holds both actions above its split. LearnerSaves finishes them.",
  "Features/People/PersonScreen.swift: request":
    "The destination for a missing or blocked page has no split. LearnerSaves finishes unblocking.",
  "Features/People/PersonScreen.swift: request #2":
    "The privacy list keeps its identity in Settings. LearnerSaves finishes unblocking.",
  "Features/People/PersonScreen.swift: request #3":
    "The report sheet above the page, which closes on a successful send.",
  "Features/PlacementTest/LevelTestFlow.swift: tasks, undoRequest": "The level test has no split.",
  "Features/PlacementTest/PlacementTestFlow.swift: tasks, undoRequest":
    "The test taken from the plan has no split.",
  "Features/PlanLink/PlanLinkScreen.swift: startTask": "A shared plan's page has no split.",
  "Features/Player/Steps/HearYourself.swift: recorder":
    "A line said again: leaving its screen or redrawing it drops the unfinished recording, and the store keeps the last take.",
  "Features/Player/Views/LessonEndViews.swift: offerDismissal":
    "The lesson's end, which holds its PaneSplit; a task over it keeps the offer's answer.",
  "Features/Player/Views/LessonEndViews.swift: seeing":
    "The lesson's end: a task opened over it ends See plan, so its answer opens nothing over that task.",
  "Features/Player/Views/LessonEndViews.swift: starting":
    "The guest gate, shown in the lesson's place, not in a split.",
  "Features/Player/Views/LessonPlayerScreen.swift: waits":
    "The learner's lesson, around the shared screen, above its stage's split.",
  "Features/Player/Views/LessonPlayerView.swift: retries, soundSave, store":
    "The lesson's screen, above its stage's split.",
  "Features/Player/Views/LessonSpokenWordsView.swift: playback":
    "The comparison ends when the spoken verdict leaves the screen.",
  "Features/Player/Views/SpeakPractice.swift: recorder":
    "The lesson player presents the recording step above the stage split, keyed by step. Leaving that step ends capture.",
  "Features/Player/Views/TakePlayback.swift: playback":
    "A take's own sound. It ends as the take leaves the screen; the store keeps the take.",
  "Features/Practice/Challenge/ChallengeScreen.swift: action":
    "The challenge's action, owned above its layout.",
  "Features/Practice/Mistakes/MistakePracticeScreen.swift: again":
    "Mistake practice is a task with no split; closing it is leaving the run.",
  "Features/Practice/Mistakes/MistakesScreen.swift: lesson, more, moreFixed":
    "The notebook owns lesson navigation and each list's next page above both lists and their panes.",
  "Features/Reminders/RemindersView.swift: emailSave, newsletterSave, pushSetup, timeSave":
    "Reminders, a page of the account sheet's stack, which keeps its identity beside the list or alone.",
  "Features/Saving/SaveControls.swift: visit":
    "A screen's save visit (lessonSaveVisit, mindMapSaveVisit), attached where each screen holds its split or has none; the write itself goes on in Saves.",
  "Features/Search/SearchScreen.swift: continuing, goalSwitch":
    "Search, which holds its PaneSplit.",
  "Features/Session/SessionScreen.swift: playback": "The session's screen, which has no split.",
  "Features/Session/Story/Story.swift: keepingGoing, reminding, wearing":
    "The story owns its screens' choices (glasses, the reminder, the next level) above the beat's layout.",
  "Features/Session/UpNextScreen.swift: moving, starting, undoSkip":
    "Up next owns its actions and a skip's Undo above the split NextStopWait draws.",
  "Features/Settings/AboutYouView.swift: changes, removal":
    "About you, a page of the account sheet's stack, which owns deletions above the rows that disappear.",
  "Features/Settings/AboutYouView.swift: saving":
    "An About you question, a page of the account sheet's stack, which keeps its identity beside the list or alone.",
  "Features/Settings/PreferencesView.swift: buddySave, homeSave, soundsSave":
    "Preferences, a page of the account sheet's stack, which keeps its identity beside the list or alone.",
  "Features/Settings/PrivacyView.swift: saving":
    "Privacy, a page of the account sheet's stack, which keeps its identity beside the list or alone.",
  "Features/Settings/SharedCompanies.swift: stopping":
    "Privacy's companies, on the same page; the store finishes a stop.",
  "Features/SkillTest/SkillTestEnd.swift: showing":
    "The result holds the request to show a skill. Leaving it ends the jump to the page, while the learner’s edit still saves.",
  "Features/SkillTest/SkillTestRun.swift: request, saving":
    "The sitting owns answers and drafts above every question and split. Leaving it drops the responses, while LearnerSaves finishes the writes.",
  "Features/SkillTest/SkillTestScreen.swift: starting":
    "The offer owns the start. A reply after leaving it cannot open a sitting.",
  "Features/SkillTest/SkillTestTalk.swift: call, connecting":
    "Leaving the spoken part ends its connection and the use of the microphone, including a connection still starting.",
  "Features/Stages/AdjustPlanSheet.swift: audience, editor, scriptSave":
    "The Adjust plan sheet, presented above the Plan's split.",
  "Features/Stages/ExamDateSheet.swift: editor":
    "The exam date's own sheet, presented above the Plan's split or Adjust plan: closing it is leaving.",
  "Features/Stages/GoalOptionsToolbar.swift: changes":
    "The Plan's options, applied above its split.",
  "Features/Stages/GoalOptionsToolbar.swift: saving": "The Plan's bar, outside its split.",
  "Features/Stages/LanguageVariety.swift: request":
    "The language's sheet itself: closing it is leaving, and the pick saves anyway.",
  "Features/Stages/PlanBasesView.swift: saving":
    "In the Adjust plan sheet, presented above the Plan's split.",
  "Features/Stages/PlanFocusSheet.swift: editor":
    "Where to focus's own sheet, presented above Adjust plan: closing it is leaving.",
  "Features/Stages/StagesScreen.swift: addBack.request, alphabetSkip, decisions, rebuildRetry, slotAnswer?.editor, slotChecks, testedOutUndo":
    "The Plan, which holds its PaneSplit.",
  "Features/Tutor/TutorThreadView.swift: decisions":
    "The conversation holds what its cards' answers are waiting for above its lazy turns.",
  "Features/Tutor/TutorTurnView.swift: blockOpen":
    "The answer owns its link. Its disappearance cancels it, including on resize; another tap is the accepted cost.",
  "Features/Voice/Audio/VoiceAnswerRecorder.swift: grading, recorder":
    "The level test's recorder, which has no split.",
  "Features/Voice/Conversation/CallPreview.swift: visit":
    "Above the split ConversationIntro draws.",
  "Features/Voice/Conversation/ConversationScreen.swift: call, connecting, restarting":
    "The live call, above the split ConversationLiveView draws.",
  "Features/Voice/Pronunciation/PronunciationScreen.swift: recorder":
    "A pronunciation round's recording; the round view has no split.",
  "Features/Voice/Speaking/SpeakingCallsScreen.swift: more": "Your calls, a page with no split.",
  "Lesson/SchoolLessonEnd.swift: opening":
    "A school lesson's end, which has no split: whoever leaves it isn't taken to the next lesson.",
  "Messages/TalkScreen.swift: flow":
    "the talk's own page; AnswerFlow still sends the answer, and a late one opens nothing",
  "Messages/TalkScreen.swift: writing":
    "the talk's own page; TalkWriting still sends what was sent",
  "Messages/TheirFiles.swift: opening":
    "a paper nobody waits for anymore, which the next tap reads again",
  "Navigation/MakeRoomSheet.swift: request": "A sheet the router presents.",
  "Navigation/ShellToolbar.swift: goalRequest":
    "The tab's own page, above the bar items a resize draws again.",
  "Student/AskToTalkScreen.swift: asking":
    "Asking for a person, a task with no split. The ask itself always goes on.",
  "Student/Buddy/OwnBuddy.swift: saving":
    "The buddy's sheet, which the router presents: closing it is leaving, and the pick saves anyway.",
  "Student/CatchUpScreen.swift: opener":
    "What a student missed, a page with no split, above the rows that leave as they're scrolled.",
  "Student/Language/LanguageTasks.swift: change":
    "Words of a language, a task with no split; the answer itself still goes.",
  "Student/Language/LanguageTasks.swift: change #2":
    "The check of where a student starts, a task with no split; the answer itself still goes.",
  "Student/Reading/ReadAloudScreen.swift: reading":
    "A text read aloud, a task with no split: nobody is heard once it's closed or covered.",
  "Student/SubjectScreen.swift: certificate, languageChange, opener":
    "One of a student's subjects, a page with no split, above the rows that leave as they're scrolled.",
  "Student/SubjectScreen.swift: opener":
    "A topic's lessons, a page with no split, above the rows that leave as they're scrolled.",
  "Student/SubjectScreen.swift: opener #2":
    "What a student handed in, a page with no split, above the rows that leave as they're scrolled.",
  "Student/Tests/OwnTestScreen.swift: starting":
    "A test before it starts, a task with no split; the start itself goes on.",
  "Student/Work/OwnWorkScreen.swift: flow, recorder":
    "Something to hand in, a page with no split: its recording ends, and what's written is saved.",
  "Student/Work/WorkFiles.swift: opening":
    "A document's tile, whose only request is the copy it's about to show: another tap asks again.",
  "Teacher/Classes/ClassScreen.swift: dependencies.today.questions":
    "The page shows the end of a class over its split, so only leaving it ends the visit, and the answer itself still goes.",
  "Teacher/Classes/LanguageWeek.swift: change":
    "The class's page shows how its minutes were saved, so only leaving it ends that word.",
  "Teacher/Classes/LanguageWeek.swift: change #2":
    "The student's page shows how taking a move back went, so only leaving it ends that word.",
  "Teacher/Classes/QuickNote.swift: change":
    "The note's sheet, over any pane: closing it is leaving, and the note itself still saves.",
  "Teacher/Classes/QuickNote.swift: notes.removing":
    "A class's or a student's page, with no split: the undo itself still goes on.",
  "Teacher/Paths/ChangePathSheet.swift: change":
    "a sheet its page presents from above its list; OneChange still saves what was sent",
  "Teacher/Paths/EditPathSheet.swift: finding":
    "a sheet its page presents from above its list, and what was being looked for is for that sheet alone",
  "Teacher/Paths/PathsScreen.swift: giving, making":
    "the page's own, which has no split; OneChange still gives and asks for what was sent",
  "Teacher/Writing/MeetingsScreen.swift: cancelling":
    "The meetings' page, with no split: a time that was taken out stays out.",
  "Teacher/Writing/MeetingsScreen.swift: offering":
    "The sheet that offers times, over any pane: closing it is leaving, and the times still save.",
  "Teacher/Writing/NewMessageScreen.swift: sending":
    "Writing a message, a task with no split: a message that's on its way still leaves.",
  "Teacher/Writing/SentMessageScreen.swift: taking":
    "A sent message's page, with no split: taking it back still goes on.",
  "Today/StudentDay.swift: languageChange, opener":
    "A student's Today, which has no split, above the rows that leave as they're scrolled.",
  "Today/TeacherDay.swift: dependencies.today.questions":
    "The list of what waits opens the questions in sheets over it, so only leaving it ends their word.",
  "Today/TodayScreen.swift: dependencies.today.questions":
    "Today holds the questions above its covers, which a resize draws again, so only leaving it ends their word.",
};

/**
 * Every `Task {}` nobody keeps (not assigned, so nothing can cancel it) that routes or dismisses
 * after an `await`, and why routing then is right: the screen that started it may be gone by the time it
 * lands, and what it opens covers wherever the learner went. Keep the task in an owner that ends it
 * as the screen closes instead (`apps/apple/AGENTS.md`, "Requests outlive a layout change").
 */
const LOOSE_ROUTES: Record<string, string> = {
  "App/ZoonkApp.swift: router.openStudyReminder":
    "A study reminder the learner tapped, opened from the app's root, which never leaves; the router stays put once the learner went somewhere else.",
};

function sites(): string[] {
  return appSources()
    .flatMap(({ file, source }) => sitesIn(source, file))
    .toSorted();
}

function looseRoutes(): string[] {
  return appSources()
    .flatMap(({ file, source }) => looseRoutesIn(source, file))
    .toSorted();
}

describe("what a view ends as it disappears", () => {
  it("says why that disappearance is its owner's", () => {
    const found = sites();

    assert.deepEqual(
      found.filter((site) => !(site in OWNERS)),
      [],
      "A view ends work in onVisitEnd or onDisappear: list it in OWNERS with why that's the end of that work, or move the work to the screen that holds the split. A page a task can cover uses onVisitEnd, since it never disappears under one",
    );

    assert.deepEqual(
      Object.keys(OWNERS).filter((site) => !found.includes(site)),
      [],
      "A listed site is gone: remove it from OWNERS",
    );
  });
});

describe("what a task nobody keeps opens after it waits", () => {
  it("says why routing then is right", () => {
    const found = looseRoutes();

    assert.deepEqual(
      found.filter((site) => !(site in LOOSE_ROUTES)),
      [],
      "A Task nobody keeps routes after an await: keep it in an owner that ends it as its screen closes, or list it in LOOSE_ROUTES with why routing then is right",
    );

    assert.deepEqual(
      Object.keys(LOOSE_ROUTES).filter((site) => !found.includes(site)),
      [],
      "A listed site is gone: remove it from LOOSE_ROUTES",
    );
  });
});

describe(looseRoutesIn, () => {
  it("reads a router call after the task's await", () => {
    const source = `
      func pick() {
        Task {
          if await save() { router.showRoot(of: .today) }
        }
      }
    `;

    assert.deepEqual(looseRoutesIn(source, "Card.swift"), ["Card.swift: router.showRoot"]);
  });

  it("reads a dismiss after the task's await, which may close what the learner opened since", () => {
    const source = `
      func save() {
        Task {
          if await write() { dismiss() }
        }
      }
    `;

    assert.deepEqual(looseRoutesIn(source, "Sheet.swift"), ["Sheet.swift: dismiss"]);
  });

  it("leaves a kept task, and a call before the await, to the owners list", () => {
    const source = `
      func pick() {
        task = Task {
          if await save() { router.showRoot(of: .today) }
        }
        Task {
          router.open(.today)
          await save()
        }
      }
    `;

    assert.deepEqual(looseRoutesIn(source, "Card.swift"), []);
  });
});

describe(sitesIn, () => {
  it("counts a second site in a file that already has one", () => {
    const source = `
      struct Sheet: View {
        var body: some View { Text("a").onDisappear { start.cancel() } }
      }
      struct Card: View {
        var body: some View { Text("b").onDisappear { start.cancel() } }
      }
    `;

    assert.deepEqual(sitesIn(source, "Card.swift"), ["Card.swift: start", "Card.swift: start #2"]);
  });

  it("reads a page's onVisitEnd", () => {
    const source = `
      struct Page: View {
        var body: some View { Text("a").onVisitEnd { start.leave() } }
      }
    `;

    assert.deepEqual(sitesIn(source, "Page.swift"), ["Page.swift: start"]);
  });

  it("reads a cancellation passed as onDisappear's perform", () => {
    const source = `
      struct Card: View {
        var body: some View { Text("b").onDisappear(perform: start.cancel) }
      }
    `;

    assert.deepEqual(sitesIn(source, "Card.swift"), ["Card.swift: start"]);
  });
});

describe("request outcomes have an owner", () => {
  it("rejects screen failure state beside a raw task, even at a listed disappearance", () => {
    const files = appSources();

    assert.deepEqual(
      files
        .flatMap(({ file, source }) => screenFailuresIn(source, file))
        .filter((site) => !(site in REQUEST_STATES)),
      [],
      "Keep the request and its outcome in VisitRequest or a feature owner, never separate @State beside Task",
    );
  });

  it("keeps only exemptions the source still needs", async () => {
    const files = appSources();

    const found = new Set(files.flatMap(({ file, source }) => screenFailuresIn(source, file)));

    assert.deepEqual(
      Object.keys(REQUEST_STATES).filter((site) => !found.has(site)),
      [],
    );
  });

  it("finds a failure a task nobody keeps writes, from a refusal or a save's result", () => {
    for (const work of [
      "if case .failed = await write() { failed = true }",
      "failed = !(await save())",
    ]) {
      const source = `struct Card: View {
        @State private var failed = false
        func apply() { failed = false; Task { ${work} } }
      }`;

      assert.deepEqual(screenFailuresIn(source, "Card.swift"), ["Card.swift: Card"], work);
    }
  });

  it("checks each view separately and accepts owned outcomes", () => {
    assert.deepEqual(
      screenFailuresIn(
        `struct Card: View {
      @State private var failed = false
      @State private var saving: Task<Void, Never>?
      func save() { saving = Task { if case .failed = await write() { failed = true } } }
    }`,
        "Card.swift",
      ),
      ["Card.swift: Card"],
    );

    assert.deepEqual(
      screenFailuresIn(
        `struct Card: View {
      @State private var saving = VisitRequest<Bool>()
    }
    struct Other: View { @State private var failed = false }`,
        "Card.swift",
      ),
      [],
    );
  });
});

export const REQUEST_STATES: Record<string, string> = {
  "Features/FocusTest/FocusTestFlow.swift: FocusTestFlow":
    "The test's task owns its writes in ScreenTasks, which it ends as it closes; closing discards the failure.",
  "Features/Onboarding/CourseStartScreen.swift: CourseStartScreen":
    "A newly presented course-start task owns the level and submission error. No split rebuilds it; success replaces its form with goal setup and closing the task discards it.",
  "Features/Onboarding/GenerationWait.swift: GenerationFollower":
    "How the run being waited for ended, until it restarts or the wait closes.",
  "Features/Onboarding/GoalStartScreen.swift: DraftView":
    "The start task owns a draft's failed read, until it's read again or the task closes.",
  "Features/Onboarding/GoalStartScreen.swift: GoalStartFlow":
    "The submission error returns from the draft to the entry with the learner's words. A new send clears it, late replies check cancellation, and closing the whole start task discards the flow; internal Back is not a new submission.",
  "Features/Onboarding/UnderstoodView.swift: InstrumentOutcome":
    "A step of the start task: closing the task or going on discards it, and no tab keeps it.",
  "Features/Onboarding/UnderstoodView.swift: RowEditor":
    "A lazy row of the start task's card, which scrolling takes off screen while its save goes on; closing the editor or the task discards it.",
  "Features/Onboarding/UnderstoodView.swift: UnderstoodRowView":
    "A lazy row of the start task's card, which scrolling takes off screen while its save goes on; closing the task discards it.",
  "Features/PlacementTest/LevelTestFlow.swift: LevelTestFlow":
    "The test's task owns its writes in ScreenTasks, which it ends as it closes; closing discards the failure.",
  "Features/PlanLink/PlanLinkScreen.swift: PlanLinkScreen":
    "A newly presented shared-plan task owns the minutes and submission error. No split rebuilds it; success replaces the form with goal setup or closes the task for Plan, and closing discards it.",
  "Features/Player/Views/SketchPractice.swift: ReopenSketch":
    "The reopened practice owns the submitted drawing and its retry until review replaces it or the lesson closes. It sits above the stage split.",
  "Features/Player/Views/SketchPractice.swift: SketchPhotoButton":
    "The photo picker belongs to this sketch exercise. Removing the picker on submission or leaving the exercise discards its upload alert.",
  "Features/Player/Views/TakePlayback.swift: TakePlayback":
    "Playback stops when the recording leaves the screen. Trying again or discarding that take clears its playback error.",
  "Features/Practice/Challenge/ChallengeScreen.swift: ChallengeScreen":
    "The challenge task owns its action above PracticeTaskLayout. Starts dismiss it before navigating, and closing discards its start/move problems; the split's children never cancel the action.",
  "Features/Settings/DataExportRow.swift: DataExportRow":
    "A lazy row of the account sheet, which scrolling takes off screen while its file is prepared; closing the sheet discards it.",
  "Features/Voice/Audio/VoiceAnswerRecorder.swift: VoiceAnswerRecorder":
    "Issue is the recording's state, including no speech and the allowance decision, kept with the recorder until another recording or its owning question closes; it is not a separate screen request notice.",
  "Features/Voice/Conversation/ConversationScreen.swift: LiveCallRun":
    "The call's task keeps a result that didn't save with its Try again, until it saves or the task closes.",
};

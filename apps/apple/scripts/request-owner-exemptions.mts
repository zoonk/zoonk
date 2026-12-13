export const REQUEST_STATES: Record<string, string> = {
  "Features/Activities/Code/CodeRunnerActivity.swift: CodeRunnerCanvas":
    "The run result belongs to the exercise and its code until another run or the exercise closes.",
  "Features/Onboarding/CourseStartScreen.swift: CourseStartScreen":
    "A newly presented course-start task owns the level and submission error. No split rebuilds it; success replaces its form with goal setup and closing the task discards it.",
  "Features/Onboarding/GenerationWait.swift: GenerationFollower":
    "The failure describes this generation run until it restarts or its follower closes.",
  "Features/Onboarding/GoalStartScreen.swift: DraftView":
    "A failed draft read stays with this draft until another read or the start task closes.",
  "Features/Onboarding/GoalStartScreen.swift: GoalStartFlow":
    "The submission error returns from the draft to the entry with the learner's words. A new send clears it, late replies check cancellation, and closing the whole start task discards the flow; internal Back is not a new submission.",
  "Features/Onboarding/StartMaterialDraft.swift: StartMaterialDraft":
    "One window owns the draft and its unsaved revision until it saves or that visit ends.",
  "Features/PlanLink/PlanLinkScreen.swift: PlanLinkScreen":
    "A newly presented shared-plan task owns the minutes and submission error. No split rebuilds it; success replaces the form with goal setup or closes the task for Plan, and closing discards it.",
  "Features/Player/LessonPlayerStore.swift: LessonPlayerStore":
    "Unsent answers remain in the lesson until they save or the lesson closes.",
  "Features/Practice/Challenge/ChallengeScreen.swift: ChallengeScreen":
    "The challenge task owns its action above PracticeTaskLayout. Starts dismiss it before navigating, and closing discards its start/move problems; the split's children never cancel the action.",
  "Features/Voice/Audio/VoiceAnswerRecorder.swift: VoiceAnswerRecorder":
    "Issue is the recording's state, including no speech and the allowance decision, kept with the recorder until another recording or its owning question closes; it is not a separate screen request notice.",
  "Features/Voice/Conversation/CheckpointCallIntro.swift: CheckpointCallIntro":
    "The call task keeps this intro above ConversationIntro's split. Starting replaces it with the conversation; closing discards the intro, including its failure and subscription decision.",
  "Features/Voice/Conversation/ConversationScreen.swift: LiveCallRun":
    "A call keeps its unsaved result until it saves or the call closes.",
  "Features/Voice/LiveCall/LiveCall.swift: LiveCall":
    "A dropped call keeps its reason until a new attempt or the call closes.",
  "ZoonkCore/Data/Resource.swift: Resource":
    "A failed refresh is part of the cached read and cleared with it on replacement or a session change.",
};

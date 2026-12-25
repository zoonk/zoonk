export type LessonContentStepName =
  | "joinRunningLesson"
  | "planLesson"
  | "writeLesson"
  | "markLesson"
  | "drawPictures"
  | "lessonReady";

export const LESSON_READY_STEP: LessonContentStepName = "lessonReady";

export type GoalContentStepName =
  | "joinRunningGoal"
  | "understandGoal"
  | "readExamNotice"
  | "buildSkillGraph"
  | "saveSkills"
  | "preparePlacement"
  | "createPlan"
  | "outlineCourses"
  | "prepareFirstLessons"
  | "writeFirstLesson"
  | "firstLessonReady"
  | "goalReady";

export const GOAL_READY_STEP: GoalContentStepName = "goalReady";

export type CourseOutlineStepName =
  | "joinCourseOutline"
  | "writeCourseOutline"
  | "courseOutlineReady";

export const COURSE_OUTLINE_READY_STEP: CourseOutlineStepName = "courseOutlineReady";

export type LevelTestBankStepName =
  | "joinLevelTestBank"
  | "writeLevelTestBank"
  | "levelTestBankReady";

export const LEVEL_TEST_BANK_READY_STEP: LevelTestBankStepName = "levelTestBankReady";

export type TestOutQuestionsStepName =
  | "joinTestOutQuestions"
  | "writeTestOutQuestions"
  | "testOutQuestionsReady";

export const TEST_OUT_QUESTIONS_READY_STEP: TestOutQuestionsStepName = "testOutQuestionsReady";

export const WRITING_PROMPT_KIND = "writingPrompt";

export const WRITING_PROMPT_STEPS = ["ready", "signUpRequired", "writeWritingPrompt"] as const;

export type WritingPromptStepName = (typeof WRITING_PROMPT_STEPS)[number];

export type ChallengeQuestionsStepName =
  | "joinChallengeQuestions"
  | "writeChallengeQuestions"
  | "challengeQuestionsReady";

export const CHALLENGE_QUESTIONS_READY_STEP: ChallengeQuestionsStepName = "challengeQuestionsReady";

export type ExplanationStepName =
  | "joinRunningExplanation"
  | "classifyQuestion"
  | "findExplanation"
  | "writeExplanation"
  | "explanationReady";

export const EXPLANATION_READY_STEP: ExplanationStepName = "explanationReady";

export type GoalUnderstandingStepName =
  | "joinRunningUnderstanding"
  | "readGoal"
  | "findExamDates"
  | "understandingReady";

export const GOAL_UNDERSTANDING_READY_STEP: GoalUnderstandingStepName = "understandingReady";

export type CallWritingStepName = "joinRunningCall" | "writeCall" | "callReady";

export const CALL_READY_STEP: CallWritingStepName = "callReady";

export type MockPaperStepName =
  | "writeMockTexts"
  | "writeMockQuestions"
  | "recordMockListening"
  | "mockPaperReady";

export const MOCK_PAPER_READY_STEP: MockPaperStepName = "mockPaperReady";

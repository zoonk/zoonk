import {
  type CallWritingStepName,
  type ChallengeQuestionsStepName,
  type ExplanationStepName,
  type GoalContentStepName,
  type GoalUnderstandingStepName,
  type LevelTestBankStepName,
  type MockPaperStepName,
  type SetupLessonStepName,
  type TestOutQuestionsStepName,
  WRITING_PROMPT_KIND,
  type WritingPromptStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { type GenerationStepTimes } from "./generation-run";
import { challenge, lesson } from "./lesson-kinds";

type StepPlace<TPhase extends string> = TPhase | "aside" | "done" | "join";

type PhaseDefinition<TPhase extends string> = {
  /** Runs at the same time as the phase before it, so each finishes on its own steps. */
  alongside?: boolean;
  id: TPhase;
  optional?: boolean;
  /** Its usual duration on real runs, which weighs it in the bar. */
  seconds: number;
};

type StepStates<TStep extends string> = Partial<Record<TStep, "completed" | "started">>;

export type GenerationKindDefinition<TStep extends string, TPhase extends string> = {
  /** Done once this step completes, before the run's own end: the screen needs only what it wrote. */
  doneOnCompleted?: TStep;
  phases: readonly PhaseDefinition<TPhase>[];
  steps: Record<TStep, StepPlace<TPhase>>;
};

const GOAL_PHASES = [
  { id: "goal", seconds: 8 },
  { id: "notice", optional: true, seconds: 15 },
  { id: "skills", seconds: 60 },
] as const;

const GOAL_STEPS = {
  buildSkillGraph: "skills",
  firstLessonReady: "aside",
  joinRunningGoal: "join",
  readExamNotice: "notice",
  understandGoal: "goal",
  warmUpFailed: "aside",
  warmUpReady: "aside",
  writeFirstLesson: "aside",
} as const;

const understanding = {
  phases: [
    { id: "read", seconds: 8 },
    { id: "dates", optional: true, seconds: 12 },
  ],
  steps: {
    findExamDates: "dates",
    joinRunningUnderstanding: "join",
    readGoal: "read",
    understandingReady: "done",
  },
} as const satisfies GenerationKindDefinition<GoalUnderstandingStepName, "dates" | "read">;

const curriculum = {
  doneOnCompleted: "createPlan",
  phases: [...GOAL_PHASES, { id: "plan", seconds: 15 }],
  steps: {
    ...GOAL_STEPS,
    createPlan: "plan",
    goalReady: "done",
    outlineCourses: "done",
    prepareFirstLessons: "done",
    preparePlacement: "plan",
    saveSkills: "plan",
  },
} as const satisfies GenerationKindDefinition<
  GoalContentStepName,
  "goal" | "notice" | "plan" | "skills"
>;

const placementQuestions = {
  phases: [{ id: "questions", seconds: 40 }],
  steps: { preparePlacement: "questions" },
} as const satisfies GenerationKindDefinition<"preparePlacement", "questions">;

const placement = {
  phases: [...GOAL_PHASES, ...placementQuestions.phases],
  steps: {
    ...GOAL_STEPS,
    createPlan: "questions",
    goalReady: "done",
    outlineCourses: "questions",
    prepareFirstLessons: "questions",
    ...placementQuestions.steps,
    saveSkills: "questions",
  },
} as const satisfies GenerationKindDefinition<
  GoalContentStepName,
  "goal" | "notice" | "questions" | "skills"
>;

const firstLesson = {
  doneOnCompleted: "createPlan",
  phases: [...GOAL_PHASES, { id: "day", seconds: 15 }],
  steps: {
    ...GOAL_STEPS,
    createPlan: "day",
    goalReady: "done",
    outlineCourses: "done",
    prepareFirstLessons: "done",
    preparePlacement: "day",
    saveSkills: "day",
  },
} as const satisfies GenerationKindDefinition<
  GoalContentStepName,
  "day" | "goal" | "notice" | "skills"
>;

const courseOutline = {
  phases: [
    { id: "skills", seconds: 60 },
    { id: "plan", seconds: 15 },
    { id: "outline", seconds: 75 },
  ],
  steps: {
    buildSkillGraph: "skills",
    createPlan: "plan",
    firstLessonReady: "aside",
    goalReady: "done",
    joinRunningGoal: "join",
    outlineCourses: "outline",
    prepareFirstLessons: "done",
    preparePlacement: "plan",
    readExamNotice: "skills",
    saveSkills: "plan",
    understandGoal: "skills",
    warmUpFailed: "aside",
    warmUpReady: "aside",
    writeFirstLesson: "aside",
  },
} as const satisfies GenerationKindDefinition<GoalContentStepName, "outline" | "plan" | "skills">;

const levelTestBank = {
  phases: [{ id: "bank", seconds: 60 }],
  steps: { joinLevelTestBank: "bank", levelTestBankReady: "done", writeLevelTestBank: "bank" },
} as const satisfies GenerationKindDefinition<LevelTestBankStepName, "bank">;

const testOutQuestions = {
  phases: [{ id: "questions", seconds: 20 }],
  steps: {
    joinTestOutQuestions: "join",
    testOutQuestionsReady: "done",
    writeTestOutQuestions: "questions",
  },
} as const satisfies GenerationKindDefinition<TestOutQuestionsStepName, "questions">;

const writingPrompt = {
  doneOnCompleted: "writeWritingPrompt",
  phases: [{ id: "question", seconds: 45 }],
  steps: { ready: "done", signUpRequired: "done", writeWritingPrompt: "question" },
} as const satisfies GenerationKindDefinition<WritingPromptStepName, "question">;

const challengeQuestions = {
  phases: [{ id: "questions", seconds: 32 }],
  steps: {
    challengeQuestionsReady: "done",
    joinChallengeQuestions: "join",
    writeChallengeQuestions: "questions",
  },
} as const satisfies GenerationKindDefinition<ChallengeQuestionsStepName, "questions">;

// Measured on model calls: a shared text and its questions take about 35 s; questions are written
// ten at a time per subject, subjects side by side, about 25 s a batch with its checks; a full ENEM
// day from an empty bank took about 4 min. A listening part writes its script, then voices its
// clips one after another, part after part.
const mockPaper = {
  phases: [
    { id: "texts", optional: true, seconds: 40 },
    { id: "questions", seconds: 200 },
    { id: "listening", optional: true, seconds: 120 },
  ],
  steps: {
    mockPaperReady: "done",
    recordMockListening: "listening",
    writeMockQuestions: "questions",
    writeMockTexts: "texts",
  },
} as const satisfies GenerationKindDefinition<
  MockPaperStepName,
  "listening" | "questions" | "texts"
>;

const explanation = {
  doneOnCompleted: "writeExplanation",
  phases: [
    { id: "read", seconds: 2 },
    { id: "find", seconds: 2 },
    { id: "write", seconds: 12 },
  ],
  steps: {
    classifyQuestion: "read",
    explanationReady: "done",
    findExplanation: "find",
    joinRunningExplanation: "join",
    writeExplanation: "write",
  },
} as const satisfies GenerationKindDefinition<ExplanationStepName, "find" | "read" | "write">;

const CALL_STEPS = { callReady: "done", joinRunningCall: "join", writeCall: "write" } as const;

const conversationCall = {
  phases: [{ id: "write", seconds: 40 }],
  steps: CALL_STEPS,
} as const satisfies GenerationKindDefinition<CallWritingStepName, "write">;

const speakingMock = {
  phases: [{ id: "write", seconds: 22 }],
  steps: CALL_STEPS,
} as const satisfies GenerationKindDefinition<CallWritingStepName, "write">;

const examSpeaking = {
  phases: [{ id: "write", seconds: 30 }],
  steps: CALL_STEPS,
} as const satisfies GenerationKindDefinition<CallWritingStepName, "write">;

const speakingPaper = {
  phases: [{ id: "write", seconds: 50 }],
  steps: CALL_STEPS,
} as const satisfies GenerationKindDefinition<CallWritingStepName, "write">;

const setupLesson = {
  phases: [{ id: "write", seconds: 15 }],
  steps: { joinSetupLessons: "join", setupLessonsReady: "done", writeSetupLessons: "write" },
} as const satisfies GenerationKindDefinition<SetupLessonStepName, "write">;

const GENERATION_KINDS = {
  [WRITING_PROMPT_KIND]: writingPrompt,
  challenge,
  challengeQuestions,
  conversationCall,
  courseOutline,
  curriculum,
  examSpeaking,
  explanation,
  firstLesson,
  lesson,
  levelTestBank,
  mockPaper,
  placement,
  placementQuestions,
  setupLesson,
  speakingMock,
  speakingPaper,
  testOutQuestions,
  understanding,
};

export type GenerationKind = keyof typeof GENERATION_KINDS;

export type LessonKind = Extract<GenerationKind, "challenge" | "lesson">;

export type GenerationPhase<TKind extends GenerationKind> =
  (typeof GENERATION_KINDS)[TKind]["phases"][number]["id"];

export function getGenerationKind(kind: GenerationKind): GenerationKindDefinition<string, string> {
  return GENERATION_KINDS[kind];
}

export function getStepMeaning({
  kind,
  status,
  step,
}: {
  kind: GenerationKind;
  status: "completed" | "error" | "started";
  step: string;
}): "error" | "join" | "progress" {
  if (status === "error" || step === "workflowError") {
    return "error";
  }

  return getGenerationKind(kind).steps[step] === "join" ? "join" : "progress";
}

function getDoneSteps(definition: GenerationKindDefinition<string, string>): string[] {
  return Object.entries(definition.steps).flatMap(([step, place]) =>
    place === "done" ? [step] : [],
  );
}

export function isGenerationDone({
  definition,
  steps,
}: {
  definition: GenerationKindDefinition<string, string>;
  steps: StepStates<string>;
}): boolean {
  const { doneOnCompleted } = definition;
  const reportedDone = getDoneSteps(definition).some((step) => steps[step] !== undefined);

  return reportedDone || (doneOnCompleted !== undefined && steps[doneOnCompleted] === "completed");
}

/** When the run reported what `isGenerationDone` ends the wait on, on the server's clock. */
export function getGenerationDoneAt({
  definition,
  stepTimes,
}: {
  definition: GenerationKindDefinition<string, string>;
  stepTimes: Partial<Record<string, GenerationStepTimes>>;
}): number | null {
  const { doneOnCompleted } = definition;

  const times = [
    ...getDoneSteps(definition).map(
      (step) => stepTimes[step]?.started ?? stepTimes[step]?.completed,
    ),
    doneOnCompleted === undefined ? undefined : stepTimes[doneOnCompleted]?.completed,
  ].filter((time) => time !== undefined);

  return times.length > 0 ? Math.min(...times) : null;
}

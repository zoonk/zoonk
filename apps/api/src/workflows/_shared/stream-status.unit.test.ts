import { generationEventSchema } from "@/lib/openapi/schemas/events";
import {
  CALL_READY_STEP,
  CHALLENGE_QUESTIONS_READY_STEP,
  type CallWritingStepName,
  type ChallengeQuestionsStepName,
  EXPLANATION_READY_STEP,
  type ExplanationStepName,
  GOAL_READY_STEP,
  GOAL_UNDERSTANDING_READY_STEP,
  type GoalContentStepName,
  type GoalUnderstandingStepName,
  LESSON_READY_STEP,
  LEVEL_TEST_BANK_READY_STEP,
  type LessonContentStepName,
  type LevelTestBankStepName,
  MOCK_PAPER_READY_STEP,
  TEST_OUT_QUESTIONS_READY_STEP,
  type TestOutQuestionsStepName,
  WRITING_PROMPT_STEPS,
} from "@zoonk/core/library/generation/generation-steps";
import { type StepStreamMessage, WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { describe, expect, it, vi } from "vitest";
import { getWritable } from "workflow";
import { progressStep } from "./stream-status";

type JoinStep = Extract<
  | CallWritingStepName
  | ChallengeQuestionsStepName
  | ExplanationStepName
  | GoalContentStepName
  | GoalUnderstandingStepName
  | LessonContentStepName
  | LevelTestBankStepName
  | TestOutQuestionsStepName,
  `join${string}`
>;

/** Renaming one of these leaves an installed app waiting on the run it should move to. */
const JOIN_STEPS: Record<JoinStep, true> = {
  joinChallengeQuestions: true,
  joinLevelTestBank: true,
  joinRunningCall: true,
  joinRunningExplanation: true,
  joinRunningGoal: true,
  joinRunningLesson: true,
  joinRunningUnderstanding: true,
  joinTestOutQuestions: true,
};

async function sent(message: StepStreamMessage, last: boolean) {
  const frames: string[] = [];
  const close = vi.fn();

  vi.mocked(getWritable).mockReturnValue({
    getWriter: () => ({
      close,
      releaseLock: vi.fn(),
      write: (frame: string) => Promise.resolve(frames.push(frame)),
    }),
  } as never);

  await progressStep(message, { last });
  return { closed: close.mock.calls.length === 1, frames };
}

describe("The generation events v2.13.0 of the apps follows", () => {
  it("come one per write, which is what an app counts to resume, as one line of JSON", async () => {
    const { closed, frames } = await sent(
      { entityId: "goal", status: "started", step: "understandGoal" },
      false,
    );

    const [frame = ""] = frames;

    expect(frames).toHaveLength(1);
    expect(frame).toMatch(/^data: \{.*\}\n\n$/u);

    expect(
      generationEventSchema.strict().parse(JSON.parse(frame.slice("data: ".length))),
    ).toStrictEqual({
      at: expect.any(Number),
      entityId: "goal",
      status: "started",
      step: "understandGoal",
    });

    expect(closed).toBe(false);
  });

  it.each([
    "callReady",
    "challengeQuestionsReady",
    "explanationReady",
    "goalReady",
    "lessonReady",
    "levelTestBankReady",
    "mockPaperReady",
    "ready",
    "signUpRequired",
    "testOutQuestionsReady",
    "understandingReady",
    "writeWritingPrompt",
  ])("end at %s", (step) => {
    expect([
      CALL_READY_STEP,
      CHALLENGE_QUESTIONS_READY_STEP,
      EXPLANATION_READY_STEP,
      GOAL_READY_STEP,
      GOAL_UNDERSTANDING_READY_STEP,
      LESSON_READY_STEP,
      LEVEL_TEST_BANK_READY_STEP,
      MOCK_PAPER_READY_STEP,
      TEST_OUT_QUESTIONS_READY_STEP,
      ...WRITING_PROMPT_STEPS,
    ]).toContain(step);
  });

  it.each([
    { status: "completed", step: GOAL_READY_STEP },
    { reason: "aiGenerationFailed", status: "error", step: WORKFLOW_ERROR_STEP },
    ...Object.keys(JOIN_STEPS).map((step) => ({
      entityId: "wrun_2",
      status: "started" as const,
      step,
    })),
  ] satisfies StepStreamMessage[])("close the stream after $step", async (message) => {
    const { closed, frames } = await sent(message, true);

    expect(closed).toBe(true);
    expect(frames.join("")).toContain(JSON.stringify(message).slice(1, -1));
  });
});

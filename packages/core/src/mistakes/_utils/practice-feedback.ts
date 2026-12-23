import "server-only";
import { type Attempt } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { NOTHING_REACHED, type Reached } from "../../sessions/reached";
import { type MistakePracticeAnswerInput } from "../contract";
import { settleMistakePractice } from "../finish-mistake-practice";
import { type MistakePracticeFeedback, mistakePracticeFeedbackSchema } from "../practice-feedback";
import { readFixedMistakeIds } from "./practice-runs";
import { recordPracticeAnswer } from "./record-practice-answer";

type PracticeRunInput = Pick<MistakePracticeAnswerInput, "run" | "timeZone">;

const answerFeedbackSchema = mistakePracticeFeedbackSchema.pick({
  correctAnswer: true,
  explanation: true,
  formattedAnswer: true,
  lessonResult: true,
  trap: true,
  workedSteps: true,
});

type AnswerFeedback = Pick<
  MistakePracticeFeedback,
  "correctAnswer" | "explanation" | "formattedAnswer" | "lessonResult" | "trap" | "workedSteps"
>;

export function readPracticeFeedback(attempt: Attempt): AnswerFeedback | null {
  const stored = isJsonObject(attempt.answer) ? attempt.answer.practiceFeedback : null;
  const parsed = answerFeedbackSchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

export async function finishPracticeAnswer({
  attempt,
  feedback,
  input,
  mistakeId,
  replayed = false,
}: {
  attempt: Attempt;
  feedback: AnswerFeedback;
  input: PracticeRunInput;
  mistakeId: string;
  replayed?: boolean;
}): Promise<MistakePracticeFeedback & { answerId: string }> {
  const fixedMistakeIds = readFixedMistakeIds(attempt.answer);
  const fixed = fixedMistakeIds.includes(mistakeId);
  const isCorrect = attempt.isCorrect;

  return {
    ...(readPracticeFeedback(attempt) ?? feedback),
    answerId: attempt.id,
    fixed,
    fixedMistakeIds,
    isCorrect,
    mistakeStatus: fixed ? "fixed" : "open",
    reached: await countRunSoFar({
      answerId: attempt.id,
      heldScope: replayed ? "none" : undefined,
      input,
      userId: attempt.userId,
    }),
    requiresLaterDay: isCorrect && !fixed && !getString(attempt.answer, "practiceRuleId"),
  };
}

export async function recordPracticeAnswerFeedback({
  feedback,
  input,
  ...recording
}: Parameters<typeof recordPracticeAnswer>[0] & {
  feedback: AnswerFeedback;
  input: PracticeRunInput;
}) {
  const outcome = await recordPracticeAnswer(recording);

  if (outcome.status === "refused") {
    return { status: "invalidItem" as const };
  }

  return {
    feedback: await finishPracticeAnswer({
      attempt: outcome.status === "saved" ? outcome.saved : outcome.recorded.attempt,
      feedback,
      input,
      mistakeId: recording.mistakeId,
      replayed: outcome.status === "saved",
    }),
    status: "ready" as const,
  };
}

export async function countRunSoFar({
  answerId,
  heldScope,
  input,
  userId,
}: {
  answerId?: string;
  heldScope?: "named" | "none";
  input: PracticeRunInput;
  userId: string;
}): Promise<Reached> {
  const { run } = input;

  if (!run) {
    return NOTHING_REACHED;
  }

  const { data, error } = await safeAsync(() =>
    settleMistakePractice({
      heldScope,
      input: {
        answerIds: answerId ? [...run.answerIds, answerId] : run.answerIds,
        blockId: run.blockId,
        goalId: run.goalId,
        mockId: run.mockId,
        roundId: run.roundId,
        skillId: run.skillId,
        timeZone: input.timeZone,
      },
      userId,
    }),
  );

  if (error) {
    reportFailure("Mistake practice run not counted", { error });
  }

  return data?.status === "ready" ? data.result.reached : NOTHING_REACHED;
}

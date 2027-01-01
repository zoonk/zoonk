import "server-only";
import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { z } from "zod";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { claimModelGrade } from "../../learner/_utils/model-grading";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import {
  type LessonStepAnswer,
  lessonStepAnswerSchema,
  lessonStepCheckResultSchema,
} from "../contract";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";

const onceGradeSchema = z.object({
  answer: lessonStepAnswerSchema,
  durationMs: z.number(),
  verdict: lessonStepCheckResultSchema
    .omit({ savedMistake: true })
    .extend({ answerText: z.string().nullable() }),
});

export type OnceGrade = {
  answer: LessonStepAnswer;
  durationMs: number;
  verdict: LessonAnswerVerdict;
};

/**
 * A model-graded answer claims its attempt before the call and keeps its verdict with the answer it
 * judged: the same attempt sent twice at once, or again after its save failed, makes one call and
 * replays that verdict for that answer. A second try is a new attempt, graded on its own.
 */
export async function gradeAnswerOnce({
  admission = "modelGrade",
  answer,
  attemptId,
  durationMs,
  findShared = async () => null,
  grade,
  stepId,
  subject,
  userId,
}: {
  admission?: "assist" | "modelGrade";
  answer: LessonStepAnswer;
  attemptId: string;
  durationMs: number;
  /** Asked first: a verdict found here claims no model grade. */
  findShared?: () => Promise<LessonAnswerVerdict | null>;
  grade: (useModel: boolean) => Promise<LessonAnswerVerdict | null>;
  stepId: string;
  subject: ClaimSubject;
  userId: string;
}): Promise<{ grade: OnceGrade; status: "ready" } | { status: "invalid" | "retryable" }> {
  const graded = await runAnswerGrade<{ status: "invalid" }>({
    // A built line or writing assist can spend a call without a scored verdict.
    acceptsSaved: (result) => {
      const saved = onceGradeSchema.safeParse(result).data;

      return (
        saved !== undefined &&
        (admission === "assist" || saved.verdict.checked || saved.answer.kind !== "typedAnswer")
      );
    },
    attemptId,
    cacheWithoutModelClaim: admission === "assist",
    grade: async () => {
      const shared = await findShared();

      if (shared) {
        return { result: { answer, durationMs, verdict: shared } };
      }

      const claim =
        admission === "modelGrade"
          ? await claimModelGrade({ id: attemptId, question: { stepId }, subject, userId })
          : null;

      const verdict = await runUnderHold(claim?.holdId, () => grade(claim !== null));

      return verdict
        ? { result: { answer, durationMs, verdict } }
        : { refusal: { status: "invalid" } };
    },
    questionId: stepId,
    userId,
  });

  return graded.status === "ready"
    ? { grade: onceGradeSchema.parse(graded.result), status: "ready" }
    : graded;
}

import "server-only";
import { z } from "zod";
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
  answer,
  attemptId,
  durationMs,
  grade,
  mayUseModel = true,
  stepId,
  userId,
}: {
  answer: LessonStepAnswer;
  attemptId: string;
  durationMs: number;
  grade: (useModel: boolean) => Promise<LessonAnswerVerdict | null>;
  mayUseModel?: boolean;
  stepId: string;
  userId: string;
}): Promise<{ grade: OnceGrade; status: "ready" } | { status: "invalid" | "retryable" }> {
  const graded = await runAnswerGrade<{ status: "invalid" }>({
    // A reply no model could check was a paid call too, so its replay doesn't buy another.
    acceptsSaved: (result) => {
      const saved = onceGradeSchema.safeParse(result).data;
      return saved?.verdict.checked === true || saved?.answer.kind === "reply";
    },
    attemptId,
    grade: async () => {
      const useModel =
        mayUseModel && (await claimModelGrade({ id: attemptId, question: { stepId }, userId }));

      const verdict = await grade(useModel);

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

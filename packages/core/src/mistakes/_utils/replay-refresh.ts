import { type Mistake, type TransactionClient } from "@zoonk/db";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { type MistakeReplay, readMistakeReplay } from "../mistake-replay";

type LessonReplay = Extract<MistakeReplay, { kind: "lesson" }>;

/** The answer the learner gave when they missed it, to grade again against a corrected question. */
export async function readRecordedAnswer(
  tx: TransactionClient,
  mistake: Pick<Mistake, "attemptId" | "userId">,
) {
  const attempt = mistake.attemptId
    ? await tx.attempt.findFirst({
        select: { answer: true },
        where: { id: mistake.attemptId, userId: mistake.userId },
      })
    : null;

  return lessonStepAnswerSchema.safeParse(attempt?.answer).data ?? null;
}

/** The saved replay with another step, or the saved one when that step doesn't parse. */
export function toReplay(saved: LessonReplay, step: unknown): LessonReplay {
  const replay = readMistakeReplay({ replay: { ...saved, lesson: { ...saved.lesson, step } } });
  return replay?.kind === "lesson" ? replay : saved;
}

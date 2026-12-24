import "server-only";
import { and, prisma } from "@zoonk/db";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { writeSentReply } from "../../player/contracts/sent-reply";
import { lessonStepAnswerSchema } from "../contract";
import { type findPlayableStepRow, findPlayableStepRows } from "./lesson-rows";
import { loadProgressSince } from "./lesson-runs";
import { loadPlayableSteps } from "./load-playable-steps";

type ReplyRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

/**
 * What the learner sent on the conversation's earlier turns in this lesson's progress, keyed by the
 * reply each turn writes, so a later turn's thread reads as the learner saw it.
 */
export async function loadSentReplies({
  organizationId,
  row,
  until,
  userId,
}: {
  organizationId?: string;
  row: ReplyRow;
  until: Date;
  userId: string;
}): Promise<ReadonlyMap<string, string>> {
  const since = await loadProgressSince({ lessonId: row.lessonId, organizationId, until, userId });

  const rights = await prisma.orm.public.Attempt.where({ isCorrect: true, userId })
    .where(NOT_MISTAKE_PRACTICE)
    .where((attempt) =>
      and(
        attempt.answeredAt.gte(since),
        attempt.step.some((step) =>
          and(step.id.neq(row.id), step.kind.eq("reply"), step.lessonId.eq(row.lessonId)),
        ),
      ),
    )
    .orderBy((attempt) => attempt.answeredAt.asc())
    .select("answer", "stepId")
    .all();

  if (rights.length === 0) {
    return new Map();
  }

  const rows = await findPlayableStepRows({
    stepIds: [...new Set(rights.flatMap((right) => right.stepId ?? []))],
    userId,
  });

  const steps = await loadPlayableSteps({ lesson: row.lesson, rows });

  return new Map(
    rights.flatMap((right) => {
      const answer = lessonStepAnswerSchema.safeParse(right.answer).data;
      const step = steps.find((item) => item.id === right.stepId);

      if (answer?.kind !== "reply" || !step || !("exercise" in step) || !step.exercise.sentence) {
        return [];
      }

      const exercise = withTileWords({ exercise: step.exercise, lesson: row.lesson });
      const sent = writeSentReply({ arrangedWords: answer.arrangedWords, exercise });

      return sent ? [[step.exercise.sentence.sentence, sent] as const] : [];
    }),
  );
}

import "server-only";
import { type Filter, type SpokenTake, and, prisma } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { reportFailure } from "@zoonk/utils/logger";
import { type ZodType } from "zod";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { countHeldReviewTake } from "../../language/pronunciation/_utils/count-held-review-take";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { publishLearnerAnswer } from "../../learner/record-learner-answer";
import {
  recordSpokenLessonAnswer,
  spokenLessonAnswerSchema,
} from "../../library/language/_utils/record-spoken-lesson-answer";
import {
  recordSpokenPracticeAnswer,
  spokenPracticeAnswerSchema,
} from "../../mistakes/_utils/record-spoken-practice";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { HELD_TAKE_GONE, claimHeldTake, dropHeldTake } from "./held-takes";

type Counting = {
  keepReplayForSettlement?: boolean;
  platform?: AnalyticsPlatform | null;
  take: SpokenTake;
};

function readAnswer<T>(take: SpokenTake, schema: ZodType<T>): T | null {
  const parsed = schema.safeParse(take.context);

  if (!parsed.success) {
    reportFailure("Held spoken take can't be read, so it's dropped", {
      error: parsed.error,
      tags: { "spoken-take.id": take.id },
    });
  }

  return parsed.success ? parsed.data : null;
}

/**
 * A held take still in place after counting can't count: a screen another answer closed, or an
 * attempt that already holds its id. Only a take another write took is left to that write.
 */
async function dropUncounted(take: SpokenTake, outcome: { status: string; refusal?: string }) {
  if (outcome.status !== "refused" || outcome.refusal !== HELD_TAKE_GONE) {
    await dropHeldTake(take.id);
  }
}

async function countLessonTake({ platform, take }: Counting) {
  const answer = readAnswer(take, spokenLessonAnswerSchema);

  if (!answer) {
    return dropHeldTake(take.id);
  }

  const outcome = await recordSpokenLessonAnswer({
    answer,
    attemptId: take.id,
    heldTakeId: take.id,
    platform,
    userId: take.userId,
  });

  return dropUncounted(take, outcome);
}

async function dropUncountableReplay({ id, userId }: Pick<SpokenTake, "id" | "userId">) {
  await prisma.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const counted = await tx.orm.public.Attempt.where({ id, userId }).select("id").first();

    if (!counted) {
      await claimHeldTake(tx, id, { userId });
    }
  });
}

async function countReplayTake({ keepReplayForSettlement, platform, take }: Counting) {
  const answer = readAnswer(take, spokenPracticeAnswerSchema);

  const mistake = answer
    ? await prisma.orm.public.Mistake.where(visibleMistakeWhere)
        .where({ id: take.questionId, userId: take.userId })
        .first()
    : null;

  if (!answer || !mistake) {
    return dropUncountableReplay(take);
  }

  const outcome = await recordSpokenPracticeAnswer({
    answer,
    attemptId: take.id,
    heldTakeId: take.id,
    keepForSettlement: keepReplayForSettlement,
    mistake,
    platform,
    userId: take.userId,
  });

  if (outcome.status === "refused" && outcome.refusal !== HELD_TAKE_GONE) {
    await dropUncountableReplay(take);
  }
}

async function countReviewTake({ platform, take }: Counting) {
  const { userId } = take;

  const counted = await writeLearnerChange(
    { planInputs: true, userId },
    async (tx) => (await countHeldReviewTake(tx, take)) ?? unchanged(null),
  );

  if (counted) {
    publishLearnerAnswer({ events: counted.events, platform, userId });
  }
}

/**
 * Counts a held take at the time it was said. An abandoned replay keeps its row until its run
 * settles, so a retry can recover after the answer commits.
 */
async function countHeldTake(counting: Counting): Promise<void> {
  switch (counting.take.surface) {
    case "lesson":
      return countLessonTake(counting);
    case "replay":
      return countReplayTake(counting);
    case "review":
      return countReviewTake(counting);
    default:
      return counting.take.surface satisfies never;
  }
}

/**
 * Counts the learner's held takes that match `where`, oldest first, before a write that reads what
 * they would change. Internal: `userId` comes from the caller's session, or a sweep. `platform` is
 * null for a sweep, which no app's request sent.
 */
export async function countHeldTakes({
  keepReplayForSettlement,
  platform,
  userId,
  where,
}: {
  keepReplayForSettlement?: boolean;
  platform?: AnalyticsPlatform | null;
  userId: string;
  where: Filter<"SpokenTake">;
}): Promise<number> {
  const takes = await prisma.orm.public.SpokenTake.where(where)
    .where({ disputedAt: null, userId })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  await takes.reduce(
    (previous, take) =>
      previous.then(() => countHeldTake({ keepReplayForSettlement, platform, take })),
    Promise.resolve(),
  );

  return takes.length;
}

/**
 * Counts the lesson's takes held before an answer or a completion arrived, since the learner moved
 * past them. A replay of one that was already saved moved past nothing new, so it counts none.
 */
export async function countLessonTakesMovedPast({
  lessonId,
  receivedAt,
  replayed,
  userId,
}: {
  lessonId: string;
  receivedAt: Date;
  replayed: boolean;
  userId: string;
}): Promise<void> {
  if (!replayed) {
    await countHeldTakes({
      userId,
      where: (take) =>
        and(take.createdAt.lt(receivedAt), take.lessonId.eq(lessonId), take.surface.eq("lesson")),
    });
  }
}

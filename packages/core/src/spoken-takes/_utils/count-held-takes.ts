import "server-only";
import { type SpokenTake, type SpokenTakeWhereInput, prisma } from "@zoonk/db";
import { logError } from "@zoonk/utils/logger";
import { type ZodType } from "zod";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import {
  pronunciationAnswerSchema,
  writePronunciationAnswer,
} from "../../language/pronunciation/_utils/record-pronunciation-answer";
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

type Counting = { platform?: AnalyticsPlatform | null; take: SpokenTake };

function readAnswer<T>(take: SpokenTake, schema: ZodType<T>): T | null {
  const parsed = schema.safeParse(take.context);

  if (!parsed.success) {
    logError(`[spokenTakes] Held take ${take.id} can't be read, so it's dropped:`, parsed.error);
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

async function countReplayTake({ platform, take }: Counting) {
  const answer = readAnswer(take, spokenPracticeAnswerSchema);

  const mistake = answer
    ? await prisma.mistake.findFirst({
        where: { ...visibleMistakeWhere, id: take.questionId, userId: take.userId },
      })
    : null;

  if (!answer || !mistake) {
    return dropHeldTake(take.id);
  }

  const outcome = await recordSpokenPracticeAnswer({
    answer,
    attemptId: take.id,
    heldTakeId: take.id,
    mistake,
    platform,
    userId: take.userId,
  });

  return dropUncounted(take, outcome);
}

async function countReviewTake({ platform, take }: Counting) {
  const answer = readAnswer(take, pronunciationAnswerSchema);

  if (!answer) {
    return dropHeldTake(take.id);
  }

  const { userId } = take;

  const counted = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    if (!(await claimHeldTake(tx, take.id))) {
      return unchanged(null);
    }

    const answered = await writePronunciationAnswer(tx, {
      answer,
      attemptId: take.id,
      reviewId: take.questionId,
      userId,
    });

    // The review is gone, so the take has nothing left to count toward; its claim still drops it.
    return answered ?? { events: [] };
  });

  if (counted) {
    publishLearnerAnswer({ events: counted.events, platform, userId });
  }
}

/**
 * Counts one held take exactly as its grade would have, at the time it was said, deleting it in
 * the write that records it. A take the learner disputed first, or another write counted, stays as
 * it is.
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
  platform,
  userId,
  where,
}: {
  platform?: AnalyticsPlatform | null;
  userId: string;
  where: SpokenTakeWhereInput;
}): Promise<number> {
  const takes = await prisma.spokenTake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { ...where, disputedAt: null, userId },
  });

  await takes.reduce(
    (previous, take) => previous.then(() => countHeldTake({ platform, take })),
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
      where: { createdAt: { lt: receivedAt }, lessonId, surface: "lesson" },
    });
  }
}

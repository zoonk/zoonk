import "server-only";
import { del } from "@vercel/blob";
import { type SpokenTake, type SpokenTakeWhereInput, prisma } from "@zoonk/db";
import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { logInfo } from "@zoonk/utils/logger";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { spokenPracticeAnswerSchema } from "../mistakes/_utils/record-spoken-practice";
import { settleMistakePractice } from "../mistakes/finish-mistake-practice";
import { countHeldTakes } from "./_utils/count-held-takes";
import { DISPUTED_REVIEW_GRADE, dropHeldTake } from "./_utils/held-takes";
import { getRetentionStart } from "./_utils/kept-recordings";

/** Learners per step, so each step stays well within a function's time. */
const LEARNERS_PER_BATCH = 50;

/** Takes per step; the Blob API deletes up to 1,000 files per call. */
const EXPIRED_PER_BATCH = 500;

/**
 * A notebook replay's take settles its run as the learner's next answer would have, which counts
 * the take; what's left counts on its own. Returns how many takes counted.
 */
async function countLearnerTakes({
  stale,
  userId,
}: {
  stale: SpokenTakeWhereInput;
  userId: string;
}): Promise<number> {
  const replays = await prisma.spokenTake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { context: true, id: true },
    where: { ...stale, surface: "replay", userId },
  });

  const settled = await replays.reduce(
    (previous, take) =>
      previous.then(async (total) => {
        const answer = spokenPracticeAnswerSchema.safeParse(take.context);
        const run = answer.success ? answer.data.run : null;

        if (!answer.success || !run) {
          const counted = await countHeldTakes({
            platform: null,
            userId,
            where: { ...stale, id: take.id },
          });

          return total + counted;
        }

        const result = await settleMistakePractice({
          input: { ...run, answerIds: [...run.answerIds, take.id], timeZone: answer.data.timeZone },
          sweep: { answeredAt: new Date(answer.data.answeredAt), held: stale },
          userId,
        });

        await dropHeldTake(take.id, userId);
        return result.status === "ready" ? total + 1 : total;
      }),
    Promise.resolve(0),
  );

  return (
    settled +
    (await countHeldTakes({
      platform: null,
      userId,
      where: { ...stale, surface: { not: "replay" } },
    }))
  );
}

/**
 * A held take nobody moved past within an hour was left with its lesson, round or replay, and
 * counts as an abandoned wrong take always has. One batch of learners per call; `remaining` says
 * whether another batch is waiting. No app sent this request, so analytics carry no platform.
 */
export async function countAbandonedSpokenTakes(): Promise<{
  counted: number;
  oldestMinutes: number | null;
  remaining: boolean;
}> {
  const now = Date.now();
  const cutoff = new Date(now - MS_PER_HOUR);
  const stale = { createdAt: { lt: cutoff }, disputedAt: null };

  const learners = await prisma.spokenTake.groupBy({
    _min: { createdAt: true },
    by: ["userId"],
    orderBy: { userId: "asc" },
    take: LEARNERS_PER_BATCH + 1,
    where: stale,
  });

  const batch = learners.slice(0, LEARNERS_PER_BATCH);

  const counts = await batch.reduce(
    (previous, { userId }) =>
      previous.then(async (total) => {
        const counted = await countLearnerTakes({ stale, userId });
        return total + counted;
      }),
    Promise.resolve(0),
  );

  const oldest = batch.reduce<number | null>((min, learner) => {
    const at = learner._min.createdAt?.getTime() ?? null;
    return at !== null && (min === null || at < min) ? at : min;
  }, null);

  const oldestMinutes = oldest === null ? null : Math.round((now - oldest) / MS_PER_MINUTE);

  if (counts > 0) {
    logInfo(
      JSON.stringify({ counted: counts, event: "spokenTakes.abandonedCounted", oldestMinutes }),
    );
  }

  return { counted: counts, oldestMinutes, remaining: learners.length > LEARNERS_PER_BATCH };
}

/** A take's recording sits where it was sent, even if saving its address failed. */
function recordingPaths(take: Pick<SpokenTake, "recordingPath" | "recordingUrl">) {
  const path = take.recordingUrl ?? take.recordingPath;
  return path ? [path] : [];
}

/**
 * Deletes disputed takes, their recordings and what the grader heard (the take's saved grade) once
 * retention ends, one batch per call. The files go first, so a failure leaves the rows for the next
 * sweep to try again; without the private store, a take that may own a file waits for it.
 */
export async function deleteExpiredSpokenTakes(): Promise<{ deleted: number; remaining: boolean }> {
  const storeConfigured = isPrivateBlobStoreConfigured();

  const expired = await prisma.spokenTake.findMany({
    orderBy: { disputedAt: "asc" },
    select: { id: true, recordingPath: true, recordingUrl: true, surface: true },
    take: EXPIRED_PER_BATCH + 1,
    where: {
      disputedAt: { lt: getRetentionStart() },
      ...(storeConfigured ? {} : { recordingUrl: null, sharedAt: null }),
    },
  });

  const batch = expired.slice(0, EXPIRED_PER_BATCH);
  const files = batch.flatMap((take) => recordingPaths(take));

  if (files.length > 0) {
    await del(files, getPrivateBlobStore());
  }

  const ids = batch.map((take) => take.id);

  const [{ count }] = await prisma.$transaction([
    prisma.spokenTake.deleteMany({ where: { id: { in: ids } } }),
    prisma.modelGrade.deleteMany({
      where: {
        id: { in: batch.filter((take) => take.surface !== "review").map((take) => take.id) },
      },
    }),
    prisma.modelGrade.updateMany({
      data: { result: DISPUTED_REVIEW_GRADE },
      where: {
        id: { in: batch.filter((take) => take.surface === "review").map((take) => take.id) },
      },
    }),
  ]);

  return { deleted: count, remaining: expired.length > EXPIRED_PER_BATCH };
}

import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineOwnChange } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { notThere, refuse } from "../access/teams-answer";
import { LESSONS_AHEAD } from "../trainings/find-teachable-course";
import { requestWriting } from "../writing/request-writing";
import { type OpenedCourse, isLeft } from "./given";
import { openForChange } from "./play-lesson";

type Asking = { now: Date; organizationId: string; userId: string };

/** A lesson that failed gave its hold back, so it can be asked for again. */
async function listOnTheirWay(
  tx: TransactionClient,
  { lessonIds, now, organizationId }: Omit<Asking, "userId"> & { lessonIds: readonly string[] },
): Promise<Set<string>> {
  const held = await tx.brandHold.findMany({
    select: { lessonId: true },
    where: {
      createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) },
      lessonId: { in: [...lessonIds] },
      organizationId,
      settledAt: null,
    },
  });

  return new Set(held.flatMap(({ lessonId }) => lessonId ?? []));
}

/** Whoever had it written, since a lesson of Zoonk's is written once for everybody. */
export async function findGoing(
  tx: TransactionClient,
  asked: Omit<Asking, "userId"> & { lessonIds: readonly string[] },
): Promise<Set<string>> {
  const [held, states] = await Promise.all([
    listOnTheirWay(tx, asked),
    getLessonGenerationStates(asked.lessonIds, tx),
  ]);

  return new Set(
    asked.lessonIds.filter((id) => held.has(id) || states.get(id)?.status === "generating"),
  );
}

/** By whoever opens a lesson that isn't there: it failed, or they got to it before anybody asked for it. */
export const askForLesson = defineOwnChange({
  input: z.strictObject({ givenId: uuidSchema(), lessonId: uuidSchema() }),
  name: "askForLesson",
  output: z.object({ isWritten: z.boolean() }),
  run: async ({ now, ...asking }, named) => {
    const { actor, tx } = asking;
    const { isCatalog, lesson } = await openForChange(asking, { ...named, version: null });

    if (lesson.version !== null) {
      return { isWritten: true };
    }

    if (!isCatalog) {
      return notThere();
    }

    const { organizationId, userId } = actor;
    const lessonIds = [named.lessonId];
    const asked = await askForLessons(tx, { lessonIds, now, organizationId, userId });
    return asked.status === "owed" ? { isWritten: false } : refuse(asked.status);
  },
});

/**
 * On the bill of whoever gave the course, once for everybody. Somebody is in it already, so a full limit
 * doesn't stop it. Of people who get there together, the first one asks.
 */
export async function askForLessons(
  tx: TransactionClient,
  { lessonIds, now, organizationId, userId }: Asking & { lessonIds: readonly string[] },
): ReturnType<typeof requestWriting> {
  await lockBill(tx, organizationId);
  const held = await listOnTheirWay(tx, { lessonIds, now, organizationId });

  return requestWriting(tx, {
    lessons: lessonIds.filter((id) => !held.has(id)),
    now,
    payer: { kind: "company", organizationId },
    started: true,
    userId,
  });
}

/**
 * In the write that finishes a lesson, last, since it takes the bill's lock. Nobody waits for the answer: one that
 * couldn't be asked for is asked for again when somebody opens it.
 */
export async function askAhead(
  tx: TransactionClient,
  {
    after,
    course: { isCatalog, lessons },
    ...asking
  }: Asking & { after: string; course: Pick<OpenedCourse, "isCatalog" | "lessons"> },
): Promise<void> {
  const at = lessons.findIndex(({ id }) => id === after);

  const missing = [...lessons.slice(at + 1), ...lessons.slice(0, at)]
    .filter((lesson) => isLeft(lesson))
    .slice(0, LESSONS_AHEAD)
    .flatMap(({ id, version }) => (version === null ? [id] : []));

  if (isCatalog && missing.length > 0) {
    await askForLessons(tx, { ...asking, lessonIds: missing });
  }
}

/** One nobody can write or open anymore isn't needed to finish. */
export async function dropGone(
  db: OwnDb,
  { isCatalog, lessons, training, work }: OpenedCourse,
): Promise<void> {
  if (isCatalog) {
    await db.teamsOwnPart.deleteMany({
      where: {
        lessonId: { notIn: lessons.map(({ id }) => id) },
        lessonVersion: null,
        trainingId: training.id,
        workId: work?.id ?? null,
      },
    });
  }
}

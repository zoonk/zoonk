import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineOwnChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { LESSONS_AHEAD } from "../trainings/find-teachable-course";
import { askForLaws } from "../writing/ask-for-law";
import { isLawGoing } from "../writing/law-courses";
import { requestWriting } from "../writing/request-writing";
import { type OpenedCourse, isLeft } from "./given";
import { openForChange } from "./play-lesson";

type Asking = { now: Date; organizationId: string; userId: string };

/** A lesson that failed gave its hold back, so it can be asked for again. */
async function listOnTheirWay(
  tx: TransactionClient,
  { lessonIds, now, organizationId }: Omit<Asking, "userId"> & { lessonIds: readonly string[] },
): Promise<Set<string>> {
  const held = await tx.query.brandHolds.findMany({
    columns: { lessonId: true },
    where: {
      createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) },
      lessonId: { in: [...lessonIds] },
      organizationId,
      settledAt: { isNull: true },
    },
  });

  return new Set(held.flatMap(({ lessonId }) => lessonId ?? []));
}

/**
 * Whoever had it written, since a lesson of Zoonk's is written once for everybody. A law's course comes whole, so
 * until then each of its lessons is on its way or none is.
 */
export async function findGoing(
  tx: TransactionClient,
  {
    course: { isReady, training },
    ...asked
  }: Omit<Asking, "userId"> & {
    course: Pick<OpenedCourse, "isReady" | "training">;
    lessonIds: readonly string[];
  },
): Promise<Set<string>> {
  if (!isReady) {
    return new Set((await isLawGoing(tx, training.cardId)) ? asked.lessonIds : []);
  }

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
    const opened = await openForChange(asking, { ...named, version: null });
    const { isCatalog, isReady, lesson, lessons, training } = opened;
    const { organizationId, userId } = actor;

    if (lesson.version !== null) {
      return { isWritten: true };
    }

    if (!isReady) {
      const law = { now, organizationId, trainingIds: [training.id], userId };
      const asked = await askForLaws(tx, law);
      return asked === "noPlan" || asked === "tooMany" ? refuse(asked) : { isWritten: false };
    }

    if (!isCatalog) {
      return notThere();
    }

    const lessonIds = [named.lessonId];
    const next = lessons.filter((one) => isLeft(one)).slice(0, LESSONS_AHEAD);

    const isNext = lessons.some(({ part }) => part) && next.some(({ id }) => id === named.lessonId);

    const asked = await askForLessons(tx, { isNext, lessonIds, now, organizationId, userId });
    return asked.status === "owed" ? { isWritten: false } : refuse(asked.status);
  },
});

/**
 * On the bill of whoever gave the course, once for everybody. `isNext` is what somebody who began it gets to
 * next, which a full limit doesn't stop. Any other lesson waits for room, and none is written without a plan. Of
 * people who get there together, the first one asks.
 */
async function askForLessons(
  tx: TransactionClient,
  {
    isNext,
    lessonIds,
    now,
    organizationId,
    userId,
  }: Asking & { isNext: boolean; lessonIds: readonly string[] },
): ReturnType<typeof requestWriting> {
  if (!(await hasLivePlan(organizationId, { db: tx, now }))) {
    return { status: "noPlan" };
  }

  await lockBill(tx, organizationId);
  const held = await listOnTheirWay(tx, { lessonIds, now, organizationId });

  return requestWriting(tx, {
    lessons: lessonIds.filter((id) => !held.has(id)),
    now,
    payer: { kind: "company", organizationId },
    started: isNext,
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
    await askForLessons(tx, { ...asking, isNext: true, lessonIds: missing });
  }
}

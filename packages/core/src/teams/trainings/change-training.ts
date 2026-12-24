import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { listGivings } from "../giving/give-what-waited";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { findCourseTest } from "./course-test";
import { findTeachableCourse } from "./find-teachable-course";
import { lockTraining } from "./lock-training";
import { publishWaitingLessons } from "./publish-waiting-lessons";
import { findNotYet, findWhatsLeft } from "./whats-left";

const MAX_TITLE = 80;
/** After half a year whoever keeps a course is asked if it's still true. */
const KEEPER_MONTHS = 6;

type Held = { organizationId: string; trainingId: string };

export function getKeeperDay(from: Date): Date {
  return new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + KEEPER_MONTHS, from.getUTCDate()),
  );
}

async function holdTraining(tx: TransactionClient, given: Held) {
  const training = await lockTraining(tx, given);
  return training && training.state !== "retired" ? training : notThere();
}

/**
 * Somebody says yes to a course, once every lesson and its practice were opened and nothing its documents say is
 * open. From then on it can be given. Nothing else makes a course ready.
 */
export const approveTraining = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "approveTraining",
  needs: "writes",
  output: z.object({ state: z.literal("ready") }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { organizationId } = actor;

    const { askKeeperOn, editions, keeperId, state } = await holdTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    const left = await findWhatsLeft(tx, { organizationId, trainingId });
    const problem = left && findNotYet(left);
    const [edition] = editions;

    if (!left || !edition) {
      return refuse("unwritten");
    }

    if (problem) {
      return refuse(problem);
    }

    await db.teamsEdition.updateMany({
      data: { readyAt: edition.readyAt ?? now },
      where: { id: edition.id },
    });

    await db.teamsTraining.updateMany({
      data: {
        askKeeperOn: askKeeperOn ?? getKeeperDay(now),
        keeperId: keeperId ?? actor.personId,
        state: "ready",
      },
      where: { id: trainingId },
    });

    return {
      aboutId: trainingId,
      after: { state: "ready" },
      before: { state },
      output: { state: "ready" as const },
    };
  },
  tool: false,
});

/** Another language of a course that's ready, read by somebody who speaks it. */
export const approveEdition = defineTeamsChange({
  input: z.strictObject({ editionId: uuidSchema(), trainingId: uuidSchema() }),
  name: "approveEdition",
  needs: "writes",
  output: z.object({ language: z.string() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { editionId, trainingId }) => {
    const { editions, state } = await holdTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    const edition = editions.find(({ id }) => id === editionId);

    if (!edition) {
      return notThere();
    }

    if (state !== "ready") {
      return refuse("notReady");
    }

    const { organizationId } = actor;
    const course = await findTeachableCourse(tx, { ...edition, organizationId });
    const lessons = course?.lessons ?? [];
    const read = new Set(edition.readLessonIds);

    const waiting = await listWaitingLessons(tx, {
      lessonIds: lessons.map(({ id }) => id),
      organizationId,
    });

    if (lessons.length === 0 || [...lessons, ...waiting].some(({ isWritten }) => !isWritten)) {
      return refuse("unwritten");
    }

    const waitedFor = new Set(waiting.map(({ lessonId }) => lessonId));
    const toRead = [...lessons.filter(({ id }) => !waitedFor.has(id)), ...waiting];

    if (toRead.some(({ id }) => !read.has(id))) {
      return refuse("unread");
    }

    await publishWaitingLessons(tx, { edition, waiting });

    const { behindSince, language, readyAt } = edition;

    await db.teamsEdition.updateMany({
      data: { behindSince: null, readyAt: readyAt ?? now },
      where: { id: editionId },
    });

    // Whoever waited for it in their language gets it with the yes.
    const givings = readyAt ? [] : await listGivings(tx, { organizationId, trainingId });

    await givings.reduce<Promise<unknown>>(async (earlier, assignmentId) => {
      await earlier;
      return giveOut(tx, { assignmentId, now, organizationId, userId: actor.userId });
    }, Promise.resolve());

    return {
      aboutId: trainingId,
      after: { language, state: "ready" },
      before: { isBehind: behindSince !== null, state: readyAt ? "ready" : "draft" },
      output: { language },
    };
  },
  tool: false,
});

/**
 * A lesson, or the course's practice, was opened by somebody who may say yes to it. The page says so once it's on
 * screen, never a read.
 */
export const markLessonRead = defineTeamsChange({
  input: z.strictObject({ lessonId: uuidSchema(), trainingId: uuidSchema() }),
  name: "markLessonRead",
  needs: "writes",
  output: z.object({ unread: z.int() }),
  reach: "company",
  run: async ({ actor, db, tx }, { lessonId, trainingId }) => {
    const { organizationId } = actor;

    const { editions, situationId } = await holdTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    const found = await Promise.all(
      editions.map(async (edition) => {
        const course = await findTeachableCourse(tx, { ...edition, organizationId });
        const lessonIds = course?.lessons.map(({ id }) => id) ?? [];

        return {
          course,
          edition,
          test: await findCourseTest(tx, edition),
          waiting: await listWaitingLessons(tx, { lessonIds, organizationId }),
        };
      }),
    );

    const place =
      situationId === lessonId
        ? found[0]
        : found.find(({ course, test, waiting }) =>
            [...(course?.lessons ?? []), ...waiting, ...(test ? [test] : [])].some(
              ({ id, isWritten }) => id === lessonId && isWritten,
            ),
          );

    if (!place) {
      return notThere();
    }

    const { course, edition } = place;
    const read = new Set([...edition.readLessonIds, lessonId]);

    await db.teamsEdition.updateMany({
      data: { readLessonIds: [...read] },
      where: { id: edition.id },
    });

    const unread = course?.lessons.filter(({ id }) => !read.has(id)).length ?? 0;

    return { aboutId: trainingId, after: { lessonId }, before: null, output: { unread } };
  },
  tool: false,
});

/** Its name, who keeps it right, and whether anybody at the company may take it alone. */
export const changeTraining = defineTeamsChange({
  input: z.strictObject({
    isOpen: z.boolean().optional(),
    keeperId: uuidSchema().optional(),
    title: z.string().trim().min(1).max(MAX_TITLE).optional(),
    trainingId: uuidSchema(),
  }),
  name: "changeTraining",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, tx }, { trainingId, ...change }) => {
    const { isOpen, keeperId, title } = await holdTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    const keepers = change.keeperId ? await db.names.count({ where: { id: change.keeperId } }) : 1;

    if (keepers === 0) {
      return notThere();
    }

    await db.teamsTraining.updateMany({ data: change, where: { id: trainingId } });

    return {
      aboutId: trainingId,
      after: change,
      before: { isOpen, keeperId, title },
      output: { trainingId },
    };
  },
  tool: false,
});

/**
 * Nobody new gets it, it leaves whoever hasn't started, and whoever has finishes. Ours for a law is turned off in Required instead, where the
 * page says what that means.
 */
export const retireTraining = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "retireTraining",
  needs: "runs",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { cardId, state } = await holdTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    if (cardId) {
      return refuse("required");
    }

    const stopped = await db.teamsAssignment.updateManyAndReturn({
      data: { stoppedAt: now },
      where: { stoppedAt: null, trainingId },
    });

    await db.teamsTraining.updateMany({
      data: { isOpen: false, state: "retired" },
      where: { id: trainingId },
    });

    const { organizationId, userId } = actor;

    // One after another, since two of them can hold the same people.
    await stopped.reduce<Promise<unknown>>(async (earlier, { id: assignmentId }) => {
      await earlier;
      return giveOut(tx, { assignmentId, now, organizationId, userId });
    }, Promise.resolve());

    return {
      aboutId: trainingId,
      after: { state: "retired" },
      before: { state },
      output: { trainingId },
    };
  },
  tool: false,
});

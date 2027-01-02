import { eq, tables } from "@zoonk/db";
import { addMonths } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findOfferedPicture } from "../pictures/list-pictures";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { findCourseTest } from "./course-test";
import { findTeachableCourse } from "./find-teachable-course";
import { lockKeptTraining, lockTraining } from "./lock-training";
import { putAway } from "./put-away";
import { findNotYet, findWhatsLeft } from "./whats-left";

const MAX_TITLE = 80;
const KEEPER_MONTHS = 6;

export function getKeeperDay(from: Date): Date {
  return addMonths(toUTCMidnight(from), KEEPER_MONTHS);
}

/**
 * Only once every lesson and its practice were opened and nothing its documents say is open. Nothing else
 * makes a course ready.
 */
export const approveTraining = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "approveTraining",
  needs: "writes",
  output: z.object({ state: z.literal("ready") }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { organizationId } = actor;

    const { askKeeperOn, editions, keeperId, state } = await lockKeptTraining(tx, {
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

    await db
      .update(tables.teamsEditions)
      .set({ readyAt: edition.readyAt ?? now })
      .where(eq(tables.teamsEditions.id, edition.id));

    await db
      .update(tables.teamsTrainings)
      .set({
        askKeeperOn: askKeeperOn ?? getKeeperDay(now),
        keeperId: keeperId ?? actor.personId,
        state: "ready",
      })
      .where(eq(tables.teamsTrainings.id, trainingId));

    return {
      aboutId: trainingId,
      after: { state: "ready" },
      before: { state },
      output: { state: "ready" as const },
    };
  },
  tool: false,
});

/** The page says so once the lesson is on screen, never a read. */
export const markLessonRead = defineTeamsChange({
  input: z.strictObject({ lessonId: uuidSchema(), trainingId: uuidSchema() }),
  name: "markLessonRead",
  needs: "writes",
  output: z.object({ unread: z.int() }),
  reach: "company",
  run: async ({ actor, db, tx }, { lessonId, trainingId }) => {
    const { organizationId } = actor;

    const { editions, situationId } = await lockKeptTraining(tx, {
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

    await db
      .update(tables.teamsEditions)
      .set({ readLessonIds: [...read] })
      .where(eq(tables.teamsEditions.id, edition.id));

    const unread = course?.lessons.filter(({ id }) => !read.has(id)).length ?? 0;

    return { aboutId: trainingId, after: { lessonId }, before: null, output: { unread } };
  },
  tool: false,
});

export const changeTraining = defineTeamsChange({
  input: z.strictObject({
    isOpen: z.boolean().optional(),
    keeperId: uuidSchema().optional(),
    /** One of `listPictures`, by its name. */
    picture: z.string().optional(),
    title: z.string().trim().min(1).max(MAX_TITLE).optional(),
    trainingId: uuidSchema(),
  }),
  name: "changeTraining",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, tx }, { picture, trainingId, ...change }) => {
    const { isOpen, keeperId, title } = await lockKeptTraining(tx, {
      organizationId: actor.organizationId,
      trainingId,
    });

    if (change.keeperId && !(await db.workThere([change.keeperId]))) {
      return notThere();
    }

    const iconId = picture === undefined ? undefined : await findOfferedPicture(tx, picture);

    if (iconId === null) {
      return notThere();
    }

    await db
      .update(tables.teamsTrainings)
      .set({ ...change, iconId })
      .where(eq(tables.teamsTrainings.id, trainingId));

    return {
      aboutId: trainingId,
      after: { ...change, ...(picture && { picture }) },
      before: { isOpen, keeperId, title },
      output: { trainingId },
    };
  },
  tool: false,
});

/**
 * Nobody new gets it, it leaves whoever hasn't started, and whoever has finishes. Asked twice, the second time changes
 * nothing.
 */
export const retireTraining = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "retireTraining",
  needs: "runs",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const training = await lockTraining(tx, { organizationId, trainingId });
    const output = { trainingId };

    if (!training) {
      return notThere();
    }

    const before = { state: training.state };

    if (training.state === "retired") {
      return { aboutId: trainingId, after: null, before, output };
    }

    await putAway(tx, { now, organizationId, trainingId, userId });
    return { aboutId: trainingId, after: { state: "retired" }, before, output };
  },
  tool: false,
});

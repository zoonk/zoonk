import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { findStuck } from "../writing/find-stuck";
import { findPayer, requestNaming, requestWriting } from "../writing/request-writing";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { changeBrief, isNamedOnly, readBrief } from "./brief";
import { findCourseTest } from "./course-test";
import {
  type TeachableCourse,
  findTeachableCourse,
  listFirstLessons,
} from "./find-teachable-course";
import { lockKeptCourse } from "./lock-training";

/** Of one of Zoonk's, what people get to first and what couldn't be written. The rest waits for whoever gets there. */
async function listAsked(
  tx: TransactionClient,
  { course, organizationId }: { course: TeachableCourse | null; organizationId: string },
): Promise<string[]> {
  const lessonIds = course?.lessons.flatMap(({ id, isTest }) => (isTest ? [] : [id])) ?? [];

  if (!course?.isCatalog) {
    return lessonIds;
  }

  const first = new Set(listFirstLessons(course).map(({ id }) => id));
  const stuck = await findStuck(tx, { lessonIds, organizationId });
  return lessonIds.filter((id) => first.has(id) || stuck.has(id));
}

export const writeWhatFailed = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "writeWhatFailed",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const { edition, training } = await lockKeptCourse(tx, { organizationId, trainingId });

    const { courseId } = edition;
    const course = await findTeachableCourse(tx, { ...edition, organizationId });
    const lessonIds = await listAsked(tx, { course, organizationId });
    const waiting = await listWaitingLessons(tx, { lessonIds, organizationId });
    const test = course?.isOwn ? await findCourseTest(tx, edition) : null;
    const payer = await findPayer(tx, { now, organizationId, trainingId });
    const asking = { courseId: course?.isOwn ? courseId : null, now, payer, userId };

    if (lessonIds.length === 0) {
      const named = await requestNaming(tx, { courseId, now, payer, trainingId, userId });

      return named.status === "owed"
        ? { aboutId: trainingId, after: { again: true }, before: null, output: { lessons: 0 } }
        : refuse(named.status);
    }

    const asked = await requestWriting(tx, {
      ...asking,
      lessons: [...lessonIds, ...waiting.map(({ id }) => id)],
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    // Trying again at a course that's only named is a yes to all of it. With nothing left to pay for, it's none.
    if (asked.lessonIds.length > 0 && isNamedOnly(readBrief(training.brief))) {
      await changeBrief(tx, {
        change: () => ({ askedToWrite: now.toISOString() }),
        organizationId,
        trainingId,
      });
    }

    const askedTest = await requestWriting(tx, {
      ...asking,
      isTest: true,
      lessons: test ? [test.id] : [],
    });

    if (askedTest.status !== "owed") {
      return refuse(askedTest.status);
    }

    const lessons = asked.lessonIds.length + askedTest.lessonIds.length;
    return { aboutId: trainingId, after: { again: true }, before: null, output: { lessons } };
  },
  tool: false,
});

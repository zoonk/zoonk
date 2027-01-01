import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { askForLaws } from "../writing/ask-for-law";
import { findStuck } from "../writing/find-stuck";
import { findPayer, requestNaming, requestWriting } from "../writing/request-writing";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { type Brief, TEST_WORK, isGoing, isNamedOnly, readBrief } from "./brief";
import { findCourseTest } from "./course-test";
import { type TeachableCourse, listFirstLessons } from "./find-teachable-course";
import { lockKeptTraining, lockTeachableCourse } from "./lock-training";

type OfCourse = { brief: Brief; course: TeachableCourse; organizationId: string };

/** Of one of Zoonk's, what people get to first and what this company asked for. The rest waits for whoever gets there. */
async function listFailedOfOurs(
  tx: TransactionClient,
  { course, organizationId }: Omit<OfCourse, "brief">,
): Promise<string[]> {
  const lessonIds = course.lessons.map(({ id }) => id);
  const first = new Set(listFirstLessons(course).map(({ id }) => id));
  const states = await getLessonGenerationStates(lessonIds, tx);
  const stuck = await findStuck(tx, { lessonIds, organizationId });

  return lessonIds.filter(
    (id) => stuck.has(id) || (first.has(id) && states.get(id)?.status === "failed"),
  );
}

/**
 * What somebody asked for by its price, that isn't there and nobody works on. Lessons that are only named were never
 * asked for, and a lesson somebody writes in their own words isn't an AI's to write.
 */
async function listFailed(
  tx: TransactionClient,
  { brief, course, organizationId }: OfCourse,
): Promise<string[]> {
  if (!course.isOwn) {
    return listFailedOfOurs(tx, { course, organizationId });
  }

  if (isNamedOnly(brief) || isGoing(brief, course.id)) {
    return [];
  }

  const lessons = course.lessons.filter(({ isTest }) => !isTest);

  const waiting = await listWaitingLessons(tx, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  return [...lessons.filter(({ isByHand }) => !isByHand), ...waiting].flatMap(({ id, isWritten }) =>
    isWritten ? [] : [id],
  );
}

async function listFailedTest(
  tx: TransactionClient,
  { brief, course, organizationId }: OfCourse,
): Promise<string[]> {
  const test =
    course.isOwn && !isGoing(brief, TEST_WORK)
      ? await findCourseTest(tx, { courseId: course.id, organizationId })
      : null;

  return test && !test.isWritten ? [test.id] : [];
}

/**
 * Only what failed, so a page left open since before somebody else tried again starts nothing. What was never asked
 * for is for `writeCourse`, whose press says about how much.
 */
export const writeWhatFailed = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "writeWhatFailed",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const given = { organizationId, trainingId };

    const { cardId, editions } = await lockKeptTraining(tx, given);

    // A law's course is ours to write, whoever asks.
    if (cardId && editions.length === 0) {
      const again = await askForLaws(tx, {
        isAgain: true,
        now,
        organizationId,
        trainingIds: [trainingId],
        userId,
      });

      if (again === "nothing") {
        return { after: null, before: null, isRepeat: true, output: { lessons: 0 } };
      }

      return again === "owed"
        ? { aboutId: trainingId, after: { again: true }, before: null, output: { lessons: 0 } }
        : refuse(again);
    }

    const { course, edition, training } = await lockTeachableCourse(tx, given);
    const { courseId } = edition;
    const payer = await findPayer(tx, { now, organizationId, trainingId });

    if (!course || course.lessons.every(({ isTest }) => isTest)) {
      const named = await requestNaming(tx, { courseId, now, payer, trainingId, userId });

      return named.status === "owed"
        ? { aboutId: trainingId, after: { again: true }, before: null, output: { lessons: 0 } }
        : refuse(named.status);
    }

    const ofCourse = { brief: readBrief(training.brief), course, organizationId };
    const failed = await listFailed(tx, ofCourse);
    const failedTest = await listFailedTest(tx, ofCourse);

    if (failed.length + failedTest.length === 0) {
      return { after: null, before: null, isRepeat: true, output: { lessons: 0 } };
    }

    const asking = { courseId: course.isOwn ? courseId : null, now, payer, userId };
    const asked = await requestWriting(tx, { ...asking, lessons: failed });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    const askedTest = await requestWriting(tx, { ...asking, isTest: true, lessons: failedTest });

    if (askedTest.status !== "owed") {
      return refuse(askedTest.status);
    }

    const lessons = asked.lessonIds.length + askedTest.lessonIds.length;
    return { aboutId: trainingId, after: { again: true }, before: null, output: { lessons } };
  },
  tool: false,
});

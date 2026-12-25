import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestCourseWriting, requestWriting } from "../writing/request-writing";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { findCourseTest } from "./course-test";
import {
  type TeachableCourse,
  findTeachableCourse,
  listFirstLessons,
} from "./find-teachable-course";
import { lockTraining } from "./lock-training";

/** Of one of Zoonk's, what people get to first and what couldn't be written. The rest waits for whoever gets there. */
async function listAsked(tx: TransactionClient, course: TeachableCourse | null): Promise<string[]> {
  const lessonIds = course?.lessons.flatMap(({ id, isTest }) => (isTest ? [] : [id])) ?? [];

  if (!course?.isCatalog) {
    return lessonIds;
  }

  const first = new Set(listFirstLessons(course).map(({ id }) => id));
  const states = await getLessonGenerationStates(lessonIds, tx);
  return lessonIds.filter((id) => first.has(id) || states.get(id)?.status === "failed");
}

export const writeWhatFailed = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "writeWhatFailed",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [edition] = training?.editions ?? [];

    if (!training || !edition || training.state === "retired") {
      return notThere();
    }

    const { courseId } = edition;
    const course = await findTeachableCourse(tx, { ...edition, organizationId });
    const lessonIds = await listAsked(tx, course);
    const waiting = await listWaitingLessons(tx, { lessonIds, organizationId });
    const test = course?.isOwn ? await findCourseTest(tx, edition) : null;
    const payer = await findPayer(tx, { now, organizationId, trainingId });
    const asking = { courseId: course?.isOwn ? courseId : null, now, payer, userId };

    if (lessonIds.length === 0) {
      const named = await requestCourseWriting(tx, { courseId, now, payer, userId });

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

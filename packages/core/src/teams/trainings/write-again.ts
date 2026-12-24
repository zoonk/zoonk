import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestCourseWriting, requestWriting } from "../writing/request-writing";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { findCourseTest } from "./course-test";
import { findTeachableCourse } from "./find-teachable-course";
import { lockTraining } from "./lock-training";

/** Writes what failed or never started: a course's names, its lessons, or their new versions. */
export const writeWhatFailed = defineTeamsChange({
  input: z.strictObject({ editionId: uuidSchema().optional(), trainingId: uuidSchema() }),
  name: "writeWhatFailed",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { editionId, trainingId }) => {
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [first] = training?.editions ?? [];
    const edition = editionId ? training?.editions.find(({ id }) => id === editionId) : first;

    if (!training || !edition || training.state === "retired") {
      return notThere();
    }

    const { courseId } = edition;
    const course = await findTeachableCourse(tx, { ...edition, organizationId });
    const lessonIds = course?.lessons.map(({ id }) => id) ?? [];
    const waiting = await listWaitingLessons(tx, { lessonIds, organizationId });
    const test = course?.isOwn ? await findCourseTest(tx, edition) : null;
    const payer = await findPayer(tx, { now, organizationId, trainingId });

    // Its names failed, so there's nothing to write again yet.
    if (lessonIds.length === 0) {
      const named = await requestCourseWriting(tx, { courseId, now, payer, userId });

      return named.status === "owed"
        ? { aboutId: trainingId, after: { again: true }, before: null, output: { lessons: 0 } }
        : refuse(named.status);
    }

    const asked = await requestWriting(tx, {
      courseId: course?.isOwn ? courseId : null,
      lessons: [
        ...new Set([...lessonIds, ...waiting.map(({ id }) => id), ...(test ? [test.id] : [])]),
      ],
      now,
      payer,
      userId,
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    const { length: lessons } = asked.lessonIds;
    return { aboutId: trainingId, after: { again: true }, before: null, output: { lessons } };
  },
  tool: false,
});

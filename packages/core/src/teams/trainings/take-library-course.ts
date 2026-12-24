import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { requestWriting } from "../writing/request-writing";
import { createTraining } from "./create-training";
import { findTeachableCourse } from "./find-teachable-course";

const MAX_TITLE = 80;
const MAX_CHAPTERS = 10;

/**
 * Chapters of Zoonk's library, to give as they are. Whoever gives them says yes to what's in them, so they're ready
 * at once. A lesson nobody wrote yet is written on this press, on the company's bill, once and for everybody.
 */
export const takeLibraryCourse = defineTeamsChange({
  input: z.strictObject({
    chapterIds: z.array(uuidSchema()).min(1).max(MAX_CHAPTERS),
    courseId: uuidSchema(),
    title: z.string().trim().min(1).max(MAX_TITLE),
  }),
  name: "takeLibraryCourse",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema(), writing: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { chapterIds, courseId, title }) => {
    const { organizationId, personId, userId } = actor;
    const course = await findTeachableCourse(tx, { chapterIds, courseId, organizationId });

    if (!course || course.isOwn || course.lessons.length === 0) {
      return notThere();
    }

    const same = await db.teamsEdition.findFirst({
      where: { chapterIds: { equals: chapterIds }, courseId, training: { state: "ready" } },
    });

    const lessons = course.lessons.flatMap(({ id, isWritten }) => (isWritten ? [] : [id]));

    if (same) {
      const { trainingId } = same;

      return {
        aboutId: trainingId,
        after: { title },
        before: null,
        output: { trainingId, writing: lessons.length },
      };
    }

    if (lessons.length > 0 && !(await hasLivePlan(organizationId, { db: tx, now }))) {
      return refuse("noPlan");
    }

    const made = await createTraining(tx, {
      course: { chapterIds, id: courseId },
      keeperId: personId,
      organizationId,
      title,
    });

    if (made.status !== "created") {
      return notThere();
    }

    const { editionId, trainingId } = made;
    await db.teamsTraining.updateMany({ data: { state: "ready" }, where: { id: trainingId } });

    if (lessons.length === 0) {
      await db.teamsEdition.updateMany({ data: { readyAt: now }, where: { id: editionId } });
    }

    const written = await requestWriting(tx, {
      lessons,
      now,
      payer: { kind: "company", organizationId },
      userId,
    });

    if (written.status !== "owed") {
      return refuse(written.status);
    }

    return {
      aboutId: trainingId,
      after: { title },
      before: null,
      output: { trainingId, writing: written.lessonIds.length },
    };
  },
  tool: false,
});

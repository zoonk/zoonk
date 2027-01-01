import { type TransactionClient, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { requestWriting } from "../writing/request-writing";
import { createTraining } from "./create-training";
import { listGivableChapterIds } from "./find-library-chapters";
import { findTeachableCourse, listFirstLessons } from "./find-teachable-course";
import { putAwayNames } from "./put-away";

const MAX_TITLE = 80;
const MAX_CHAPTERS = 10;

/** One of ours shows what it opens with, until somebody picks another. */
async function findFirstPicture(
  tx: TransactionClient,
  lessons: readonly { id: string }[],
): Promise<string | null> {
  const rows = await tx.query.lessons.findMany({
    columns: { iconId: true, id: true },
    where: { iconId: { isNotNull: true }, id: { in: lessons.map(({ id }) => id) } },
  });

  const byId = new Map(rows.map(({ iconId, id }) => [id, iconId]));
  return lessons.flatMap(({ id }) => byId.get(id) ?? [])[0] ?? null;
}

/**
 * Whoever gives them says yes to what's in them, so they're ready at once. This press has the first lessons
 * written, on the company's bill, once and for everybody. The others are written as people get to them
 * (`write-ahead.ts`), since most of a course of 300 lessons may never be opened.
 */
export const takeLibraryCourse = defineTeamsChange({
  input: z.strictObject({
    /** Left out for the whole course. */
    chapterIds: z.array(uuidSchema()).min(1).max(MAX_CHAPTERS).optional(),
    courseId: uuidSchema(),
    /** The draft whose page led here, which goes while it's only names. */
    insteadOf: uuidSchema().optional(),
    title: z.string().trim().min(1).max(MAX_TITLE),
  }),
  name: "takeLibraryCourse",
  needs: "writes",
  output: z.object({ trainingId: uuidSchema(), writing: z.int() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { chapterIds: picked, courseId, insteadOf, title }) => {
    const { organizationId, personId, userId } = actor;
    // Kept by name, so a chapter added to ours later never changes what these people were given.
    const chapterIds = picked ?? (await listGivableChapterIds(tx, courseId));
    const course = await findTeachableCourse(tx, { chapterIds, courseId, organizationId });

    if (chapterIds.length === 0 || !course?.isCatalog || course.lessons.length === 0) {
      return notThere();
    }

    const same = await db.query.teamsEditions.findFirst({
      where: { chapterIds: { eq: chapterIds }, courseId, training: { state: "ready" } },
    });

    const lessons = listFirstLessons(course).flatMap(({ id, isWritten }) =>
      isWritten ? [] : [id],
    );

    const putDraftAway = async () => {
      if (insteadOf) {
        await putAwayNames(tx, { now, organizationId, personId, trainingId: insteadOf, userId });
      }
    };

    if (same) {
      const { trainingId } = same;
      await putDraftAway();

      return {
        aboutId: trainingId,
        after: { title },
        before: null,
        output: { trainingId, writing: lessons.length },
      };
    }

    const isWhole = course.lessons.every(({ isWritten }) => isWritten);

    if (!isWhole && !(await hasLivePlan(organizationId, { db: tx, now }))) {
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

    await db
      .update(tables.teamsTrainings)
      .set({ iconId: await findFirstPicture(tx, course.lessons), state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    if (lessons.length === 0) {
      await db
        .update(tables.teamsEditions)
        .set({ readyAt: now })
        .where(eq(tables.teamsEditions.id, editionId));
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

    await putDraftAway();

    return {
      aboutId: trainingId,
      after: { title },
      before: null,
      output: { trainingId, writing: written.lessonIds.length },
    };
  },
  tool: false,
});

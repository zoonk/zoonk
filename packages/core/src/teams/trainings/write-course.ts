import { type TransactionClient, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestWriting } from "../writing/request-writing";
import { changeBrief, isNamedOnly, readBrief } from "./brief";
import { type TeachableLesson, findTeachableCourse } from "./find-teachable-course";
import { lockKeptCourse } from "./lock-training";

/** What there is to write. A lesson somebody added for their own words is theirs, and one that's there stays. */
function listUnwritten(lessons: readonly TeachableLesson[]): string[] {
  return lessons.flatMap(({ id, isByHand, isTest, isWritten }) =>
    isByHand || isTest || isWritten ? [] : [id],
  );
}

/** Nobody wrote it, so nothing of it stays. Its rules are asked about once the others are written. */
async function takeOut(
  { db, tx }: { db: CompanyDb; tx: TransactionClient },
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<void> {
  if (lessonIds.length === 0) {
    return;
  }

  await db
    .update(tables.teamsPoints)
    .set({ lessonId: null })
    .where(matching.teamsPoints({ lessonId: { in: [...lessonIds] } }));

  await tx
    .delete(tables.lessons)
    .where(matching.lessons({ id: { in: [...lessonIds] }, organizationId }));
}

/**
 * The one press that spends on a new course: `lessonIds` are the lessons they kept of the ones we named, and the others
 * leave it. All of them are paid for or none is. Its page said about how much (`about` of `seeTraining`).
 */
export const writeCourse = defineTeamsChange({
  input: z.strictObject({ lessonIds: z.array(uuidSchema()).min(1), trainingId: uuidSchema() }),
  name: "writeCourse",
  needs: "writes",
  output: z.object({ lessons: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { lessonIds, trainingId }) => {
    const { edition, training } = await lockKeptCourse(tx, { organizationId, trainingId });
    const { courseId } = edition;
    const course = await findTeachableCourse(tx, { ...edition, organizationId });
    const lessons = course?.lessons ?? [];
    const unwritten = listUnwritten(lessons);
    const brief = readBrief(training.brief);

    // Somebody else's press, or this one sent again.
    if (brief.askedToWrite !== null) {
      return { after: null, before: null, isRepeat: true, output: { lessons: lessons.length } };
    }

    if (!isNamedOnly(brief)) {
      return notThere();
    }

    if (unwritten.length === 0) {
      return refuse("stillNaming");
    }

    const kept = new Set(lessonIds);

    if ([...kept].some((id) => !unwritten.includes(id))) {
      return notThere();
    }

    await takeOut(
      { db, tx },
      { lessonIds: unwritten.filter((id) => !kept.has(id)), organizationId },
    );

    const asked = await requestWriting(tx, {
      courseId,
      lessons: [...kept],
      now,
      payer: await findPayer(tx, { now, organizationId, trainingId }),
      userId,
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    await changeBrief(tx, {
      change: () => ({ askedToWrite: now.toISOString() }),
      organizationId,
      trainingId,
    });

    return {
      aboutId: trainingId,
      after: { lessons: kept.size },
      before: null,
      output: { lessons: kept.size },
    };
  },
  tool: false,
});

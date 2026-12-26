import { tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { seededId } from "../seed/seeded-ids";

/** A plan somebody sent to be read, on an item of the school's own. */
export async function planClass({
  classSubjectId,
  ownItemId,
  ownLessonId,
  personId,
  schoolId,
  sessionId,
}: {
  classSubjectId: string;
  ownItemId: string;
  ownLessonId: string;
  personId: string;
  schoolId: string;
  sessionId: string;
}): Promise<void> {
  const frameworkId = seededId(schoolId, "own curriculum");

  await workInSchool(schoolId, async ({ db }) => {
    await db
      .insert(tables.curriculumFrameworks)
      .values({
        id: frameworkId,
        language: "en",
        name: "Our own",
        publisher: schoolId,
        publisherId: frameworkId,
        textUse: "thisSchool",
        version: "1",
      })
      .onConflictDoNothing();

    await db
      .insert(tables.curriculumItems)
      .values({
        frameworkId,
        id: ownItemId,
        isTeachable: true,
        kind: "topic",
        position: 0,
        publisherId: ownItemId,
        text: "Our river",
      })
      .onConflictDoNothing();

    await db
      .insert(tables.ownLessons)
      .values({
        gradeKey: "6",
        id: ownLessonId,
        madeById: personId,
        subjectKey: "math",
        title: "Our river",
      })
      .onConflictDoNothing();

    await db
      .insert(tables.classSessions)
      .values({
        classSubjectId,
        day: new Date("2026-09-14"),
        id: sessionId,
        itemIds: [ownItemId],
        review: { read: null, sentAt: "2026-09-10T12:00:00Z", state: "sent", words: [] },
      });
  });
}

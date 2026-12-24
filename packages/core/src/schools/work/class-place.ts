import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { givenToWholeClass } from "./whole-class";

type ClassSubjectOf = { classSubjectId: string; db: SchoolsDb };

/** The bank's questions this class was already asked in a subject, in practice, a check or a test. */
export async function listAskedItems({ classSubjectId, db }: ClassSubjectOf): Promise<string[]> {
  const rows = await db.$queryRaw<{ itemId: string }[]>`
    SELECT DISTINCT question->>'itemId' AS "itemId"
    FROM assignments, jsonb_array_elements(content->'questions') question
    WHERE class_subject_id = ${classSubjectId}::uuid AND given_by_id IS NOT NULL AND question->>'itemId' IS NOT NULL
      AND kind IN ('practice', 'quickCheck', 'test')`;

  return rows.map(({ itemId }) => itemId);
}

/** Lessons proven to teach what these items ask. */
export async function listLessonsOfItems({
  db,
  itemIds,
}: {
  db: Pick<SchoolsDb, "curriculumItemLesson">;
  itemIds: readonly string[];
}): Promise<{ itemId: string; lessonId: string }[]> {
  return itemIds.length === 0
    ? []
    : db.curriculumItemLesson.findMany({
        select: { itemId: true, lessonId: true },
        where: { checkedAt: { not: null }, itemId: { in: [...new Set(itemIds)] } },
      });
}

/**
 * The lessons a teacher gave the whole class, and those of what the class diary says was taught. All of them,
 * or only those from a moment on.
 */
export async function listClassLessons({
  classSubjectId,
  db,
  since,
}: ClassSubjectOf & { since?: Date }): Promise<string[]> {
  const given = await db.assignment.findMany({
    distinct: ["lessonId"],
    orderBy: { createdAt: "asc" },
    select: { lessonId: true },
    where: {
      classSubjectId,
      ...givenToWholeClass,
      givenById: { not: null },
      kind: "lesson",
      ...(since && { createdAt: { gt: since } }),
    },
  });

  const sessions = await db.classSession.findMany({
    select: { taughtItemIds: true },
    where: {
      classSubjectId,
      state: "taught",
      taughtItemIds: { isEmpty: false },
      ...(since && { day: { gt: since } }),
    },
  });

  const taught = await listLessonsOfItems({
    db,
    itemIds: sessions.flatMap(({ taughtItemIds }) => taughtItemIds),
  });

  return [
    ...new Set([
      ...given.flatMap(({ lessonId }) => lessonId ?? []),
      ...taught.map(({ lessonId }) => lessonId),
    ]),
  ];
}

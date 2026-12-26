import "server-only";
import { sql } from "@zoonk/db";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { givenToWholeClass } from "./whole-class";

type ClassSubjectOf = { classSubjectId: string; db: SchoolsDb };

/** The bank's questions this class was already asked in a subject, in practice, a check or a test. */
export async function listAskedItems({ classSubjectId, db }: ClassSubjectOf): Promise<string[]> {
  const rows = (
    await db.execute<{ itemId: string }>(sql`
    SELECT DISTINCT question->>'itemId' AS "itemId"
    FROM assignments, jsonb_array_elements(content->'questions') question
    WHERE class_subject_id = ${classSubjectId}::uuid AND given_by_id IS NOT NULL AND question->>'itemId' IS NOT NULL
      AND kind IN ('practice', 'quickCheck', 'test')`)
  ).rows;

  return rows.map(({ itemId }) => itemId);
}

/** Lessons proven to teach what these items ask. */
export async function listLessonsOfItems({
  db,
  itemIds,
}: {
  db: ReadsOf<"curriculumItemLessons">;
  itemIds: readonly string[];
}): Promise<{ itemId: string; lessonId: string }[]> {
  return itemIds.length === 0
    ? []
    : db.query.curriculumItemLessons.findMany({
        columns: { itemId: true, lessonId: true },
        where: { checkedAt: { isNotNull: true }, itemId: { in: [...new Set(itemIds)] } },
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
  const given = await db.query.assignments.findMany({
    columns: { lessonId: true },
    orderBy: { createdAt: "asc" },
    where: {
      classSubjectId,
      ...givenToWholeClass,
      givenById: { isNotNull: true },
      kind: "lesson",
      ...(since && { createdAt: { gt: since } }),
    },
  });

  const sessions = await db.query.classSessions.findMany({
    columns: { taughtItemIds: true },
    where: {
      classSubjectId,
      state: "taught",
      taughtItemIds: { ne: [] },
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

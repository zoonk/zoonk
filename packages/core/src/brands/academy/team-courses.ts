import { type Filter, type TransactionClient, eq, matching, sql, tables } from "@zoonk/db";
import { COMPANY_WRITER } from "../../library/courses/whole-course";

/** Its words are someone's at the company: written there whole, or changed since we wrote them. */
const TEAM_WORDS = {
  OR: [{ model: { isNull: true } }, { model: COMPANY_WRITER }],
} satisfies Filter<"courses">;

/**
 * Everything the team published a change to: what each change is filed under, and what it names
 * itself, since a group's is filed under the page.
 */
export async function listChanged(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  const changed = (
    await tx.execute<{ id: string }>(sql`
    SELECT unit_id::text AS id FROM content_fixes
    WHERE organization_id = ${organizationId}::uuid AND status = 'applied'
    UNION
    SELECT change->>'id' FROM content_fixes, jsonb_array_elements(changes) change
    WHERE organization_id = ${organizationId}::uuid AND status = 'applied'
      AND change->>'id' IS NOT NULL
  `)
  ).rows;

  return changed.map(({ id }) => id);
}

/**
 * Takes what a team said off a company's page before another team runs it: the courses with its
 * words in any language, in their lessons too, the page's own line and links, the topics it named and
 * what it says of its products. Its whole courses stop answering what visitors type. People who
 * started one keep it.
 */
export async function takeTeamWordsOff(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const ids = await listChanged(tx, organizationId);
  const changed = { in: ids };

  // A lesson is theirs from its title down to one question or picture in it.
  const lesson = {
    OR: [
      { id: changed },
      { steps: { OR: [{ id: changed }, { itemId: changed }, { mediaAssetId: changed }] } },
      { skills: { skill: { items: { id: changed } } } },
    ],
  } satisfies Filter<"lessons">;

  const theirs = {
    OR: [
      ...TEAM_WORDS.OR,
      { id: changed },
      { courseChapters: { chapterId: changed } },
      { courseChapters: { chapter: { lessons: { lesson } } } },
    ],
  } satisfies Filter<"courses">;

  await tx
    .update(tables.academyCourses)
    .set({ hiddenAt: new Date() })
    .where(
      matching.academyCourses({
        OR: [{ course: theirs }, { translations: { course: theirs } }],
        course: { organizationId },
        hiddenAt: { isNull: true },
        originalId: { isNull: true },
      }),
    );

  await tx
    .update(tables.brandProblems)
    .set({ courseId: null })
    .where(matching.brandProblems({ course: { model: COMPANY_WRITER }, organizationId }));

  await tx.delete(tables.brandTopics).where(matching.brandTopics({ id: changed, organizationId }));

  await tx
    .delete(tables.productUses)
    .where(matching.productUses({ id: changed, product: { organizationId } }));

  await tx
    .delete(tables.productWords)
    .where(matching.productWords({ editedAt: { isNotNull: true }, product: { organizationId } }));

  if (ids.includes(organizationId)) {
    await tx
      .update(tables.organizations)
      .set({ links: null })
      .where(eq(tables.organizations.id, organizationId));
  }

  // The other languages were translated from the words they changed.
  const edited = await tx.$count(
    tables.brandPages,
    matching.brandPages({ editedAt: { isNotNull: true }, organizationId }),
  );

  if (edited > 0) {
    await tx
      .update(tables.brandPages)
      .set({ editedAt: null, example: "", line: null })
      .where(eq(tables.brandPages.organizationId, organizationId));
  }
}

const UNSTARTED = {
  goals: false,
  outlineStatus: "pending",
  starts: false,
} satisfies Filter<"courses">;

const TOUCHED = { OR: [TEAM_WORDS, { NOT: UNSTARTED }] } satisfies Filter<"courses">;

/** The courses the team put in order, by hand or by its AI. */
async function listOrdered(tx: TransactionClient, organizationId: string): Promise<string[]> {
  const ordered = (
    await tx.execute<{ id: string }>(sql`
    SELECT DISTINCT course.id FROM content_fixes, jsonb_array_elements(changes) change,
      jsonb_array_elements(change->'fields') field, jsonb_array_elements_text(field->'after') course (id)
    WHERE organization_id = ${organizationId}::uuid AND status = 'applied'
      AND change->>'model' = 'BrandPage' AND change->>'op' = 'setCourses'
  `)
  ).rows;

  return ordered.map(({ id }) => id);
}

/**
 * Makes room for a company's courses to be written again. One that someone started, or that the
 * company changed, hid or put in order, stays in every language, and so does a topic the company
 * named, with every course on it.
 */
export async function clearUntouchedCourses(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const [changed, ordered] = [
    await listChanged(tx, organizationId),
    await listOrdered(tx, organizationId),
  ];

  const untouched = await tx.query.academyCourses.findMany({
    columns: { courseId: true },
    where: {
      NOT: { OR: [{ course: TOUCHED }, { translations: { course: TOUCHED } }] },
      course: {
        OR: [{ brandTopicId: { isNull: true } }, { brandTopicId: { notIn: [...changed] } }],
        organizationId,
      },
      courseId: { notIn: [...changed, ...ordered] },
      hiddenAt: { isNull: true },
      originalId: { isNull: true },
    },
    with: { translations: { columns: { courseId: true } } },
  });

  const ids = untouched.flatMap(({ courseId, translations }) => [
    courseId,
    ...translations.map((translation) => translation.courseId),
  ]);

  await tx.delete(tables.courses).where(matching.courses({ id: { in: [...ids] } }));

  await tx
    .delete(tables.brandTopics)
    .where(matching.brandTopics({ courses: false, id: { notIn: [...changed] }, organizationId }));
}

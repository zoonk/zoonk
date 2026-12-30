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
      .set({ editedAt: null, line: null })
      .where(eq(tables.brandPages.organizationId, organizationId));
  }
}

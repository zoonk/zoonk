import { type TransactionClient } from "@zoonk/db";
import { COMPANY_WRITER } from "../../library/courses/whole-course";

/** Its words are someone's at the company: written there whole, or changed since we wrote them. */
const TEAM_WORDS = { OR: [{ model: null }, { model: COMPANY_WRITER }] };

/**
 * Everything the team published a change to: what each change is filed under, and what it names
 * itself, since a group's is filed under the page.
 */
export async function listChanged(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  const changed = await tx.$queryRaw<{ id: string }[]>`
    SELECT unit_id::text AS id FROM content_fixes
    WHERE organization_id = ${organizationId}::uuid AND status = 'applied'
    UNION
    SELECT change->>'id' FROM content_fixes, jsonb_array_elements(changes) change
    WHERE organization_id = ${organizationId}::uuid AND status = 'applied'
      AND change->>'id' IS NOT NULL
  `;

  return changed.map(({ id }) => id);
}

/**
 * Takes what a team said off a company's page before another team runs it: the courses with its
 * words in any language, in their lessons too, and the page's own line and group names. Its whole
 * courses stop answering what visitors type. People who started one keep it.
 */
export async function takeTeamWordsOff(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const changed = { in: await listChanged(tx, organizationId) };

  // A lesson is theirs from its title down to one question or picture in it.
  const lesson = {
    OR: [
      { id: changed },
      {
        steps: { some: { OR: [{ id: changed }, { itemId: changed }, { mediaAssetId: changed }] } },
      },
      { skills: { some: { skill: { items: { some: { id: changed } } } } } },
    ],
  };

  const theirs = {
    OR: [
      ...TEAM_WORDS.OR,
      { id: changed },
      { courseChapters: { some: { chapterId: changed } } },
      { courseChapters: { some: { chapter: { lessons: { some: { lesson } } } } } },
    ],
  };

  await tx.academyCourse.updateMany({
    data: { hiddenAt: new Date() },
    where: {
      OR: [{ course: theirs }, { translations: { some: { course: theirs } } }],
      course: { organizationId },
      hiddenAt: null,
      originalId: null,
    },
  });

  await tx.brandProblem.updateMany({
    data: { courseId: null },
    where: { course: { model: COMPANY_WRITER }, organizationId },
  });

  await tx.academyShelfTitle.deleteMany({ where: { shelf: { id: changed, organizationId } } });

  // The other languages were translated from the words they changed.
  const edited = await tx.brandPage.count({ where: { editedAt: { not: null }, organizationId } });

  if (edited > 0) {
    await tx.brandPage.updateMany({
      data: { editedAt: null, example: "", line: null },
      where: { organizationId },
    });
  }
}

/** Nobody started it. */
const UNSTARTED = { goals: { none: {} }, outlineStatus: "pending", starts: { none: {} } } as const;

const TOUCHED = { OR: [TEAM_WORDS, { NOT: UNSTARTED }] };

/**
 * Makes room for a company's courses to be written again. One that someone started, the company
 * changed or the company hid stays, in every language, and so does a group the company named or put
 * in order, with every course in it.
 */
export async function clearUntouchedCourses(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const changed = await listChanged(tx, organizationId);

  const untouched = await tx.academyCourse.findMany({
    select: { courseId: true, translations: { select: { courseId: true } } },
    where: {
      NOT: { OR: [{ course: TOUCHED }, { translations: { some: { course: TOUCHED } } }] },
      course: { organizationId },
      courseId: { notIn: changed },
      hiddenAt: null,
      originalId: null,
      shelfId: { notIn: changed },
    },
  });

  const ids = untouched.flatMap(({ courseId, translations }) => [
    courseId,
    ...translations.map((translation) => translation.courseId),
  ]);

  await tx.course.deleteMany({ where: { id: { in: ids } } });

  await tx.academyShelf.deleteMany({
    where: { courses: { none: {} }, id: { notIn: changed }, organizationId },
  });
}

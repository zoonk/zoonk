import { type TransactionClient } from "@zoonk/db";
import { COMPANY_WRITER } from "../../library/courses/whole-course";

/** Its words are someone's at the company: written there whole, or changed since we wrote them. */
const TEAM_WORDS = { OR: [{ model: null }, { model: COMPANY_WRITER }] };

/** Off the page in every language when the team's words are in any: a translation shows with its original. */
export async function hideTeamCourses(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  await tx.academyCourse.updateMany({
    data: { hiddenAt: new Date() },
    where: {
      OR: [{ course: TEAM_WORDS }, { translations: { some: { course: TEAM_WORDS } } }],
      course: { organizationId },
      hiddenAt: null,
      originalId: null,
    },
  });
}

/** Nobody started it. */
const UNSTARTED = { goals: { none: {} }, outlineStatus: "pending", starts: { none: {} } } as const;

const TOUCHED = { OR: [TEAM_WORDS, { NOT: UNSTARTED }] };

/**
 * Makes room for a company's courses to be written again. One that someone started, the company
 * changed or the company hid stays, in every language.
 */
export async function clearUntouchedCourses(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const untouched = await tx.academyCourse.findMany({
    select: { courseId: true, translations: { select: { courseId: true } } },
    where: {
      NOT: { OR: [{ course: TOUCHED }, { translations: { some: { course: TOUCHED } } }] },
      course: { organizationId },
      hiddenAt: null,
      originalId: null,
    },
  });

  const ids = untouched.flatMap(({ courseId, translations }) => [
    courseId,
    ...translations.map((translation) => translation.courseId),
  ]);

  await tx.course.deleteMany({ where: { id: { in: ids } } });
  await tx.academyShelf.deleteMany({ where: { courses: { none: {} }, organizationId } });
}

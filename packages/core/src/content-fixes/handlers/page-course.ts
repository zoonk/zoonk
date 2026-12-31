import {
  type AcademyCourseKind,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { findLastPlace } from "../../brands/academy/last-place";
import { type CoverChoice, OWN_PICTURE } from "../../brands/lessons/cover-drawings";
import { hasLessonRoom } from "../../brands/lessons/lesson-room";
import { findDrawnIcons } from "../../library/icons/drawn-icons";

type PageCourse = {
  /** A translation has none, since its original's shows for both. */
  cover?: CoverChoice;
  id: string;
  kind: AcademyCourseKind;
  language: string;
  organizationId: string;
  originalId?: string;
  problemId?: string;
  productId: string;
};

export async function languageProblem(
  db: TransactionClient,
  { language, organizationId }: { language: string; organizationId: string },
): Promise<string | null> {
  const { languages } = foundRow(
    await db.query.brandSites.findFirst({ where: { organizationId } }),
  );

  return languages.includes(language)
    ? null
    : `language: the page isn't in ${language}. Ask for it with prepare_page_language, or write the lesson in ${languages.join(" or ")}.`;
}

export async function answerProblem(
  db: TransactionClient,
  { language, problemId }: { language: string; problemId: string },
): Promise<string | null> {
  const problem = foundRow(
    await db.query.brandProblems.findFirst({ where: { id: problemId }, with: { course: true } }),
  );

  if (problem.language !== language) {
    return `That problem is in ${problem.language}. Write the lesson in it, or leave problemId out.`;
  }

  return problem.course
    ? `That problem already has a lesson, "${problem.course.title}". Change that one, or leave problemId out.`
    : null;
}

/**
 * The course another one says in one more language, or why it can't. Both have the same lessons,
 * since a translation never counts as a lesson more.
 */
export async function findOriginal(
  db: TransactionClient,
  {
    language,
    lessonCount,
    originalId,
  }: { language: string; lessonCount: number; originalId: string },
): Promise<{ kind: AcademyCourseKind; productId?: string } | { problem: string }> {
  const original = await db.query.academyCourses.findFirst({
    where: { course: { archivedAt: { isNull: true } }, courseId: originalId },
    with: {
      course: {
        columns: {},
        with: {
          courseChapters: {
            columns: {},
            with: { chapter: { columns: {}, with: { lessons: { columns: { lessonId: true } } } } },
          },
        },
      },
      translations: {
        columns: { language: true },
        where: { course: { archivedAt: { isNull: true } } },
      },
    },
  });

  if (!original?.kind) {
    return {
      problem: "originalId: name the lesson on the page that the others are translations of.",
    };
  }

  const count = original.course.courseChapters.flatMap(({ chapter }) => chapter.lessons).length;

  if (count !== lessonCount) {
    return { problem: `lessons: send all ${String(count)} of that course, each in ${language}.` };
  }

  return [original, ...original.translations].some((version) => version.language === language)
    ? { problem: `That lesson is in ${language} already. Change that one instead.` }
    : { kind: original.kind, ...(original.productId && { productId: original.productId }) };
}

export async function findLessonProduct(
  db: TransactionClient,
  { organizationId, productId }: { organizationId: string; productId?: string },
): Promise<{ id: string } | { problem: string }> {
  const products = await db.query.products.findMany({
    columns: { archivedAt: true, id: true, name: true },
    orderBy: { name: "asc" },
    where: {
      organizationId,
      ...(productId ? { id: productId } : { archivedAt: { isNull: true } }),
    },
  });

  const [product, other] = products;

  if (!product) {
    return { problem: "A lesson is about a product. Add one first with Product.create." };
  }

  if (product.archivedAt) {
    return { problem: "That product is archived. Restore it, or name another productId." };
  }

  return other
    ? {
        problem: `productId: say which product it's about: ${products.map(({ id, name }) => `${name} (${id})`).join(", ")}.`,
      }
    : { id: product.id };
}

/** The drawing a cover names, null for the lesson's own picture, or undefined for one nobody drew. */
export async function findCoverIcon(
  db: TransactionClient,
  cover: CoverChoice,
): Promise<string | null | undefined> {
  return cover === OWN_PICTURE ? null : (await findDrawnIcons([cover], db)).get(cover);
}

export async function coverProblem(
  db: TransactionClient,
  cover: CoverChoice | undefined,
): Promise<string | null> {
  if (!cover) {
    return "cover: say what stands beside its title: picture, when its first one is a photo, or the name of a drawing when it's a screenshot.";
  }

  return (await findCoverIcon(db, cover)) === undefined
    ? `cover: nobody has drawn a ${cover} yet. Name another drawing.`
    : null;
}

/** Asked again as it goes live, one at a time, so two approved at once can't both be the free one. */
export async function roomProblem(
  tx: TransactionClient,
  { adds, organizationId }: { adds: number; organizationId: string },
): Promise<string | null> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });

  return (await hasLessonRoom(tx, { adds, organizationId }))
    ? null
    : "Without a plan, a page has one lesson, and it has it already.";
}

export function describeLesson(screens: readonly { content?: Record<string, unknown> }[]): string {
  const { question, text } = screens[0]?.content ?? {};
  const line = [text, question].find((words) => typeof words === "string");
  return withoutBold(line ?? "").trim();
}

export async function placeOnPage(
  tx: TransactionClient,
  {
    cover = OWN_PICTURE,
    id: courseId,
    kind,
    language,
    organizationId,
    originalId,
    problemId,
    productId,
  }: PageCourse,
): Promise<void> {
  if (originalId) {
    // One taken back leaves its place to the next in its language.
    await tx
      .delete(tables.academyCourses)
      .where(
        matching.academyCourses({
          course: { archivedAt: { isNotNull: true } },
          language,
          originalId,
        }),
      );
  }

  const place = originalId
    ? { originalId }
    : {
        iconId: await findCoverIcon(tx, cover),
        kind,
        position: (await findLastPlace(tx, { kind, organizationId })) + 1,
        productId,
      };

  await tx.insert(tables.academyCourses).values({ ...place, courseId, language });

  if (problemId) {
    foundRow(
      await tx
        .update(tables.brandProblems)
        .set({ courseId })
        .where(eq(tables.brandProblems.id, problemId))
        .returning({ id: tables.brandProblems.id }),
    );
  }
}

/** One lesson and its place on the page go by one name. */
export async function renameOnlyLesson(
  tx: TransactionClient,
  { courseId, title }: { courseId: string; title: { normalizedTitle: string; title: string } },
): Promise<void> {
  const lessons = await tx.query.lessons.findMany({
    columns: { id: true },
    limit: 2,
    where: { chapters: { chapter: { courses: { courseId } } } },
  });

  const [only, another] = lessons;

  if (only && !another) {
    await tx
      .update(tables.lessons)
      .set(title)
      .where(matching.lessons({ id: only.id }));
  }
}

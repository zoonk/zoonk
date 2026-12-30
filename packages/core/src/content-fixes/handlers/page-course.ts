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
import { hasLessonRoom } from "../../brands/lessons/lesson-room";

type PageCourse = {
  id: string;
  kind: AcademyCourseKind;
  language: string;
  organizationId: string;
  problemId?: string;
  productId: string;
  translationOf?: string;
};

/** Why a lesson can't be what answers this problem. */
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

/** The product a lesson is about: the one named, or the only one there is. */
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

/** The product of the lesson this one says in another language, or why it can't be its translation. */
export async function findTranslated(
  db: TransactionClient,
  {
    isApproved,
    kind,
    language,
    lessons,
    organizationId,
    productId,
    translationOf,
  }: {
    /** Asked again as it goes live, one at a time, so two can't both be the same language. */
    isApproved: boolean;
    kind: AcademyCourseKind;
    language: string;
    lessons: readonly unknown[];
    organizationId: string;
    productId?: string;
    translationOf: string;
  },
): Promise<{ id: string } | { problem: string }> {
  if (isApproved) {
    await lockCourseHome({ homeId: organizationId, transaction: db });
  }

  const course = foundRow(
    await db.query.courses.findFirst({
      where: { id: translationOf },
      with: {
        academyCourse: { with: { translations: true } },
        courseChapters: { with: { chapter: { with: { lessons: true } } } },
      },
    }),
  );

  const { academyCourse: place } = course;

  if (place?.originalId) {
    return { problem: `translationOf: name the course that one translates: ${place.originalId}.` };
  }

  if (!place?.kind || !place.productId || course.archivedAt) {
    return { problem: "translationOf: that course isn't on the company's page." };
  }

  if (place.kind !== kind || (productId && productId !== place.productId)) {
    return {
      problem: `translationOf: it's the same lesson, so its kind is ${place.kind} and its product ${place.productId}.`,
    };
  }

  const taken = [place, ...place.translations].find((version) => version.language === language);

  if (taken) {
    return {
      problem: `translationOf: that lesson is in ${language} already: ${taken.courseId}. Change that one, or restore it if it's archived.`,
    };
  }

  const count = course.courseChapters.flatMap(({ chapter }) => chapter.lessons).length;

  return lessons.length === count
    ? { id: place.productId }
    : { problem: `translationOf: that course has ${String(count)} lessons, so send as many.` };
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

/** A lesson's first words, for whoever finds it outside its page. */
export function describeLesson(screens: readonly { content?: Record<string, unknown> }[]): string {
  const { question, text } = screens[0]?.content ?? {};
  const line = [text, question].find((words) => typeof words === "string");
  return withoutBold(line ?? "").trim();
}

/**
 * Puts a course on the company's page as the answer to what someone asked: last of its kind, or where
 * the one it translates stands.
 */
export async function placeOnPage(
  tx: TransactionClient,
  { id: courseId, kind, language, organizationId, problemId, productId, translationOf }: PageCourse,
): Promise<void> {
  const place = translationOf
    ? { originalId: translationOf }
    : { kind, position: (await findLastPlace(tx, { kind, organizationId })) + 1, productId };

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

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
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { findLastPlace } from "../../brands/academy/last-place";
import { type CoverChoice, OWN_PICTURE } from "../../brands/lessons/cover-icons";
import { hasLessonRoom } from "../../brands/lessons/lesson-room";

type PageCourse = {
  /** A translation has none, since its original's shows for both. */
  cover?: CoverChoice;
  id: string;
  kind: AcademyCourseKind;
  language: string;
  needs?: string;
  organizationId: string;
  originalId?: string;
  problemId?: string;
  productId: string;
  /** Its team still makes it, so nobody finds it until they publish it. */
  waits?: boolean;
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

export type Original = {
  chapterIds: string[];
  kind: AcademyCourseKind;
  /** The lessons people open now, with the translation each has in the language asked for. */
  lessons: { id: string; translationId: string | null }[];
  productId?: string;
};

/** The course another one says in one more language, or why it can't. */
export async function findOriginal(
  db: TransactionClient,
  { language, originalId }: { language: string; originalId: string },
): Promise<Original | { problem: string }> {
  const kept = { course: { archivedAt: { isNull: true } } } as const;

  const original = await db.query.academyCourses.findFirst({
    where: { ...kept, courseId: originalId },
    with: {
      course: {
        columns: {},
        with: {
          courseChapters: {
            columns: { chapterId: true },
            orderBy: { position: "asc" },
            with: {
              chapter: {
                columns: {},
                with: {
                  lessons: {
                    columns: { lessonId: true },
                    orderBy: { position: "asc" },
                    where: { lesson: { contentStatus: "completed" } },
                    with: {
                      lesson: {
                        columns: {},
                        with: {
                          translations: {
                            columns: { id: true },
                            limit: 1,
                            orderBy: { id: "desc" },
                            where: { chapters: { chapter: { courses: kept } }, language },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      translations: { columns: { language: true }, where: kept },
    },
  });

  if (!original?.kind) {
    return {
      problem: "originalId: name the lesson or course on the page that this one says again.",
    };
  }

  const { courseChapters } = original.course;

  return [original, ...original.translations].some((version) => version.language === language)
    ? { problem: `That one is in ${language} already. Change it instead.` }
    : {
        chapterIds: courseChapters.map(({ chapterId }) => chapterId),
        kind: original.kind,
        lessons: courseChapters.flatMap(({ chapter }) =>
          chapter.lessons.map(({ lesson, lessonId }) => ({
            id: lessonId,
            translationId: lesson.translations[0]?.id ?? null,
          })),
        ),
        ...(original.productId && { productId: original.productId }),
      };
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

/** Null for the lesson's own picture. */
export const toIcon = (cover: CoverChoice): string | null => (cover === OWN_PICTURE ? null : cover);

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
  return withoutBold(removeCodeFences(line ?? "")).trim();
}

export async function placeOnPage(
  tx: TransactionClient,
  {
    cover = OWN_PICTURE,
    id: courseId,
    kind,
    language,
    needs,
    organizationId,
    originalId,
    problemId,
    productId,
    waits = false,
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

  const position = waits ? null : (await findLastPlace(tx, organizationId)) + 1;
  const place = originalId ? { originalId } : { icon: toIcon(cover), kind, productId };
  await tx.insert(tables.academyCourses).values({ ...place, courseId, language, needs, position });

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

/** One lesson and its place on the page go by one name. A course being made keeps its own. */
export async function renameOnlyLesson(
  tx: TransactionClient,
  { courseId, title }: { courseId: string; title: { normalizedTitle: string; title: string } },
): Promise<void> {
  const lessons = await tx.query.lessons.findMany({
    columns: { id: true },
    limit: 2,
    where: {
      chapters: {
        chapter: {
          courses: { course: { academyCourse: { position: { isNotNull: true } } }, courseId },
        },
      },
    },
  });

  const [only, another] = lessons;

  if (only && !another) {
    await tx
      .update(tables.lessons)
      .set(title)
      .where(matching.lessons({ id: only.id }));
  }
}

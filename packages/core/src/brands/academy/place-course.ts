import "server-only";
import { type Course, type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { getProductLines } from "../directory/_utils/page-line";
import { type AcademyPlan } from "./academy-plan";

type Placed = Pick<Course, "description" | "id" | "language" | "title"> & {
  organizationId: string;
  productId: string | null;
};

/** The product a course is shown with: its own, the one its problem is about, or the page's first. */
async function findProductId(
  db: TransactionClient,
  { id, language, organizationId, productId }: Placed,
): Promise<string | null> {
  const offered = { archivedAt: null, organizationId };

  const [products, asked, page] = [
    await db.product.findMany({ orderBy: { id: "asc" }, select: { id: true }, where: offered }),
    await db.brandProblemProduct.findMany({
      orderBy: { position: "asc" },
      select: { productId: true },
      where: { problem: { courseId: id } },
    }),
    await db.brandPage.findUnique({
      select: { productLines: true },
      where: { organizationLanguage: { language, organizationId } },
    }),
  ];

  const ids = products.map((product) => product.id);
  const wanted = [productId, ...asked.map((row) => row.productId)];
  const listed = getProductLines(page).map((line) => line.productId);

  return [...wanted, ...listed, ...ids].find((found) => found && ids.includes(found)) ?? null;
}

/** Why a course can't be on the page yet. */
export async function placeProblem(db: TransactionClient, course: Placed): Promise<string | null> {
  const [productId, lessons] = [
    await findProductId(db, course),
    await db.chapterLesson.count({
      where: { chapter: { courses: { some: { courseId: course.id } } } },
    }),
  ];

  if (lessons === 0) {
    return "This course has no lessons yet.";
  }

  return productId ? null : "A course on the page is about a product. Add one first.";
}

async function findFirstShelf(tx: TransactionClient, organizationId: string): Promise<string> {
  const shelf =
    (await tx.academyShelf.findFirst({
      orderBy: [{ position: "asc" }, { id: "asc" }],
      where: { organizationId },
    })) ?? (await tx.academyShelf.create({ data: { organizationId, position: 0 } }));

  return shelf.id;
}

/**
 * Puts a course the company already has on its page, last on the first shelf, so nothing there moves.
 * It promises the lessons it has. False when there's no product to show it with.
 */
export async function placeCourse(tx: TransactionClient, course: Placed): Promise<boolean> {
  const { description, id, language, organizationId, title } = course;
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const productId = await findProductId(tx, course);

  if (!productId) {
    return false;
  }

  const shelfId = await findFirstShelf(tx, organizationId);
  const kind = "idea" as const;

  const [last, chapters] = [
    await tx.academyCourse.aggregate({ _max: { position: true }, where: { kind, shelfId } }),
    await tx.courseChapter.findMany({
      orderBy: [{ level: "asc" }, { position: "asc" }],
      select: {
        chapter: {
          select: {
            lessons: {
              orderBy: { position: "asc" },
              select: { lesson: { select: { title: true } } },
            },
          },
        },
      },
      where: { courseId: id },
    }),
  ];

  const plan = chapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => ({ does: null, title: lesson.title })),
  ) satisfies AcademyPlan;

  await tx.academyCourse.create({
    data: {
      courseId: id,
      kind,
      language,
      line: description ?? title,
      plan,
      position: (last._max.position ?? -1) + 1,
      productId,
      shelfId,
    },
  });

  return true;
}

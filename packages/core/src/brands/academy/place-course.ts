import "server-only";
import {
  type Course,
  type Filter,
  type TransactionClient,
  asc,
  foundRow,
  matching,
  max,
  tables,
} from "@zoonk/db";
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
  const offered = { archivedAt: { isNull: true }, organizationId } satisfies Filter<"products">;

  const [products, asked, page] = [
    await db.query.products.findMany({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: offered,
    }),
    await db.query.brandProblemProducts.findMany({
      columns: { productId: true },
      orderBy: { position: "asc" },
      where: { problem: { courseId: id } },
    }),
    await db.query.brandPages.findFirst({
      columns: { productLines: true },
      where: { language, organizationId },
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
    await db.$count(
      tables.chapterLessons,
      matching.chapterLessons({ chapter: { courses: { courseId: course.id } } }),
    ),
  ];

  if (lessons === 0) {
    return "This course has no lessons yet.";
  }

  return productId ? null : "A course on the page is about a product. Add one first.";
}

async function findFirstShelf(tx: TransactionClient, organizationId: string): Promise<string> {
  const shelf =
    (await tx.query.academyShelves.findFirst({
      orderBy: (row) => [asc(row.position), asc(row.id)],
      where: { organizationId },
    })) ??
    foundRow(
      await tx.insert(tables.academyShelves).values({ organizationId, position: 0 }).returning(),
    );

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

  const [[last], chapters] = [
    await tx
      .select({ position: max(tables.academyCourses.position) })
      .from(tables.academyCourses)
      .where(matching.academyCourses({ kind, shelfId })),
    await tx.query.courseChapters.findMany({
      columns: {},
      orderBy: (row) => [asc(row.level), asc(row.position)],
      where: { courseId: id },
      with: {
        chapter: {
          columns: {},
          with: {
            lessons: {
              columns: {},
              orderBy: { position: "asc" },
              with: { lesson: { columns: { title: true } } },
            },
          },
        },
      },
    }),
  ];

  const plan = chapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lesson }) => ({ does: null, title: lesson.title })),
  ) satisfies AcademyPlan;

  await tx
    .insert(tables.academyCourses)
    .values({
      courseId: id,
      kind,
      language,
      line: description ?? title,
      plan,
      position: (last?.position ?? -1) + 1,
      productId,
      shelfId,
    });

  return true;
}

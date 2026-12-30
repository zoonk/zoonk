import "server-only";
import {
  type Course,
  type Filter,
  type TransactionClient,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { PRODUCT_ORDER } from "../products/product-order";
import { oweTopics } from "../words/owe-words";
import { type AcademyPlan } from "./academy-plan";
import { COURSE_LESSONS_SELECT, listLessonTitles } from "./course-lessons";
import { findLastPlace } from "./last-place";

type Placed = Pick<Course, "description" | "id" | "language" | "title"> & {
  organizationId: string;
  productId: string | null;
};

/** The product a course is shown with: its own, the one its problem is about, or the page's first. */
async function findProductId(
  db: TransactionClient,
  { id, organizationId, productId }: Placed,
): Promise<string | null> {
  const offered = { archivedAt: { isNull: true }, organizationId } satisfies Filter<"products">;

  const [products, asked] = [
    await db.query.products.findMany({
      columns: { id: true },
      orderBy: PRODUCT_ORDER,
      where: offered,
    }),
    await db.query.brandProblemProducts.findMany({
      columns: { productId: true },
      orderBy: { position: "asc" },
      where: { problem: { courseId: id } },
    }),
  ];

  const ids = products.map((product) => product.id);
  const wanted = [productId, ...asked.map((row) => row.productId)];

  return [...wanted, ...ids].find((found) => found && ids.includes(found)) ?? null;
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

/**
 * Puts a course the company already has on its page, last and owed a topic, so nothing there moves.
 * It promises the lessons it has. False when there's no product to show it with.
 */
export async function placeCourse(tx: TransactionClient, course: Placed): Promise<boolean> {
  const { description, id, language, organizationId, title } = course;
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const productId = await findProductId(tx, course);

  if (!productId) {
    return false;
  }

  const kind = "idea" as const;

  const [last, outline] = [
    await findLastPlace(tx, { kind, organizationId }),
    await tx.query.courses.findFirst({ ...COURSE_LESSONS_SELECT, where: { id } }).then(foundRow),
  ];

  const plan = listLessonTitles(outline, []).map((lesson) => ({
    does: null,
    title: lesson,
  })) satisfies AcademyPlan;

  await tx
    .insert(tables.academyCourses)
    .values({
      courseId: id,
      kind,
      language,
      line: description ?? title,
      plan,
      position: last + 1,
      productId,
    });

  await oweTopics(tx, organizationId);

  return true;
}

import "server-only";
import { db } from "@zoonk/db";
import { type GoalProductLink } from "./link-goal-product";

/**
 * Internal workflow bridge for research: a goal started from a product's course studies that
 * product, and that course's release only when the course is pinned to it.
 */
export async function findCourseProductLink(goalId: string): Promise<GoalProductLink | null> {
  const goal = await db.query.goals.findFirst({
    columns: {},
    where: { id: goalId },
    with: {
      primaryCourse: { columns: { isPinned: true, productId: true, productReleaseId: true } },
    },
  });

  const course = goal?.primaryCourse;

  if (!course?.productId) {
    return null;
  }

  return {
    productId: course.productId,
    productReleaseId: course.isPinned ? course.productReleaseId : null,
  };
}

/**
 * Internal workflow bridge for research: the page the freshness sweep re-reads while learners use
 * the product, its releases page, else its docs. Marketing pages change too often to follow.
 */
export async function findProductCheckedSourceId(productId: string): Promise<string | null> {
  const product = await db.query.products.findFirst({
    columns: { docsSourceId: true, releasesSourceId: true },
    where: { id: productId },
  });

  return product ? (product.releasesSourceId ?? product.docsSourceId) : null;
}

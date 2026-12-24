import "server-only";
import { prisma } from "@zoonk/db";
import { type GoalProductLink } from "./link-goal-product";

/**
 * Internal workflow bridge for research: a goal started from a product's course studies that
 * product, and that course's release only when the course is pinned to it.
 */
export async function findCourseProductLink(goalId: string): Promise<GoalProductLink | null> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("id")
    .include("primaryCourse", (primaryCourse) =>
      primaryCourse.select("isPinned", "productId", "productReleaseId"),
    )
    .first();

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
  const product = await prisma.orm.public.Product.where({ id: productId })
    .select("docsSourceId", "releasesSourceId")
    .first();

  return product ? (product.releasesSourceId ?? product.docsSourceId) : null;
}

import "server-only";
import { prisma, related } from "@zoonk/db";

/**
 * `courseTitle` is what the graph titles the product's course: the product's name for its main
 * course, the named release's for a pinned one.
 */
export type GoalProduct = {
  brand: string;
  courseTitle: string;
  id: string;
  name: string;
  pinnedReleaseId: string | null;
};

/** A goal with its product and the release it's pinned to, for `toGoalProduct`. */
export const withGoalProduct = prisma.orm.public.Goal.fragment((goals) =>
  goals
    .include("product", (product) =>
      product
        .select("id", "name")
        .include("organization", (organization) => organization.select("name")),
    )
    .include("productRelease", (release) => release.select("id", "name")),
);

export function toGoalProduct(goal: {
  product: { id: string; name: string; organization: { name: string } | null } | null;
  productRelease: { id: string; name: string } | null;
}): GoalProduct | null {
  const { product, productRelease } = goal;

  if (!product) {
    return null;
  }

  return {
    brand: related(product.organization).name,
    courseTitle: productRelease?.name ?? product.name,
    id: product.id,
    name: product.name,
    pinnedReleaseId: productRelease?.id ?? null,
  };
}

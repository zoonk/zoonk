import "server-only";
import { db } from "@zoonk/db";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type CurriculumScope } from "../curriculum/curriculum-scope";
import { type GoalProduct } from "./goal-product";
import { findOrCreateProductCourse } from "./product-course";
import { toNameKey, whereProductNamed } from "./product-keys";

/** Only when exactly one product has that name or alias, so a namesake never decides. */
async function findKnownProductId(nameKey: string): Promise<string | null> {
  const products = await db.query.products.findMany({
    columns: { id: true },
    limit: 2,
    orderBy: { id: "asc" },
    where: { archivedAt: { isNull: true }, ...whereProductNamed(nameKey) },
  });

  const [only] = products;
  return products.length === 1 && only ? only.id : null;
}

async function findProductCourseKey({ product, title }: { product: GoalProduct; title: string }) {
  const nameKey = toNameKey(title);

  if (!nameKey) {
    return null;
  }

  if (nameKey === toNameKey(product.courseTitle)) {
    return { pinnedReleaseId: product.pinnedReleaseId, productId: product.id };
  }

  const productId = await findKnownProductId(nameKey);
  return productId ? { pinnedReleaseId: null, productId } : null;
}

/**
 * Internal workflow bridge: the goal must come from the learner's authorized run. In a shared
 * graph of a goal about a product, the course titled as the graph was told to title the product's
 * course is that product's course, and a course titled as another stored product is that product's
 * main course. Everything else, and every course of a private graph, is found as before.
 */
export async function findGoalProductCourse({
  product,
  provenance,
  scope,
  title,
}: {
  product: GoalProduct | null;
  provenance: LibraryProvenance;
  scope: Pick<CurriculumScope, "audience" | "language" | "ownerId">;
  title: string;
}) {
  if (!product || scope.ownerId !== null) {
    return null;
  }

  const key = await findProductCourseKey({ product, title });

  if (!key) {
    return null;
  }

  return findOrCreateProductCourse({
    ...key,
    audience: scope.audience,
    language: scope.language,
    provenance,
  });
}

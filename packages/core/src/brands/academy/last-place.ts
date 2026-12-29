import { type AcademyCourseKind, type TransactionClient, matching, max, tables } from "@zoonk/db";

/** Where the last course of one of the page's lists is: its ideas, or a product's how-to courses. */
export async function findLastPlace(
  tx: TransactionClient,
  {
    kind,
    organizationId,
    productId,
  }: { kind: AcademyCourseKind; organizationId: string; productId?: string },
): Promise<number> {
  const [last] = await tx
    .select({ position: max(tables.academyCourses.position) })
    .from(tables.academyCourses)
    .where(
      matching.academyCourses({
        course: { organizationId },
        kind,
        ...(productId && { productId }),
      }),
    );

  return last?.position ?? -1;
}

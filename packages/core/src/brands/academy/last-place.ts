import { type AcademyCourseKind, type TransactionClient, matching, max, tables } from "@zoonk/db";

/** Where the page's last lesson of a kind is, whichever product it's about. */
export async function findLastPlace(
  tx: TransactionClient,
  { kind, organizationId }: { kind: AcademyCourseKind; organizationId: string },
): Promise<number> {
  const [last] = await tx
    .select({ position: max(tables.academyCourses.position) })
    .from(tables.academyCourses)
    .where(matching.academyCourses({ course: { organizationId }, kind }));

  return last?.position ?? -1;
}

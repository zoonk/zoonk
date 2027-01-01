import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db } from "@zoonk/db";

export const MAX_SOURCE_CITATION_ROWS = 50;

export async function listSourceCitations(sourceId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [examBlueprints, items] = await Promise.all([
    db.query.examBlueprints.findMany({
      columns: { id: true, language: true, role: true },
      orderBy: (row) => [asc(row.role), asc(row.id)],
      where: { sourceId },
      with: { exam: { columns: { country: true, name: true } } },
    }),
    db.query.items.findMany({
      columns: { format: true, id: true, language: true, sourceCitation: true },
      limit: MAX_SOURCE_CITATION_ROWS,
      orderBy: { createdAt: "desc" },
      where: { sourceId },
      with: { skill: { columns: { id: true, name: true } } },
    }),
  ]);

  return { examBlueprints, items };
}

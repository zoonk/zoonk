import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

export const MAX_SOURCE_CITATION_ROWS = 50;

export async function listSourceCitations(sourceId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [examBlueprints, items] = await Promise.all([
    prisma.orm.public.ExamBlueprint.where({ sourceId })
      .orderBy((row) => row.name.asc())
      .select("country", "id", "language", "name")
      .all(),
    prisma.orm.public.Item.where({ sourceId })
      .orderBy((row) => row.createdAt.desc())
      .limit(MAX_SOURCE_CITATION_ROWS)
      .select("format", "id", "language", "sourceCitation")
      .include("skill", (skill) => skill.select("id", "name"))
      .all(),
  ]);

  return { examBlueprints, items: items.map((item) => ({ ...item, skill: related(item.skill) })) };
}

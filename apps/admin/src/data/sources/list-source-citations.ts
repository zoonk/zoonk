import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma, related } from "@zoonk/db";

export const MAX_SOURCE_CITATION_ROWS = 50;

const cachedListSourceCitations = cacheAdminData(async (sourceId: string) => {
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
});

export async function listSourceCitations(sourceId: string) {
  return cachedListSourceCitations(sourceId);
}

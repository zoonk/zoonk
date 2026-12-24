import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export const MAX_SOURCE_CITATION_ROWS = 50;

export async function listSourceCitations(sourceId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [examBlueprints, items] = await Promise.all([
    prisma.examBlueprint.findMany({
      orderBy: { name: "asc" },
      select: { country: true, id: true, language: true, name: true },
      where: { sourceId },
    }),
    prisma.item.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        format: true,
        id: true,
        language: true,
        skill: { select: { id: true, name: true } },
        sourceCitation: true,
      },
      take: MAX_SOURCE_CITATION_ROWS,
      where: { sourceId },
    }),
  ]);

  return { examBlueprints, items };
}

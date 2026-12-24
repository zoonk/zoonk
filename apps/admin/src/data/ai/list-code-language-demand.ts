import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function listCodeLanguageDemand() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.codeLanguageDemand.findMany({
    orderBy: [{ lessons: "desc" }, { language: "asc" }],
  });
}

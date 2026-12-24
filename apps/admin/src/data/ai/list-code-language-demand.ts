import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function listCodeLanguageDemand() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.CodeLanguageDemand.orderBy([
    (row) => row.lessons.desc(),
    (row) => row.language.asc(),
  ]).all();
}

import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db, desc } from "@zoonk/db";

export async function listCodeLanguageDemand() {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.codeLanguageDemands.findMany({
    orderBy: (row) => [desc(row.lessons), asc(row.language)],
  });
}

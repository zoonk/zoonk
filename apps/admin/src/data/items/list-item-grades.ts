import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db } from "@zoonk/db";

const MAX_GRADES = 100;

export async function listItemGrades(itemId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.sharedGrades.findMany({
    columns: { answer: true, createdAt: true, grade: true, id: true },
    limit: MAX_GRADES,
    orderBy: { createdAt: "desc" },
    where: { itemId },
  });
}

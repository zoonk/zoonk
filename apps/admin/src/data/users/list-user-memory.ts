import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type MemoryFact, asc, db, desc } from "@zoonk/db";

export type UserMemoryFact = Omit<MemoryFact, "sourceRef">;

export async function listUserMemoryFacts(userId: string): Promise<UserMemoryFact[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.query.memoryFacts.findMany({
    columns: { sourceRef: false },
    orderBy: (row) => [asc(row.status), desc(row.createdAt)],
    where: { userId },
  });
}

import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type MemoryFact, prisma } from "@zoonk/db";

export type UserMemoryFact = Omit<MemoryFact, "sourceRef">;

export async function listUserMemoryFacts(userId: string): Promise<UserMemoryFact[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.memoryFact.findMany({
    omit: { sourceRef: true },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    where: { userId },
  });
}

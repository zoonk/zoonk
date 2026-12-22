import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type MemoryFact, prisma } from "@zoonk/db";

export type UserMemoryFact = Omit<MemoryFact, "sourceRef">;

export const listUserMemoryFacts = cacheAdminData((userId: string): Promise<UserMemoryFact[]> =>
  prisma.memoryFact.findMany({
    omit: { sourceRef: true },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    where: { userId },
  }),
);

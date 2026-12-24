import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type MemoryFact, prisma } from "@zoonk/db";

const FACT_COLUMNS = [
  "category",
  "createdAt",
  "expiresAt",
  "id",
  "origin",
  "sensitive",
  "statement",
  "status",
] as const;

export type UserMemoryFact = Pick<MemoryFact, (typeof FACT_COLUMNS)[number]>;

export async function listUserMemoryFacts(userId: string): Promise<UserMemoryFact[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.MemoryFact.where({ userId })
    .orderBy([(fact) => fact.status.asc(), (fact) => fact.createdAt.desc()])
    .select(...FACT_COLUMNS)
    .all();
}

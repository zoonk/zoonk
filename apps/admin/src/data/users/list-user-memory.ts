import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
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

export const listUserMemoryFacts = cacheAdminData(
  async (userId: string): Promise<UserMemoryFact[]> =>
    prisma.orm.public.MemoryFact.where({ userId })
      .orderBy([(fact) => fact.status.asc(), (fact) => fact.createdAt.desc()])
      .select(...FACT_COLUMNS)
      .all(),
);

import { prisma } from "@zoonk/db";

export function run(query: string): Promise<Record<string, unknown>[]> {
  return prisma.$queryRawUnsafe<Record<string, unknown>[]>(query);
}

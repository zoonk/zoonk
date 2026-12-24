import { prisma } from "@zoonk/db";

export function listOwed(userId: string) {
  return prisma.orm.public.FollowUp.where({ userId })
    .orderBy([(row) => row.kind.asc(), (row) => row.key.asc()])
    .select("input", "key", "kind")
    .all();
}

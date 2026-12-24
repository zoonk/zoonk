import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";

export async function loadSkillPrerequisites(
  skillIds: readonly string[],
  tx: TransactionClient = prisma,
): Promise<Map<string, string[]>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const edges = await tx.orm.public.SkillPrerequisite.where((row) =>
    and(row.prerequisiteId.in([...skillIds]), row.skillId.in([...skillIds])),
  )
    .select("prerequisiteId", "skillId")
    .all();

  return edges.reduce((map, edge) => {
    map.set(edge.skillId, [...(map.get(edge.skillId) ?? []), edge.prerequisiteId]);
    return map;
  }, new Map<string, string[]>());
}

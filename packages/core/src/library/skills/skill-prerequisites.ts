import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

export async function loadSkillPrerequisites(
  skillIds: readonly string[],
  tx: TransactionClient = db,
): Promise<Map<string, string[]>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const edges = await tx.query.skillPrerequisites.findMany({
    columns: { prerequisiteId: true, skillId: true },
    where: { prerequisiteId: { in: [...skillIds] }, skillId: { in: [...skillIds] } },
  });

  return edges.reduce((map, edge) => {
    map.set(edge.skillId, [...(map.get(edge.skillId) ?? []), edge.prerequisiteId]);
    return map;
  }, new Map<string, string[]>());
}

import "server-only";
import { type TransactionClient, and, param, preparedRead, prisma } from "@zoonk/db";

const readPrerequisiteEdges = preparedRead({ skillIds: param.uuids }, (values) =>
  prisma.orm.public.SkillPrerequisite.where((row) =>
    and(row.prerequisiteId.in(values.skillIds), row.skillId.in(values.skillIds)),
  )
    .select("prerequisiteId", "skillId")
    .prepared.all(),
);

export async function loadSkillPrerequisites(
  skillIds: readonly string[],
  tx: TransactionClient = prisma,
): Promise<Map<string, string[]>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const edges = await readPrerequisiteEdges({ skillIds }, tx);

  return edges.reduce((map, edge) => {
    map.set(edge.skillId, [...(map.get(edge.skillId) ?? []), edge.prerequisiteId]);
    return map;
  }, new Map<string, string[]>());
}

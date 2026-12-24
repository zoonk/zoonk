import "server-only";
import { prisma } from "@zoonk/db";

/** The skills these need first. Pass them in order, so one page asks once. */
export async function listNeededSkills(skillIds: string[]): Promise<string[]> {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  const rows = await prisma.skillPrerequisite.findMany({
    orderBy: { prerequisiteId: "asc" },
    select: { prerequisiteId: true },
    where: { skillId: { in: skillIds } },
  });

  return [...new Set(rows.map(({ prerequisiteId }) => prerequisiteId))];
}

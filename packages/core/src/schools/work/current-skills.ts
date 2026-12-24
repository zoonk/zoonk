import "server-only";
import { type TransactionClient } from "@zoonk/db";

/**
 * A question given in March names its skill as it was called then. Two that merged since are one now, and
 * the schools' role may read those two columns of `skills` to say so.
 */
export async function findCurrentSkills(
  db: Pick<TransactionClient, "$queryRaw">,
  skillIds: readonly (string | null)[],
): Promise<(skillId: string) => string> {
  const asked = [...new Set(skillIds.filter((id) => id !== null))];

  const merged =
    asked.length === 0
      ? []
      : await db.$queryRaw<{ id: string; survivor: string }[]>`
          SELECT id, merged_into_id AS survivor FROM skills
          WHERE id = ANY(${asked}::uuid[]) AND merged_into_id IS NOT NULL`;

  const survivors = new Map(merged.map(({ id, survivor }) => [id, survivor]));
  return (skillId) => survivors.get(skillId) ?? skillId;
}

import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/**
 * A question given in March names its skill as it was called then. Two that merged since are one now, and
 * the schools' role may read those two columns of `skills` to say so.
 */
export async function findCurrentSkills(
  db: Pick<SchoolsDb, "execute">,
  skillIds: readonly (string | null)[],
): Promise<(skillId: string) => string> {
  const asked = [...new Set(skillIds.filter((id) => id !== null))];

  const merged =
    asked.length === 0
      ? []
      : (
          await db.execute<{ id: string; survivor: string }>(sql`
          SELECT id, merged_into_id AS survivor FROM skills
          WHERE id = ANY(${sql.param(asked)}::uuid[]) AND merged_into_id IS NOT NULL`)
        ).rows;

  const survivors = new Map(merged.map(({ id, survivor }) => [id, survivor]));
  return (skillId) => survivors.get(skillId) ?? skillId;
}

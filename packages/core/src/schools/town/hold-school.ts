import "server-only";
import { sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";

/** Adding, asking and inviting name real schools, so they wait until our team knows who answers for the town. */
export function mustBeConfirmed({ isConfirmed, kind }: SchoolFacts): void {
  if (kind !== "network" || !isConfirmed) {
    refuse("notConfirmed");
  }
}

/** Which town a school is in now. Whatever moves it waits until this change ends. */
export async function holdTownOf(
  db: Pick<SchoolsDb, "execute">,
  schoolId: string,
): Promise<string | null> {
  const [held] = (
    await db.execute<{ parentId: string | null }>(sql`
    SELECT parent_id AS "parentId" FROM schools WHERE id = ${schoolId}::uuid FOR NO KEY UPDATE`)
  ).rows;

  return held?.parentId ?? null;
}

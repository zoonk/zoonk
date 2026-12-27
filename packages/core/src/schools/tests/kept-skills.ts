import "server-only";
import { type Filter } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listRunningTries } from "./list-running-tries";

/**
 * What students were asked in tests this person may not read yet. An answer moves what a student knows at once, so
 * a page that shows it leaves these out, or it would say how they did.
 */
export async function listKeptSkills({
  personIds,
  ...asked
}: {
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
  school: Pick<SchoolFacts, "timeZone">;
  teaches: boolean;
}): Promise<{ personId: string; skillId: string }[]> {
  const ids = [...personIds];
  const where = { works: { personId: { in: ids } } } satisfies Filter<"assignments">;
  const running = await listRunningTries({ ...asked, where });

  if (running.length === 0) {
    return [];
  }

  const rows = await asked.db.query.workAnswers.findMany({
    columns: { personId: true, skillId: true },
    where: { personId: { in: ids }, skillId: { isNotNull: true }, workId: { in: running } },
  });

  return rows.flatMap(({ personId, skillId }) => (skillId ? [{ personId, skillId }] : []));
}

/** The same as a question, for a page of a whole class. */
export async function findKeptSkills(
  asked: Parameters<typeof listKeptSkills>[0],
): Promise<(one: { personId: string; skillId: string }) => boolean> {
  const kept = new Set(
    (await listKeptSkills(asked)).map(({ personId, skillId }) => `${personId}:${skillId}`),
  );

  return ({ personId, skillId }) => kept.has(`${personId}:${skillId}`);
}

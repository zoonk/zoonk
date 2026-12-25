import "server-only";
import { type CourseLevel, type TransactionClient, db } from "@zoonk/db";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { findMissingLanguageBands } from "./language-bands";

/**
 * The bands a saved language graph has no situations in, read from its skills' levels. No later
 * step adds situations to a band, so an aim in an empty one plans hours nothing writes.
 */
export async function loadMissingGraphBands({
  db: client = db,
  graph,
}: {
  db?: TransactionClient;
  graph: unknown;
}): Promise<CourseLevel[]> {
  const skills = await client.query.skills.findMany({
    columns: { level: true },
    where: { id: { in: parsePlanGraph(graph).skills.map((skill) => skill.skillId) } },
  });

  return findMissingLanguageBands(skills.flatMap(({ level }) => (level ? [{ level }] : [])));
}

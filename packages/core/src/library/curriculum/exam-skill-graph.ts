import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

/** The exam's shared graph written in the learner's language. */
export function findExamSkillGraph(key: GraphKey, client: TransactionClient = db) {
  return client.query.examSkillGraphs.findFirst({ where: { ...key } }).then((row) => row ?? null);
}

/** Every language the exam has a shared graph in. */
export async function listExamGraphLanguages(
  examBlueprintId: string,
  client: TransactionClient = db,
): Promise<string[]> {
  const rows = await client.query.examSkillGraphs.findMany({
    columns: { language: true },
    where: { examBlueprintId },
  });

  return rows.map(({ language }) => language);
}

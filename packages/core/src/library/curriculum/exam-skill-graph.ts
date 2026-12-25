import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

export function findExamSkillGraph(key: GraphKey, client: TransactionClient = db) {
  return client.query.examSkillGraphs.findFirst({ where: { ...key } }).then((row) => row ?? null);
}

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

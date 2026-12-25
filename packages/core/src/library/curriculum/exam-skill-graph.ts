import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

export function findExamSkillGraph(key: GraphKey, db: TransactionClient = prisma) {
  return db.examSkillGraph.findUnique({ where: { blueprintLanguage: key } });
}

export async function listExamGraphLanguages(
  examBlueprintId: string,
  db: TransactionClient = prisma,
): Promise<string[]> {
  const rows = await db.examSkillGraph.findMany({
    select: { language: true },
    where: { examBlueprintId },
  });

  return rows.map(({ language }) => language);
}

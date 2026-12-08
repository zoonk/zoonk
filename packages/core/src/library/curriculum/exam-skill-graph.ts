import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

/** The exam's shared graph written in the learner's language. */
export function findExamSkillGraph(key: GraphKey, db: TransactionClient = prisma) {
  return db.examSkillGraph.findUnique({ where: { blueprintLanguage: key } });
}

/** Every language the exam has a shared graph in. */
export async function listExamGraphLanguages(
  examBlueprintId: string,
  db: TransactionClient = prisma,
): Promise<string[]> {
  const rows = await db.examSkillGraph.findMany({
    select: { language: true },
    where: { examBlueprintId },
  });

  return rows.flatMap(({ language }) => (language ? [language] : []));
}

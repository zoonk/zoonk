import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

/** The exam's shared graph written in the learner's language. */
export function findExamSkillGraph(key: GraphKey, db: TransactionClient = prisma) {
  return db.orm.public.ExamSkillGraph.where(key).first();
}

/** Every language the exam has a shared graph in. */
export async function listExamGraphLanguages(
  examBlueprintId: string,
  db: TransactionClient = prisma,
): Promise<string[]> {
  const rows = await db.orm.public.ExamSkillGraph.where({ examBlueprintId })
    .select("language")
    .all();

  return rows.map(({ language }) => language);
}

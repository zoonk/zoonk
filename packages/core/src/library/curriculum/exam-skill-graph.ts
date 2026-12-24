import "server-only";
import { type TransactionClient, param, preparedRead, prisma } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

const readExamGraph = preparedRead(
  { examBlueprintId: param.uuid, language: param.language },
  (values) =>
    prisma.orm.public.ExamSkillGraph.where({
      examBlueprintId: values.examBlueprintId,
      language: values.language,
    }).prepared.first(),
);

/** The exam's shared graph written in the learner's language. */
export function findExamSkillGraph(key: GraphKey, db: TransactionClient = prisma) {
  return readExamGraph({ examBlueprintId: key.examBlueprintId, language: key.language }, db);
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

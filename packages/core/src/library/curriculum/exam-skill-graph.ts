import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

type GraphKey = { examBlueprintId: string; language: string };

/** A row the previous release wrote has no language yet: it is in its notice's. */
function examGraphIn({ examBlueprintId, language }: GraphKey) {
  return { OR: [{ language }, { examBlueprint: { language }, language: null }], examBlueprintId };
}

/** The exam's shared graph written in `language`, which is the language its skills are in. */
export function findExamSkillGraph(key: GraphKey, db: TransactionClient = prisma) {
  return db.examSkillGraph.findFirst({
    orderBy: { language: { nulls: "last", sort: "asc" } },
    where: examGraphIn(key),
  });
}

/** Every language the exam has a shared graph in. */
export async function listExamGraphLanguages(
  examBlueprintId: string,
  db: TransactionClient = prisma,
): Promise<string[]> {
  const rows = await db.examSkillGraph.findMany({
    select: { examBlueprint: { select: { language: true } }, language: true },
    where: { examBlueprintId },
  });

  return [...new Set(rows.map((row) => row.language ?? row.examBlueprint.language))];
}

import "server-only";
import { db } from "@zoonk/db";

export type ExamInLanguage = { examBlueprintId: string; language: string };

/**
 * Internal workflow bridge. A shared exam people study for whose own page isn't up yet, in each
 * language its plans are in; only one exam's when `examBlueprintId` is given. A learner's private
 * exam has no shared plan, so it's never here.
 */
export async function listExamsWithoutPage({
  examBlueprintId,
}: { examBlueprintId?: string } = {}): Promise<ExamInLanguage[]> {
  const graphs = await db.query.examSkillGraphs.findMany({
    columns: { examBlueprintId: true, language: true },
    where: {
      examBlueprint: { ownerId: { isNull: true }, visibility: "public" },
      ...(examBlueprintId && { examBlueprintId }),
    },
    with: {
      examBlueprint: {
        columns: {},
        with: { pages: { columns: { language: true }, where: { isPublished: true } } },
      },
    },
  });

  return graphs
    .filter(
      ({ examBlueprint, language }) =>
        !examBlueprint.pages.some((page) => page.language === language),
    )
    .map(({ language, ...exam }) => ({ examBlueprintId: exam.examBlueprintId, language }));
}

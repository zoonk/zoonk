import "server-only";
import { db } from "@zoonk/db";

export type ExamInLanguage = { examBlueprintId: string; language: string };

/**
 * Internal workflow bridge. A shared exam people study for whose own page isn't up yet, or is
 * up without its art, in each language its plans are in; only one goal's exam when `goalId` is given. A learner's private
 * exam has no shared plan, so it's never here.
 */
export async function listExamsWithoutPage({ goalId }: { goalId?: string } = {}): Promise<
  ExamInLanguage[]
> {
  const graphs = await db.query.examSkillGraphs.findMany({
    columns: { examBlueprintId: true, language: true },
    where: {
      examBlueprint: {
        ...(goalId && { goals: { id: goalId } }),
        ownerId: { isNull: true },
        visibility: "public",
      },
    },
    with: {
      examBlueprint: {
        columns: {},
        with: {
          pages: {
            columns: { language: true },
            where: { imageUrl: { isNotNull: true }, isPublished: true },
          },
        },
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

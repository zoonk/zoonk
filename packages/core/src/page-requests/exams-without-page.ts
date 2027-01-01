import "server-only";
import { db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";

export type ExamInLanguage = { examId: string; language: string };

/**
 * Internal workflow bridge. A shared exam people study for whose own page isn't up yet, has no art,
 * or was written before another of its jobs, phases or papers was read, in each language its plans
 * are in; only one goal's exam when `goalId` is given. A learner's private exam has no shared plan,
 * so it's never here.
 */
export async function listExamsWithoutPage({ goalId }: { goalId?: string } = {}): Promise<
  ExamInLanguage[]
> {
  const graphs = await db.query.examSkillGraphs.findMany({
    columns: { language: true },
    where: {
      examBlueprint: {
        ...(goalId && { goals: { id: goalId } }),
        ownerId: { isNull: true },
        visibility: "public",
      },
    },
    with: {
      examBlueprint: {
        columns: { examId: true },
        with: {
          exam: {
            columns: {},
            with: {
              pages: {
                columns: { language: true },
                where: {
                  detailsRunId: { isNotNull: true },
                  imageUrl: { isNotNull: true },
                  isPublished: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const owed = graphs
    .filter(
      ({ examBlueprint: { exam }, language }) =>
        !exam.pages.some((page) => page.language === language),
    )
    .map(({ examBlueprint: { examId }, language }) => ({ examId, language }));

  return uniqueBy(owed, ({ examId, language }) => `${examId}:${language}`);
}

import { type Goal, type TransactionClient, desc, sameAs } from "@zoonk/db";
import { type ExamChoice, isSamePick, readExamPicks } from "../../exams/choices/exam-choices";
import { type ExamEntry } from "../../library/exams/exam-entries";

type ExamGoal = Pick<Goal, "examBlueprintId"> & {
  examBlueprint: { roleKey: string } | null;
  plan: { settings: unknown } | null;
};

function hasPick({ goal, pick }: { goal: ExamGoal; pick: ExamChoice }): boolean {
  return readExamPicks(goal.plan?.settings).examChoices.some((choice) => isSamePick(choice, pick));
}

/** The same job can be read in two languages. */
function isOnEntry({ entry, goal }: { entry: ExamEntry; goal: ExamGoal }): boolean {
  return (
    goal.examBlueprint?.roleKey === entry.reading.roleKey &&
    (!entry.pick || hasPick({ goal, pick: entry.pick }))
  );
}

/**
 * The learner's goal on an exam: the newest one for the job, phase or paper in `entry`, or on any of
 * them without one. One still asking which opens for every entry, so nobody is left with two.
 */
export async function findExamGoal(
  db: TransactionClient,
  {
    entry,
    examId,
    organizationId,
    userId,
  }: { entry: ExamEntry | null; examId: string; organizationId: string | null; userId: string },
): Promise<string | null> {
  const goals = await db.query.goals.findMany({
    columns: { examBlueprintId: true, id: true },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      examId,
      kind: "exam",
      organizationId: sameAs(organizationId),
      status: "active",
      userId,
    },
    with: { examBlueprint: { columns: { roleKey: true } }, plan: { columns: { settings: true } } },
  });

  const found =
    goals.find((goal) => !entry || isOnEntry({ entry, goal })) ??
    goals.find((goal) => !goal.examBlueprintId);

  return found?.id ?? null;
}

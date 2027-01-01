import { type Goal, type TransactionClient, desc, sameAs } from "@zoonk/db";
import { type ExamChoice, isSamePick, readExamPicks } from "../../exams/choices/exam-choices";
import { type ExamEntry } from "../../library/exams/exam-entries";
import { translateEntry } from "./course-exam";

type ExamGoal = Pick<Goal, "examBlueprintId" | "language"> & {
  examBlueprint: { roleKey: string } | null;
  plan: { settings: unknown } | null;
};

function hasPick({ goal, pick }: { goal: ExamGoal; pick: ExamChoice }): boolean {
  return readExamPicks(goal.plan?.settings).examChoices.some((choice) => isSamePick(choice, pick));
}

/** The same job can be read in two languages, and a plan keeps its pick by the names in its own. */
async function isOnEntry(
  db: TransactionClient,
  { entry, examId, goal }: { entry: ExamEntry; examId: string; goal: ExamGoal },
): Promise<boolean> {
  if (goal.examBlueprint?.roleKey !== entry.reading.roleKey) {
    return false;
  }

  if (!entry.pick || hasPick({ goal, pick: entry.pick })) {
    return true;
  }

  const named = await translateEntry({ entry, examId, language: goal.language }, db);
  return Boolean(named?.pick && hasPick({ goal, pick: named.pick }));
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
    columns: { examBlueprintId: true, id: true, language: true },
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

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
    if (!entry || (await isOnEntry(db, { entry, examId, goal }))) {
      return goal.id;
    }
  }

  const found = goals.find((goal) => !goal.examBlueprintId);

  return found?.id ?? null;
}

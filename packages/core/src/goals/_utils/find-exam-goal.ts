import { type Goal, type TransactionClient, desc, sameAs } from "@zoonk/db";
import { isSamePick, readExamPicks } from "../../exams/choices/exam-choices";
import { type ExamEntry } from "../../library/exams/exam-entries";
import { translateEntry } from "./course-exam";

type ExamGoal = Pick<Goal, "examBlueprintId" | "language"> & {
  examBlueprint: { roleKey: string } | null;
  plan: { settings: unknown } | null;
};

/**
 * Whether the goal is for the entry, for another one, or still asks which. The same job can be read
 * in two languages, and a plan keeps its pick by the names in its own.
 */
async function readPlace(
  db: TransactionClient,
  { entry, examId, goal }: { entry: ExamEntry; examId: string; goal: ExamGoal },
): Promise<"asking" | "here" | "other"> {
  if (!goal.examBlueprint) {
    return "asking";
  }

  if (goal.examBlueprint.roleKey !== entry.reading.roleKey) {
    return "other";
  }

  if (!entry.pick) {
    return "here";
  }

  const named = await translateEntry({ entry, examId, language: goal.language }, db);
  const picks = [entry.pick, ...(named?.pick ? [named.pick] : [])];
  const { examChoices } = readExamPicks(goal.plan?.settings);

  if (examChoices.some((choice) => picks.some((pick) => isSamePick(choice, pick)))) {
    return "here";
  }

  const isAnswered = examChoices.some(({ group }) => picks.some((pick) => pick.group === group));
  return isAnswered ? "other" : "asking";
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

  let asking: string | null = null;

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
    const place = entry ? await readPlace(db, { entry, examId, goal }) : "here";

    if (place === "here") {
      return goal.id;
    }

    if (place === "asking") {
      asking ??= goal.id;
    }
  }

  return asking;
}

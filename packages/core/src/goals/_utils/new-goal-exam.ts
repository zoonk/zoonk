import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { findCountryExamId, isOtherCountryExam } from "../../library/exams/exam-country";
import { findExam } from "../../library/exams/find-exam";
import { type ExamPageOrigin } from "./create-goal-records";
import { type CardReading, readStoredUnderstanding } from "./goal-content-country";

type NewExamGoal = CardReading & { contentCountry: string | null; userId: string };

/** The exam the goal's card found, whichever of its jobs, phases or papers the learner wants. */
async function findCardExamId(
  tx: TransactionClient,
  { card, contentCountry, draft, userId }: NewExamGoal,
): Promise<string | null> {
  const { kind } = draft;

  if (kind !== "exam") {
    return null;
  }

  const understood = await readStoredUnderstanding({ card, draft, tx, userId });
  const examId = getString(understood, "examId");
  const exam = examId ? await findExam(examId, tx) : null;

  return exam?.visibility === "public" &&
    !isOtherCountryExam({ blueprint: exam, goal: { contentCountry, kind } })
    ? exam.id
    : null;
}

/**
 * The notice a new goal is on, and its exam. Alone, the exam says what the learner picks from, or
 * where a notice for their job is looked for.
 */
export async function resolveNewGoalExam(
  tx: TransactionClient,
  { examPage, ...goal }: NewExamGoal & { examPage?: ExamPageOrigin },
): Promise<{ examBlueprintId: string | null; examId: string | null }> {
  const { contentCountry, draft } = goal;

  const examBlueprintId = await findCountryExamId(tx, {
    contentCountry,
    examBlueprintId: draft.examBlueprintId,
    kind: draft.kind,
  });

  // The database keeps a goal on a notice in that notice's exam.
  const examId = examPage?.examId ?? (examBlueprintId ? null : await findCardExamId(tx, goal));
  return { examBlueprintId, examId };
}

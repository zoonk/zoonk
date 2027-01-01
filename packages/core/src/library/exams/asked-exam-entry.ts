import "server-only";
import { type Goal, type TransactionClient, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnsweredQuestions, isJobExam } from "../../view-models/onboarding/onboarding-steps";
import { readExamJob } from "./exam-job";
import { type ExamWithEntries, loadExamEntries } from "./load-exam-entries";

type AskedGoal = Pick<
  Goal,
  "details" | "examBlueprintId" | "examId" | "kind" | "language" | "planRevealedAt"
>;

/**
 * The exam whose jobs, phases or papers the learner is asked to pick from, because several were read
 * and nothing says which is theirs. Null once their notice is known, their plan was shown, or their
 * job's own question is still ahead.
 */
export async function loadAskedExam(
  goal: AskedGoal,
  client: TransactionClient = db,
): Promise<ExamWithEntries | null> {
  const { examBlueprintId, examId, kind, language, planRevealedAt } = goal;
  const details = isJsonObject(goal.details) ? goal.details : {};

  const asksJobFirst =
    isJobExam({ details, kind }) &&
    (readExamJob(goal) !== null || !getAnsweredQuestions(details).includes("target"));

  if (kind !== "exam" || !examId || examBlueprintId || planRevealedAt || asksJobFirst) {
    return null;
  }

  const exam = await loadExamEntries({ examId, language }, client);
  return exam && exam.readings.length > 1 ? exam : null;
}

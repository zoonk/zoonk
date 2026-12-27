import { startOnce } from "../_shared/run-token";
import { examPageWorkflow, getExamPageToken } from "./exam-page-workflow";
import { listExamsWithoutPageStep } from "./steps/page-request-steps";

/**
 * As a learner's goal publishes the courses it needs, the first plan for an exam publishes the
 * exam's own page. The daily sweep asks for every exam's, so a start that failed is made up for.
 */
export async function startExamPages(only?: { examBlueprintId: string }): Promise<number> {
  const exams = await listExamsWithoutPageStep(only);

  await Promise.all(
    exams.map((exam) => startOnce(examPageWorkflow, [exam], getExamPageToken(exam))),
  );

  return exams.length;
}

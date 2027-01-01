import { startOnce } from "../_shared/run-token";
import { examPageTopicsWorkflow, getExamPageTopicsToken } from "./exam-page-topics-workflow";
import { examPageWorkflow, getExamPageToken } from "./exam-page-workflow";
import { listExamPagesToOrderStep, listExamsWithoutPageStep } from "./steps/page-request-steps";

/**
 * As a learner's goal publishes the courses it needs, the first plan for an exam publishes the
 * exam's own page. The daily sweep asks for every exam's, so a start that failed is made up for.
 */
export async function startExamPages(only?: { goalId: string }): Promise<number> {
  const exams = await listExamsWithoutPageStep(only);

  await Promise.all(
    exams.map((exam) => startOnce(examPageWorkflow, [exam], getExamPageToken(exam))),
  );

  return exams.length;
}

/** Pages made before their topics' lessons had an order, or whose subjects got lessons since. */
export async function orderExamPages(): Promise<number> {
  const courseIds = await listExamPagesToOrderStep();

  await Promise.all(
    courseIds.map((courseId) =>
      startOnce(examPageTopicsWorkflow, [{ courseId }], getExamPageTopicsToken(courseId)),
    ),
  );

  return courseIds.length;
}

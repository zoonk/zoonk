import { type ExamPageToOrder } from "@zoonk/core/page-requests/exam-topics-to-order";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { orderTopics } from "../plans/topic-lessons";
import { expireExamPageStep, listExamTopicsToOrderStep } from "./steps/page-request-steps";

export function getExamPageTopicsToken(courseId: string): string {
  return `exam-page-topics:${courseId}`;
}

/** Orders the topics a plan started from this page opens on, then has the page read them again. */
export async function orderExamPageTopics({ courseId, examId }: ExamPageToOrder): Promise<void> {
  await orderTopics({ skillIds: await listExamTopicsToOrderStep(courseId), wait: "soon" });
  await deliverCourseContent(expireExamPageStep(examId));
}

export async function examPageTopicsWorkflow(page: ExamPageToOrder): Promise<void> {
  "use workflow";

  await orderExamPageTopics(page);
}

import { orderTopics } from "../plans/topic-lessons";
import { listExamTopicsToOrderStep } from "./steps/page-request-steps";

export function getExamPageTopicsToken(courseId: string): string {
  return `exam-page-topics:${courseId}`;
}

/** Orders the topics a plan started from this page opens on. */
export async function orderExamPageTopics(courseId: string): Promise<void> {
  await orderTopics({ skillIds: await listExamTopicsToOrderStep(courseId), wait: "soon" });
}

export async function examPageTopicsWorkflow({ courseId }: { courseId: string }): Promise<void> {
  "use workflow";

  await orderExamPageTopics(courseId);
}

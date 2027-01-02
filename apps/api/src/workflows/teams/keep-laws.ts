import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce } from "../_shared/run-token";
import { LAW_PAGES_TOKEN, lawPagesWorkflow } from "./law-pages-workflow";
import { keepLawTrainingsStep } from "./steps/law-page-steps";

export async function keepLaws(): Promise<void> {
  await deliverCourseContent(keepLawTrainingsStep());
  await startOnce(lawPagesWorkflow, [], LAW_PAGES_TOKEN);
}

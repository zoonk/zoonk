import { startOnce } from "../_shared/run-token";
import { LAW_PAGES_TOKEN, lawPagesWorkflow } from "./law-pages-workflow";
import { keepLawTrainingsStep } from "./steps/law-page-steps";

/** Our own courses on what laws ask, and the official pages they stand on. */
export async function keepLaws(): Promise<void> {
  await keepLawTrainingsStep();
  await startOnce(lawPagesWorkflow, [], LAW_PAGES_TOKEN);
}

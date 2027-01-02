import { forgetOwedChildrenStep } from "./steps/school-record-steps";

/** Ends what a family asked to delete and died halfway: until it's gone, nobody can put a hold on it. */
export async function schoolForgetWorkflow(): Promise<void> {
  "use workflow";

  await forgetOwedChildrenStep();
}

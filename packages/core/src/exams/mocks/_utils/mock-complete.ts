import { type MockPlan, countPlannedQuestions } from "../mock-plan";

/** `writing`: the learner has an unseen prompt for each written question the paper sits. */
export function isPaperComplete({
  missingRecordings = 0,
  plan,
  questions,
  writing,
}: {
  missingRecordings?: number;
  plan: MockPlan;
  questions: number;
  writing: boolean;
}) {
  return (
    plan.sections.length > 0 &&
    countPlannedQuestions(plan) === questions &&
    missingRecordings === 0 &&
    writing
  );
}

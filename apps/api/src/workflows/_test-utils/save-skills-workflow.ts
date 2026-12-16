import { saveGoalSkillsStep } from "../goals/steps/goal-curriculum-steps";

export async function saveSkillsWorkflow(input: Parameters<typeof saveGoalSkillsStep>[0]) {
  "use workflow";
  return saveGoalSkillsStep(input);
}

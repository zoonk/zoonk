import { planExamResearch, planSourceResearch } from "@zoonk/core/library/sources/plan-research";

export async function planExamResearchStep(
  input: Extract<Parameters<typeof planExamResearch>[0], { goal: unknown }>,
) {
  "use step";
  return planExamResearch(input);
}

export async function planSourceResearchStep(input: Parameters<typeof planSourceResearch>[0]) {
  "use step";
  return planSourceResearch(input);
}

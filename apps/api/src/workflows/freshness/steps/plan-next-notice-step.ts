import { planExamResearch } from "@zoonk/core/library/sources/plan-research";

export async function planNextNoticeStep(
  input: Extract<Parameters<typeof planExamResearch>[0], { identity: unknown }>,
) {
  "use step";
  return planExamResearch(input);
}

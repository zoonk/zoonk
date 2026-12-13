import { classifyChangingFacts } from "@zoonk/core/library/sources/plan-research";

export async function detectChangingFactsStep(input: Parameters<typeof classifyChangingFacts>[0]) {
  "use step";
  return classifyChangingFacts(input);
}

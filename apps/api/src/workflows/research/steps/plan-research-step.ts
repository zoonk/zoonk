import {
  planExamResearch,
  planRequestedExam,
  planSharedExamSearch,
  planSharedSourceSearch,
  planSourceResearch,
} from "@zoonk/core/library/sources/plan-research";

export async function planExamResearchStep(input: Parameters<typeof planExamResearch>[0]) {
  "use step";
  return planExamResearch(input);
}

export async function planRequestedExamStep(input: Parameters<typeof planRequestedExam>[0]) {
  "use step";
  return planRequestedExam(input);
}

export async function planSharedExamSearchStep(input: Parameters<typeof planSharedExamSearch>[0]) {
  "use step";
  return planSharedExamSearch(input);
}

export async function planSourceResearchStep(input: Parameters<typeof planSourceResearch>[0]) {
  "use step";
  return planSourceResearch(input);
}

export async function planSharedSourceSearchStep(
  input: Parameters<typeof planSharedSourceSearch>[0],
) {
  "use step";
  return planSharedSourceSearch(input);
}

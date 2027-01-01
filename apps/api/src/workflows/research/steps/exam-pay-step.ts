import { recordExamPay } from "@zoonk/core/library/exams/record-exam-pay";
import { researchExamPay } from "@zoonk/core/library/exams/research-exam-pay";

async function findExamPayStep(input: Parameters<typeof researchExamPay>[0]) {
  "use step";
  return researchExamPay(input);
}

async function recordExamPayStep(input: Parameters<typeof recordExamPay>[0]) {
  "use step";
  await recordExamPay(input);
}

export async function lookUpExamPay(input: Parameters<typeof findExamPayStep>[0]) {
  const lookup = await findExamPayStep(input);

  if (lookup) {
    await recordExamPayStep(lookup);
  }
}

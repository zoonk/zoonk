import { recordExamPay } from "@zoonk/core/library/exams/record-exam-pay";
import { confirmExamPay, researchExamPay } from "@zoonk/core/library/exams/research-exam-pay";

type LookupInput = Parameters<typeof researchExamPay>[0];

async function findExamPayStep(input: LookupInput) {
  "use step";
  return researchExamPay(input);
}

async function confirmExamPayStep(input: Parameters<typeof confirmExamPay>[0]) {
  "use step";
  return confirmExamPay(input);
}

async function recordExamPayStep(input: Parameters<typeof recordExamPay>[0]) {
  "use step";
  await recordExamPay(input);
}

export async function lookUpExamPay({ analytics, examBlueprintId }: LookupInput) {
  const found = await findExamPayStep({ analytics, examBlueprintId });
  const confirmed = found && (await confirmExamPayStep({ analytics, lookup: found }));

  if (confirmed) {
    await recordExamPayStep(confirmed);
  }
}

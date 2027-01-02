import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { recordExamPay } from "@zoonk/core/library/exams/record-exam-pay";
import {
  confirmExamPay,
  findUnreadablePay,
  researchExamPay,
} from "@zoonk/core/library/exams/research-exam-pay";

type LookupInput = Parameters<typeof researchExamPay>[0];

async function findExamPayStep(input: LookupInput) {
  "use step";
  return researchExamPay(input);
}

async function confirmExamPayStep(input: Parameters<typeof confirmExamPay>[0]) {
  "use step";
  return confirmExamPay(input);
}

async function findUnreadablePayStep(examBlueprintId: string) {
  "use step";
  return findUnreadablePay(examBlueprintId);
}

async function recordExamPayStep(input: Parameters<typeof recordExamPay>[0]) {
  "use step";
  await recordExamPay(input);
}

async function readExamPay({ analytics, examBlueprintId }: LookupInput) {
  const found = await findExamPayStep({ analytics, examBlueprintId });
  return found && confirmExamPayStep({ analytics, lookup: found });
}

/** A notice a reader can't answer for is recorded with no pay, and left until it changes. */
export async function lookUpExamPay({ analytics, examBlueprintId }: LookupInput) {
  const lookup = await readExamPay({ analytics, examBlueprintId }).catch((error: unknown) => {
    if (!isUnusableOutput(error)) {
      throw error;
    }

    return findUnreadablePayStep(examBlueprintId);
  });

  if (lookup) {
    await recordExamPayStep(lookup);
  }
}

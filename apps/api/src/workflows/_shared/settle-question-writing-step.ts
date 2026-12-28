import { settleQuestionWriting } from "@zoonk/core/entitlements/question-writing";

export async function settleQuestionWritingStep(
  input: Parameters<typeof settleQuestionWriting>[0],
): Promise<void> {
  "use step";

  await settleQuestionWriting(input);
}

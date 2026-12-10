import { settleTestOutPlans } from "@zoonk/core/learner/test-out/_utils/finish-test-out-plans";

export async function settleTestOutPlansStep(
  input: Parameters<typeof settleTestOutPlans>[0],
): Promise<void> {
  "use step";

  await settleTestOutPlans(input);
}

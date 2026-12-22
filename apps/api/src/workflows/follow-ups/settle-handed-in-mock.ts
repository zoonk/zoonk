import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import {
  gradeMockTypedAnswerStep,
  listMockTypedAnswersStep,
  settleMockStep,
} from "./steps/settle-mock-steps";

/**
 * A handed-in mock's typed answers that need a model, one call per step, then its settlement. The
 * row ends only once the settlement returns, so a failure leaves it owed.
 */
export async function settleHandedInMock(followUp: Extract<OwedFollowUp, { kind: "settleMock" }>) {
  const { input, userId } = followUp;
  const typed = await listMockTypedAnswersStep({ mockId: input.mockId, userId });

  await Promise.all(
    typed.map((itemId) => gradeMockTypedAnswerStep({ itemId, mockId: input.mockId, userId })),
  );

  await settleMockStep({ ...input, userId });
}

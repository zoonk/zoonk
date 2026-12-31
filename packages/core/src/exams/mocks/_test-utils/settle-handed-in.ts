import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { endFollowUp, listFollowUps } from "../../../follow-ups/follow-up-rows";
import { catchUpMockReplan } from "../../../plans/replan-after-mock";
import { finishMock } from "../finish-mock";
import { gradeMockTypedAnswer, listMockTypedAnswers } from "../grade-mock-typed-answers";
import { settleMock } from "../settle-mock";
import { submitMockSection } from "../submit-mock-section";

/** The plan follows the mocks that settled, as the workflow's next pass does. */
async function followSettledMocks(userId: string): Promise<void> {
  const owed = await listFollowUps(userId);

  for (const followUp of owed) {
    if (followUp.kind === "catchUpMockReplan") {
      // oxlint-disable-next-line no-await-in-loop -- One plan at a time, each ending its own row.
      await catchUpMockReplan({ goalId: followUp.input.goalId, userId });
      // oxlint-disable-next-line no-await-in-loop -- Ends the row only once its plan committed.
      await endFollowUp({ id: followUp.id, revision: followUp.revision });
    }
  }
}

/** Runs the learner's owed mock settlements, as the follow-ups workflow does after a hand-in. */
export async function settleHandedInMocks(userId: string): Promise<void> {
  const owed = await listFollowUps(userId);

  for (const followUp of owed) {
    if (followUp.kind === "settleMock") {
      const { mockId } = followUp.input;
      // oxlint-disable-next-line no-await-in-loop -- The workflow grades a paper's typed answers first.
      const typed = await listMockTypedAnswers({ mockId, userId });

      // oxlint-disable-next-line no-await-in-loop -- Each typed answer is its own model call.
      await Promise.all(typed.map((itemId) => gradeMockTypedAnswer({ itemId, mockId, userId })));
      // oxlint-disable-next-line no-await-in-loop -- The workflow settles one paper at a time.
      await settleMock({ ...followUp.input, userId });
      // oxlint-disable-next-line no-await-in-loop -- Ends the row only once its settlement committed.
      await endFollowUp({ id: followUp.id, revision: followUp.revision });
    }
  }

  await followSettledMocks(userId);
}

async function settleOwnerOf(id: string): Promise<void> {
  const mock = isUuid(id)
    ? await db.query.mockExams.findFirst({
        columns: { userId: true },
        where: { OR: [{ id }, { blockId: id }] },
      })
    : null;

  if (mock) {
    await settleHandedInMocks(mock.userId);
  }
}

/** A hand-in followed by the settlement it owes, for tests that read what the mock earned. */
export async function finishAndSettle(request: Parameters<typeof finishMock>[0]) {
  const outcome = await finishMock(request);
  await settleOwnerOf(request.blockId);
  return outcome;
}

export async function submitAndSettle(request: Parameters<typeof submitMockSection>[0]) {
  const outcome = await submitMockSection(request);
  await settleOwnerOf(request.blockId);
  return outcome;
}

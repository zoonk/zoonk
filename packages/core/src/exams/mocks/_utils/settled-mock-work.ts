import "server-only";
import { after } from "next/server";
import { trackLearnerEvents } from "../../../analytics/track-learner-event";
import { type FollowUp } from "../../../follow-ups/follow-up-contract";
import { type MockResult } from "../mock-contract";
import { readMockEssayText } from "./mock-answers";
import { getEssayItemIds } from "./mock-sections";
import { type MockSitting } from "./owned-mock";

/** Its essays' grades, owed at the hand-in: they're final then, and grade apart from the settlement. */
export function listHandInEssayWork({
  mock,
  timeZone,
}: {
  mock: MockSitting;
  timeZone: string;
}): FollowUp[] {
  const itemIds = mock.conditions.writingAdmissionId
    ? getEssayItemIds(mock.conditions).filter((itemId) =>
        readMockEssayText(mock.answers.find((answer) => answer.itemId === itemId)?.answer),
      )
    : [];

  return itemIds.length > 0
    ? [
        {
          input: { goalId: mock.goalId, itemIds, mockId: mock.id, timeZone },
          kind: "gradeMockEssays",
        },
      ]
    : [];
}

/** The work a settled mock owes: its next papers and the plan's replan, which read its answers. */
export function listSettledMockWork({
  mock,
  timeZone,
}: {
  mock: MockSitting;
  timeZone: string;
}): FollowUp[] {
  if (!mock.goalId || mock.conditions.purpose === "placement") {
    return [];
  }

  return [
    {
      input: { examBlueprintId: mock.examBlueprintId, goalId: mock.goalId, later: true },
      kind: "prepareMockSupply",
    },
    // After the mock counts as handed in, so the plan reads it as the latest one.
    { input: { goalId: mock.goalId, timeZone }, kind: "catchUpMockReplan" },
  ];
}

/** Analytics for a mock that settled, sent after the response. */
export function trackMockCompletion({ mock, result }: { mock: MockSitting; result: MockResult }) {
  after(() =>
    trackLearnerEvents({
      events: [
        {
          name: "Big Challenge Finished",
          properties: { correct: result.correct, questions: result.total },
        },
        {
          name: "Mock Exam Completed",
          properties: {
            correct: result.correct,
            exam_blueprint_id: mock.examBlueprintId,
            minutes: Math.round(result.minutesUsed),
            questions: result.total,
          },
        },
      ],
      goalId: mock.goalId,
      userId: mock.userId,
    }),
  );
}

import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { awardMilestonesIn } from "../../../milestones/award-milestones";
import { getAnswersEnergyDelta, scoreAnswers } from "../../../sessions/brain-power";
import { type Reached, getReached } from "../../../sessions/reached";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { creditActivity } from "../../../stats/credit-activity";
import { getPickOutcome } from "../../scoring/partial-credit";
import { type GradedQuestion } from "./grade-mock";
import { type MockSitting } from "./owned-mock";

/** Credits an anytime or placement mock at its hand-in, with the milestones that crossed, in `tx`. */
export async function creditAnytimeMock(
  tx: TransactionClient,
  {
    finishedAt,
    mock,
    questions,
    timeZone,
  }: {
    finishedAt: Date;
    mock: MockSitting;
    questions: readonly GradedQuestion[];
    timeZone: string;
  },
): Promise<Reached> {
  const right = questions.map(
    ({ grade }) => getPickOutcome({ answered: grade.answered, credit: grade.credit }) === "right",
  );

  const correct = right.filter(Boolean).length;
  const incorrect = questions.length - correct;

  const seconds = Math.round(
    questions.reduce((sum, question) => sum + question.durationMs, 0) / MS_PER_SECOND,
  );

  const { brainPower } = scoreAnswers({
    answers: right.map((isCorrect) => ({
      isCorrect,
      material: "new" as const,
      priorRightAnswers: 0,
    })),
  });

  const lock = await getCompletionEnergyContext({
    finishedAt,
    timeZone,
    transaction: tx,
    userId: mock.userId,
  });

  const { progress } = await creditActivity(tx, {
    lock,
    rows: [
      {
        brainPower,
        contentIds: { mockExamId: mock.id },
        correctAnswers: correct,
        energyDelta: getAnswersEnergyDelta({ correct, incorrect }),
        goalId: mock.goalId,
        incorrectAnswers: incorrect,
        kind: "mock",
        lessonKind: mock.conditions.purpose === "placement" ? "placementMock" : "anytimeMock",
        seconds,
        startedAt: mock.startedAt,
        titleSnapshot: null,
      },
    ],
    timeZone,
    userId: mock.userId,
  });

  await awardMilestonesIn(tx, { brainPower: progress.brainPower, userId: mock.userId });
  return getReached(progress);
}

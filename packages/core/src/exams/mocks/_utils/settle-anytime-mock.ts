import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { awardMilestones } from "../../../milestones/award-milestones";
import { getAnswersEnergyDelta, scoreAnswers } from "../../../sessions/brain-power";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { type ProgressChange, creditActivity } from "../../../stats/credit-activity";
import { type GradedMockAnswer } from "../mock-analysis";
import { type MockSitting } from "./owned-mock";

export async function settleAnytimeMock({
  graded,
  mock,
  timeZone,
}: {
  graded: readonly GradedMockAnswer[];
  mock: MockSitting;
  timeZone: string;
}): Promise<{ brainPower: ProgressChange; energy: ProgressChange } | null> {
  const correct = graded.filter((answer) => answer.outcome === "right").length;
  const incorrect = graded.length - correct;

  const seconds = Math.round(
    graded.reduce((sum, answer) => sum + answer.durationMs, 0) / MS_PER_SECOND,
  );

  const energyDelta = getAnswersEnergyDelta({ correct, incorrect });

  const { brainPower } = scoreAnswers({
    answers: graded.map((answer) => ({
      isCorrect: answer.outcome === "right",
      material: "new" as const,
      priorRightAnswers: 0,
    })),
  });

  const progress = await writeLearnerChange({ userId: mock.userId }, async (tx) => {
    const lock = await getCompletionEnergyContext({
      timeZone,
      transaction: tx,
      userId: mock.userId,
    });

    const settled = await tx.learningEvent.findFirst({
      select: { id: true },
      where: {
        contentIds: { equals: mock.id, path: ["mockExamId"] },
        kind: "mock",
        userId: mock.userId,
      },
    });

    if (settled) {
      return unchanged(null);
    }

    const credit = await creditActivity(tx, {
      lock,
      rows: [
        {
          brainPower,
          contentIds: { mockExamId: mock.id },
          correctAnswers: correct,
          energyDelta,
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

    return credit.progress;
  });

  if (progress) {
    await awardMilestones({ brainPower: progress.brainPower, userId: mock.userId });
  }

  return progress;
}

import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { savePlacementAttempt } from "./placement-attempt";
import { type readAttemptQuestions } from "./placement-attempt-questions";
import { type PlacementAttempt, type PlacementResult } from "./placement-attempt-record";

export type PlacementReceipt = ReturnType<typeof makeReceipt>["receipt"];

export async function storeFinishedResult({
  attempt,
  attemptQuestions,
  current,
  finish,
  now,
  tx,
}: {
  attempt: PlacementAttempt;
  attemptQuestions: ReturnType<typeof readAttemptQuestions>;
  current: Goal;
  finish: PlacementReceipt["finish"];
  now: Date;
  tx: TransactionClient;
}) {
  const first = attempt.search.topics?.find(
    (topic) => !attemptQuestions.startedPastSkillIds.includes(topic.id),
  );

  await savePlacementAttempt({
    goal: current,
    record: {
      attempt: null,
      result: {
        attemptId: attempt.id,
        chapter: first?.chapter ?? null,
        finish,
        finishedAt: now.toISOString(),
      },
    },
    tx,
  });
}

export function makeReceipt({
  attemptQuestions,
  heldUntilTomorrow,
  partLessonsSkipped,
  testedOutPlanItemIds,
}: {
  attemptQuestions: ReturnType<typeof readAttemptQuestions>;
  heldUntilTomorrow: boolean;
  partLessonsSkipped: number;
  testedOutPlanItemIds: string[];
}) {
  const finish: NonNullable<PlacementResult["finish"]> = {
    answered: attemptQuestions.answered,
    end: attemptQuestions.end,
    lessonsSkipped: partLessonsSkipped,
    unknowns: attemptQuestions.unknowns,
  };

  const receipt = {
    ...(heldUntilTomorrow && { heldUntilTomorrow: true as const }),
    finish,
    knownSkillIds: [] as string[],
    lessonsSkipped: partLessonsSkipped,
    part: 1,
    testedOutPlanItemIds,
  };

  return { finish, receipt };
}

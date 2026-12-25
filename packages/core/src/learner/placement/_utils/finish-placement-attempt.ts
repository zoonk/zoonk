import "server-only";
import { type Goal, type TransactionClient, foundRow } from "@zoonk/db";
import { testEventContext, trackTestEvents } from "../../../analytics/test-events";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../../cache/tags";
import { owePlanStartLessons } from "../../../follow-ups/owe-goal-lessons";
import { settleLearnerOnboardingMissions } from "../../../onboarding-missions/settle-onboarding-missions";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { placementPartReceipt } from "../../../plans/_utils/test-out-receipt";
import { recordTestOutChange } from "../../../plans/record-test-out-change";
import { unchanged, writeLearnerChange } from "../../_utils/write-learner-change";
import { type PlacementCompletion } from "./complete-placement";
import {
  type PlacementReceipt,
  makeReceipt,
  storeFinishedResult,
} from "./course-placement-receipt";
import { applyCourseStart } from "./course-start-items";
import { loadPlacementWithSummary } from "./load-placement-state";
import { readAttemptQuestions } from "./placement-attempt-questions";
import { type PlacementRecord, readPlacementAttempt } from "./placement-attempt-record";
import { loadCourseAnswers } from "./placement-evidence";
import { coursePreparationFailed } from "./placement-plan-build";
import { readPlacementChange } from "./placement-result";

function currentAttemptId(record: PlacementRecord) {
  return record.attempt?.id ?? record.result?.attemptId;
}

async function readCompletedCourseReceipt({
  goalId,
  part,
  result,
  tx,
}: {
  goalId: string;
  part: number;
  result: NonNullable<PlacementRecord["result"]>;
  tx: TransactionClient;
}) {
  const { attemptId, finish } = result;

  if (!finish || part !== 1) {
    return null;
  }

  const change = await readPlacementChange({ attemptId, db: tx, finish, goalId });
  const active = parsePlanChangePayload(change?.payload);

  const receipt: PlacementReceipt = {
    finish,
    knownSkillIds: [],
    lessonsSkipped: active.lessonsSkipped ?? 0,
    part: 1,
    testedOutPlanItemIds: active.planItemIds,
  };

  return receipt;
}

type FinishInput = {
  answered?: number;
  attemptId: string;
  goal: Goal;
  now: Date;
  part: number;
  timeZone: string;
  tx: TransactionClient;
};

async function savePart(input: FinishInput) {
  const { attemptId, goal, part, tx } = input;
  const goalId = goal.id;
  const current = foundRow(await tx.query.goals.findFirst({ where: { id: goalId } }));
  const record = readPlacementAttempt(current);

  if (currentAttemptId(record) !== attemptId) {
    return unchanged(null);
  }

  if (!record.attempt && record.result) {
    const receipt = await readCompletedCourseReceipt({ goalId, part, result: record.result, tx });
    return unchanged({ event: null, receipt });
  }

  return finishActivePart(input, current, record);
}

async function finishActivePart(
  { answered, attemptId, goal, now, part, timeZone, tx }: FinishInput,
  current: Goal,
  { attempt }: PlacementRecord,
) {
  const { id: goalId, userId } = goal;

  if (!attempt || part !== 1 || coursePreparationFailed(attempt)) {
    return unchanged(null);
  }

  const attempts = await loadCourseAnswers(attempt.id, userId, tx);
  const attemptQuestions = readAttemptQuestions({ attempt, attempts });

  if ((answered ?? attemptQuestions.answered) !== attemptQuestions.answered) {
    return unchanged(null);
  }

  const receiptKey = placementPartReceipt(
    attemptId,
    part,
    attemptQuestions.complete ? undefined : attemptQuestions.answered,
  );

  const { heldUntilTomorrow, partLessonsSkipped, testedOutPlanItemIds, sharedItemIds } =
    await applyCourseStart({
      goalId,
      lineSkillIds: attempt.search.topics?.map((topic) => topic.id),
      now,
      startedPastSkillIds: attemptQuestions.startedPastSkillIds,
      tx,
    });

  const { finish, receipt } = makeReceipt({
    attemptQuestions,
    heldUntilTomorrow,
    partLessonsSkipped,
    testedOutPlanItemIds,
  });

  await storeFinishedResult({ attempt, current, finish, now, tx });

  await recordTestOutChange({
    goalId,
    itemIds: [...testedOutPlanItemIds, ...sharedItemIds],
    lineSkillIds: attempt.search.topics?.map((topic) => topic.id),
    now,
    receipt: receiptKey,
    startedPastSkillIds: attemptQuestions.startedPastSkillIds,
    timeZone,
    tx,
    userId,
  });

  await owePlanStartLessons({ db: tx, goalId, userId });

  return {
    event: {
      name: "Test Finished" as const,
      properties: {
        ...testEventContext(current, {
          attemptId,
          part,
          parts: 1,
          questions: attemptQuestions.questions,
          test: "course",
        }),
        answered: finish.answered,
        duration_ms: attemptQuestions.durationMs,
        end: finish.end,
        lessons_skipped: finish.lessonsSkipped,
        levels_skipped: 0,
        parts_left: 0,
        unknowns: finish.unknowns,
      },
    },
    receipt,
  };
}

export async function finishPlacementAttempt({
  answered,
  attemptId,
  goal,
  part = 1,
  timeZone,
}: {
  answered?: number;
  attemptId: string;
  goal: Goal;
  part?: number;
  timeZone: string;
}): Promise<PlacementCompletion | null> {
  const { id: goalId, userId } = goal;
  const now = new Date();

  const finished = await writeLearnerChange({ planInputs: true, userId }, (tx) =>
    savePart({ answered, attemptId, goal, now, part, timeZone, tx }),
  );

  await settleLearnerOnboardingMissions({ userId });

  if (!finished?.receipt) {
    return null;
  }

  const { event, receipt: saved } = finished;

  if (event) {
    trackTestEvents(goal, [event]);
  }

  revalidateCacheTags([getGoalsCacheTag(userId)]);

  const { state } = await loadPlacementWithSummary({ goalId, userId });

  return {
    areas: state.areas,
    attempt: state.attempt,
    changeId: state.result?.changeId ?? null,
    complete: !state.attempt,
    finish: saved.finish,
    focusTest: null,
    ...(saved.heldUntilTomorrow && { heldUntilTomorrow: saved.heldUntilTomorrow }),
    knownSkillIds: saved.knownSkillIds,
    lessonsSkipped: state.result?.lessonsSkipped ?? saved.lessonsSkipped,
    result: state.result,
    testedOutPlanItemIds: saved.testedOutPlanItemIds,
  };
}

import "server-only";
import { type LearningEvent, type TransactionClient } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findOwnedGoal, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { publishLearnerAnswer } from "../../learner/record-learner-answer";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { grantGlasses } from "../../milestones/grant-glasses";
import { prefersGlasses } from "../../milestones/load-ceremony";
import { applySessionProgress } from "../../sessions/_utils/session-progress";
import { findWeekBeat } from "../../sessions/_utils/week-beat";
import { getAnswersEnergyDelta, scoreAnswers } from "../../sessions/brain-power";
import { withActivityMissionMoment } from "../../sessions/missions/activity-mission-result";
import { settleLearnerMissions } from "../../sessions/missions/settle-learner-missions";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { recordLearningEvent } from "../../stats/record-learning-event";
import { getSession } from "../../users/get-session";
import { countHeldReviewTake } from "./_utils/count-held-review-take";
import { findFinishedPronunciationRound } from "./_utils/finished-round";
import {
  type PronunciationRoundInput,
  type PronunciationRoundResult,
} from "./pronunciation-contract";

export type FinishPronunciationRoundResult =
  | { result: PronunciationRoundResult; status: "ready" }
  | { status: "invalid" | "notFound" | "unauthorized" };

type RoundAnswer = { answeredAt: Date; durationMs: number; isCorrect: boolean };
type AnswerEvents = Parameters<typeof publishLearnerAnswer>[0]["events"];

type RoundSettlement = {
  event: LearningEvent | null;
  events: AnswerEvents | null;
  progress: Awaited<ReturnType<typeof applySessionProgress>> | null;
};

async function settleRoundTakes({
  roundId,
  tx,
  userId,
}: {
  roundId: string;
  tx: TransactionClient;
  userId: string;
}) {
  const takes = await tx.spokenTake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { disputedAt: null, roundId, surface: "review", userId },
  });

  return takes.reduce<Promise<AnswerEvents | null>>(
    (previous, take) =>
      previous.then(async (events) => {
        const counted = await countHeldReviewTake(tx, take);
        return counted ? [...(events ?? []), ...counted.events] : events;
      }),
    Promise.resolve(null),
  );
}

function getRoundSeconds(answers: readonly RoundAnswer[]): number {
  const first = answers[0];
  const last = answers.at(-1);
  const spoken = answers.reduce((total, answer) => total + answer.durationMs, 0);

  if (!first || !last) {
    return 0;
  }

  const span = last.answeredAt.getTime() - first.answeredAt.getTime() + last.durationMs;

  return Math.round(Math.max(spoken, span) / MS_PER_SECOND);
}

function toRoundResult(
  event: Pick<LearningEvent, "brainPower" | "correctAnswers" | "incorrectAnswers">,
): Omit<
  PronunciationRoundResult,
  "ceremony" | "certificates" | "missionMoment" | "reached" | "week"
> {
  return {
    brainPower: event.brainPower,
    correct: event.correctAnswers,
    total: event.correctAnswers + event.incorrectAnswers,
  };
}

/** Retrying the same round returns its already-counted result. */
export async function finishPronunciationRound({
  input,
  roundId,
}: {
  input: PronunciationRoundInput;
  roundId: string;
}): Promise<FinishPronunciationRoundResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!isUuid(roundId)) {
    return { status: "notFound" };
  }

  const owned = await findOwnedGoal(input.goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const timeZone = getAnswerTimeZone({ goal: owned.goal, timeZone: input.timeZone });

  const settled = await writeLearnerChange<RoundSettlement>(
    { planInputs: true, userId },
    async (tx) => {
      const counted = await findFinishedPronunciationRound({ roundId, tx, userId });

      if (counted) {
        return unchanged({ event: counted, events: null, progress: null });
      }

      const events = await settleRoundTakes({ roundId, tx, userId });

      const answers = await tx.attempt.findMany({
        orderBy: { answeredAt: "asc" },
        select: { answeredAt: true, durationMs: true, isCorrect: true },
        where: { answer: { equals: roundId, path: ["roundId"] }, userId },
      });

      if (answers.length === 0) {
        const invalid = { event: null, events, progress: null };
        return events ? invalid : unchanged(invalid);
      }

      const correct = answers.filter((answer) => answer.isCorrect).length;
      const incorrect = answers.length - correct;
      const seconds = getRoundSeconds(answers);

      const { brainPower } = scoreAnswers({
        answers: answers.map((answer) => ({
          isCorrect: answer.isCorrect,
          material: "due" as const,
          priorRightAnswers: 0,
        })),
      });

      const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
      const energyDelta = getAnswersEnergyDelta({ correct, incorrect });

      const progress = await applySessionProgress(tx, {
        completion: true,
        delta: {
          brainPower,
          correctAnswers: correct,
          energyDelta,
          incorrectAnswers: incorrect,
          seconds,
        },
        lock,
        userId,
      });

      const glasses = await grantGlasses(tx, { glasses: "shutter", userId });

      const recorded = await recordLearningEvent(tx, {
        brainPower,
        contentIds: { pronunciationRoundId: roundId, ...(glasses && { glasses }) },
        correctAnswers: correct,
        endedAt: lock.completedAt,
        energyDelta,
        goalId: owned.goal.id,
        incorrectAnswers: incorrect,
        kind: "review",
        lessonKind: "pronunciationReview",
        seconds,
        startedAt: answers[0]?.answeredAt ?? lock.completedAt,
        timeZone,
        titleSnapshot: null,
        userId,
      });

      return { event: recorded, events, progress };
    },
  );

  if (settled.events) {
    publishLearnerAnswer({ events: settled.events, userId });
  }

  if (!settled.event) {
    return { status: "invalid" };
  }

  const source = { id: roundId, kind: "pronunciationRound" };

  const celebration = await celebrateProgress({
    preferredGlasses: prefersGlasses(settled.event.contentIds, "shutter"),
    progress: settled.progress,
    settleDay: () => settleLearnerMissions({ source, timeZone, userId }),
    userId,
  });

  revalidateCacheTags([getUserProgressCacheTag(userId)]);

  const [result, week] = await Promise.all([
    withActivityMissionMoment({
      result: { ...toRoundResult(settled.event), ...celebration },
      source,
      timeZone,
      userId,
    }),
    findWeekBeat({ activityId: settled.event.id, userId }),
  ]);

  return { result: { ...result, week }, status: "ready" };
}

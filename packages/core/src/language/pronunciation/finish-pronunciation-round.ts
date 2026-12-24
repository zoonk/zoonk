import "server-only";
import { type Attempt, type LearningEvent, type TransactionClient, and, jsonAt } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { toLearnerScope } from "../../learner/_utils/learner-scope";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { publishLearnerAnswer } from "../../learner/record-learner-answer";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { grantGlasses } from "../../milestones/grant-glasses";
import { prefersGlasses } from "../../milestones/load-ceremony";
import { trackActivityMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { toSiteResult } from "../../sessions/_utils/site-results";
import { findWeekBeat } from "../../sessions/_utils/week-beat";
import { getAnswersEnergyDelta, scoreAnswers } from "../../sessions/brain-power";
import { withActivityMissionMoment } from "../../sessions/missions/activity-mission-result";
import { settleLearnerMissions } from "../../sessions/missions/settle-learner-missions";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { type ProgressChange, creditActivity } from "../../stats/credit-activity";
import { getLearnerSession } from "../../users/get-session";
import { countHeldReviewTake } from "./_utils/count-held-review-take";
import { findFinishedPronunciationRound } from "./_utils/finished-round";
import {
  type PronunciationRoundInput,
  type PronunciationRoundResult,
} from "./pronunciation-contract";

export type FinishPronunciationRoundResult =
  | { result: PronunciationRoundResult; status: "ready" }
  | { status: "invalid" | "notFound" | "unauthorized" };

type RoundAnswer = Pick<Attempt, "answer" | "answeredAt" | "durationMs" | "isCorrect">;
type AnswerEvents = Parameters<typeof publishLearnerAnswer>[0]["events"];

type RoundSettlement = {
  event: LearningEvent | null;
  events: AnswerEvents | null;
  progress: { brainPower: ProgressChange; energy: ProgressChange } | null;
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
  const takes = await tx.orm.public.SpokenTake.where({
    disputedAt: null,
    roundId,
    surface: "review",
    userId,
  })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  return takes.reduce<Promise<AnswerEvents | null>>(
    (previous, take) =>
      previous.then(async (events) => {
        const counted = await countHeldReviewTake(tx, take);
        return counted ? [...(events ?? []), ...counted.events] : events;
      }),
    Promise.resolve(null),
  );
}

function finalTakes(takes: readonly RoundAnswer[]) {
  const words = new Map<string, RoundAnswer>();

  for (const take of takes) {
    const reviewId = getString(take.answer, "pronunciationReviewId");

    if (reviewId) {
      // A retake moves the word to its final position in the scoring streak.
      words.delete(reviewId);
      words.set(reviewId, take);
    }
  }

  return [...words.values()];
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
  "ceremony" | "certificates" | "missionMoment" | "onboardingMissions" | "reached" | "week"
> {
  return {
    brainPower: event.brainPower,
    correct: event.correctAnswers,
    total: event.correctAnswers + event.incorrectAnswers,
  };
}

/** Retrying the same round returns its already-counted result. */
async function runFinishPronunciationRound({
  input,
  roundId,
}: {
  input: PronunciationRoundInput;
  roundId: string;
}): Promise<FinishPronunciationRoundResult> {
  const session = await getLearnerSession();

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

  const timeZone = await getStudyTimeZone({ goal: owned.goal, timeZone: input.timeZone });

  const settled = await writeLearnerChange<RoundSettlement>(
    { planInputs: true, userId },
    async (tx) => {
      const counted = await findFinishedPronunciationRound({ roundId, tx, userId });

      if (counted) {
        return unchanged({ event: counted, events: null, progress: null });
      }

      const events = await settleRoundTakes({ roundId, tx, userId });

      const takes = await tx.orm.public.Attempt.where((row, tools) =>
        and(jsonAt(tools, row.answer, ["roundId"]).eq(roundId), row.userId.eq(userId)),
      )
        .orderBy([(row) => row.answeredAt.asc(), (row) => row.id.asc()])
        .select("answer", "answeredAt", "durationMs", "isCorrect")
        .all();

      const answers = finalTakes(takes);

      if (answers.length === 0) {
        const invalid = { event: null, events, progress: null };
        return events ? invalid : unchanged(invalid);
      }

      const correct = answers.filter((answer) => answer.isCorrect).length;
      const incorrect = answers.length - correct;
      const seconds = getRoundSeconds(takes);

      const { brainPower } = scoreAnswers({
        answers: answers.map((answer) => ({
          isCorrect: answer.isCorrect,
          material: "due" as const,
          priorRightAnswers: 0,
        })),
      });

      const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });
      const energyDelta = getAnswersEnergyDelta({ correct, incorrect });

      const glasses = await grantGlasses(tx, { glasses: "shutter", userId });

      const {
        events: [recorded],
        progress,
      } = await creditActivity(tx, {
        lock,
        rows: [
          {
            brainPower,
            contentIds: { pronunciationRoundId: roundId, ...(glasses && { glasses }) },
            correctAnswers: correct,
            energyDelta,
            goalId: owned.goal.id,
            incorrectAnswers: incorrect,
            kind: "review",
            lessonKind: "pronunciationReview",
            seconds,
            startedAt: takes[0]?.answeredAt ?? lock.completedAt,
            titleSnapshot: null,
          },
        ],
        timeZone,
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

  return { result: toSiteResult(toLearnerScope(session), { ...result, week }), status: "ready" };
}

/** Names every mission the activity finished, whichever of its writes settled it. */
export function finishPronunciationRound(input: Parameters<typeof runFinishPronunciationRound>[0]) {
  return trackActivityMissions(() => runFinishPronunciationRound(input));
}

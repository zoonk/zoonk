import "server-only";
import { type LearningEvent, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { adoptStudyZone } from "../../learner/_utils/goal-time-zone";
import { type LearnerScope, getLearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { trackActivityMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { completeDrillBlock } from "../../sessions/_utils/complete-drill-block";
import { STUDY_SESSION_INCLUDE } from "../../sessions/_utils/study-session-access";
import { getAnswersEnergyDelta, scoreAnswers } from "../../sessions/brain-power";
import { withActivityMissionMoment } from "../../sessions/missions/activity-mission-result";
import { settleLearnerMissions } from "../../sessions/missions/settle-learner-missions";
import { findActivityGoal, saveDayBeforeActivity } from "../../sessions/save-day-before-activity";
import { doneBeat } from "../../sessions/story-facts";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { type ProgressChange, creditActivity } from "../../stats/credit-activity";
import { findOwnedPattern } from "./get-mistake-pattern";
import {
  type MistakePatternPracticeInput,
  type MistakePatternPracticeResult,
  PATTERN_DRILL_SECONDS,
} from "./pattern-contract";

export type PracticeMistakePatternResult =
  | { result: MistakePatternPracticeResult; status: "ready" }
  | { status: "invalid" | "notFound" | "unauthorized" };

/**
 * The goal a drill counts for: the one that noticed its pattern, or the goal Today shows once that
 * one is paused, finished or removed, so one drill completes one goal's mission.
 */
async function findDrillGoalId({
  language,
  learner,
  ownerId,
}: {
  language: string;
  learner: LearnerScope;
  ownerId: string | null;
}): Promise<string | null> {
  const owner = ownerId
    ? await prisma.goal.findFirst({
        select: { id: true },
        where: { id: ownerId, status: "active" },
      })
    : null;

  if (owner) {
    return owner.id;
  }

  const goal = await findActivityGoal({ language, ...learner });
  return goal?.id ?? ownerId;
}

async function completePatternBlock(
  tx: TransactionClient,
  {
    event,
    now,
    patternId,
    progress,
    timeZone,
    userId,
  }: {
    event: Pick<
      LearningEvent,
      "brainPower" | "correctAnswers" | "goalId" | "id" | "incorrectAnswers"
    >;
    now: Date;
    patternId: string;
    progress: { brainPower: ProgressChange; energy: ProgressChange };
    timeZone: string;
    userId: string;
  },
) {
  const today = getDateInTimeZone({ date: now, timeZone });
  const yesterday = new Date(today.getTime() - MS_PER_DAY);

  const candidates = await tx.studySessionBlock.findMany({
    include: { session: { include: STUDY_SESSION_INCLUDE } },
    orderBy: [{ startedAt: { nulls: "last", sort: "desc" } }, { session: { localDate: "desc" } }],
    where: {
      kind: "practice",
      payload: { equals: patternId, path: ["patternId"] },
      session: { goalId: event.goalId, localDate: { in: [today, yesterday] }, userId },
      status: "active",
    },
  });

  const block = candidates.find(({ status }) => status === "active");

  if (!block) {
    return;
  }

  await completeDrillBlock(tx, {
    block,
    brainPower: event.brainPower,
    now,
    startedAt: block.startedAt ?? now,
    storyFacts: {
      ...progress,
      eventId: event.id,
      opening: doneBeat({
        brainPower: event.brainPower,
        completionId: block.id,
        correct: event.correctAnswers,
        taskKind: block.kind,
        total: event.correctAnswers + event.incorrectAnswers,
      }),
    },
    timeZone,
    userId,
  });
}

/** Reusing a `requestId` replays the already-counted drill. */
async function runPracticeMistakePattern({
  input,
  patternId,
}: {
  input: MistakePatternPracticeInput;
  patternId: string;
}): Promise<PracticeMistakePatternResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;
  const owned = await findOwnedPattern({ learner, patternId });

  if (!owned) {
    return { status: "notFound" };
  }

  const { content, row } = owned;

  if (content.drill.length === 0 || input.answers.length !== content.drill.length) {
    return { status: "invalid" };
  }

  const verdicts = content.drill.map(
    (question, index) => input.answers[index]?.trim() === question.answer.trim(),
  );

  const correct = verdicts.filter(Boolean).length;
  const repeated = row.practicedAt !== null;

  const { brainPower } = scoreAnswers({
    answers: verdicts.map((isCorrect) => ({
      isCorrect,
      material: repeated ? "repeat" : "new",
      priorRightAnswers: repeated ? 1 : 0,
    })),
  });

  const [goalId] = await Promise.all([
    findDrillGoalId({ language: row.language, learner, ownerId: row.goalId }),
    saveDayBeforeActivity({ language: row.language, timeZone: input.timeZone, ...learner }),
  ]);

  const incorrect = verdicts.length - correct;

  const counted = await writeLearnerChange({ userId }, async (tx) => {
    const timeZone = await adoptStudyZone(tx, {
      goalId,
      now: new Date(),
      timeZone: input.timeZone,
      userId,
    });

    const lock = await getCompletionEnergyContext({ timeZone, transaction: tx, userId });

    const earlier = await tx.learningEvent.findFirst({
      where: {
        AND: [
          { contentIds: { equals: input.requestId, path: ["patternDrillId"] } },
          { contentIds: { equals: row.id, path: ["mistakePatternId"] } },
        ],
        userId,
      },
    });

    if (earlier) {
      return unchanged({ event: earlier, progress: null, retry: true, timeZone });
    }

    const energyDelta = getAnswersEnergyDelta({ correct, incorrect });

    const {
      events: [recorded],
      progress,
    } = await creditActivity(tx, {
      lock,
      rows: [
        {
          brainPower,
          contentIds: { mistakePatternId: row.id, patternDrillId: input.requestId },
          correctAnswers: correct,
          energyDelta,
          goalId,
          incorrectAnswers: incorrect,
          kind: "questions",
          lessonKind: "patternDrill",
          seconds: PATTERN_DRILL_SECONDS,
          startedAt: lock.completedAt,
          titleSnapshot: row.title,
        },
      ],
      timeZone,
      userId,
    });

    await tx.mistakePattern.update({
      data: { practicedAt: lock.completedAt },
      where: { id: row.id },
    });

    await completePatternBlock(tx, {
      event: recorded,
      now: lock.completedAt,
      patternId: row.id,
      progress,
      timeZone,
      userId,
    });

    return { event: recorded, progress, retry: false, timeZone };
  });

  const { event, timeZone } = counted;
  const source = { id: event.id, kind: "patternDrill" };

  const celebration = await celebrateProgress({
    progress: counted.progress,
    settleDay: () => settleLearnerMissions({ source, timeZone, userId }),
    userId,
  });

  revalidateCacheTags([getUserProgressCacheTag(userId)]);

  if (!counted.retry) {
    await trackLearnerEvents({
      events: [
        { name: "Mistake Pattern Practiced", properties: { correct, questions: verdicts.length } },
      ],
      goalId: row.goalId,
      userId,
    });
  }

  return {
    result: await withActivityMissionMoment({
      result: {
        ...celebration,
        brainPower: event.brainPower,
        correct: event.correctAnswers,
        total: event.correctAnswers + event.incorrectAnswers,
      },
      source,
      timeZone,
      userId,
    }),
    status: "ready",
  };
}

/** Names every mission the activity finished, whichever of its writes settled it. */
export function practiceMistakePattern(input: Parameters<typeof runPracticeMistakePattern>[0]) {
  return trackActivityMissions(() => runPracticeMistakePattern(input));
}

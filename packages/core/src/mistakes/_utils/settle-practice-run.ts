import "server-only";
import { type LearningEvent, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { getLearnerLocalTime } from "../../learner/_utils/local-time";
import { completeDrillBlock } from "../../sessions/_utils/complete-drill-block";
import {
  type ProgressChange,
  type ProgressLock,
  applySessionProgress,
} from "../../sessions/_utils/session-progress";
import { getAnswersEnergyDelta, scoreAnswers } from "../../sessions/brain-power";
import { getReached } from "../../sessions/reached";
import { doneBeat, storyProgressSchema } from "../../sessions/story-facts";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { recordLearningEvent } from "../../stats/record-learning-event";
import {
  MISTAKE_PRACTICE_EVENT,
  type PracticeAnswer,
  getPracticeGlasses,
  getPracticeTime,
  loadCountedRuns,
  loadRecordedBlockPractice,
  matchRun,
  readFixedMistakeIds,
  toRunContentIds,
} from "./practice-runs";

const practiceStoryProgressSchema = z.array(storyProgressSchema);

type PracticeRunTotals = { brainPower: number; correct: number; seconds: number; total: number };

function getRunTotals({ answers, endedAt }: { answers: readonly PracticeAnswer[]; endedAt: Date }) {
  const { brainPower } = scoreAnswers({
    answers: answers.map((answer) => ({
      isCorrect: answer.isCorrect,
      material: "due" as const,
      priorRightAnswers: 0,
    })),
  });

  return {
    brainPower,
    correct: answers.filter((answer) => answer.isCorrect).length,
    ...getPracticeTime({ answers, endedAt }),
    total: answers.length,
  };
}

type SettleInput = {
  answers: PracticeAnswer[];
  goalId: string | null;
  timeZone: string;
  userId: string;
};

type WriteRunInput = Omit<SettleInput, "answers"> & {
  fresh: readonly PracticeAnswer[];
  lock: ProgressLock;
  run: Pick<LearningEvent, "brainPower" | "contentIds" | "id" | "seconds"> | null;
  runAnswers: readonly PracticeAnswer[];
};

function readStoryProgress(content: unknown) {
  return (
    practiceStoryProgressSchema.safeParse(isJsonObject(content) ? content.storyProgress : null)
      .data ?? []
  );
}

async function writeRun(
  tx: TransactionClient,
  { fresh, goalId, lock, run, runAnswers, timeZone, userId }: WriteRunInput,
): Promise<{
  progress: { brainPower: ProgressChange; energy: ProgressChange };
  result: PracticeRunTotals;
  runId: string;
  completedAt: Date;
  storyProgress: ReturnType<typeof readStoryProgress>;
}> {
  const totals = getRunTotals({ answers: runAnswers, endedAt: lock.completedAt });
  const correct = fresh.filter((answer) => answer.isCorrect).length;
  const incorrect = fresh.length - correct;
  const energyDelta = getAnswersEnergyDelta({ correct, incorrect });
  const brainPower = Math.max(0, totals.brainPower - (run?.brainPower ?? 0));
  const seconds = Math.max(0, totals.seconds - (run?.seconds ?? 0));

  const progress = await applySessionProgress(tx, {
    completion: run === null,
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

  const reached = getReached(progress);
  const prior = readStoryProgress(run?.contentIds);
  const storyProgress = reached.level || reached.energy !== null ? [...prior, progress] : prior;

  const counts = {
    contentIds: {
      ...toRunContentIds(runAnswers),
      ...(storyProgress.length > 0 && { storyProgress }),
    },
    correctAnswers: totals.correct,
    endedAt: lock.completedAt,
    incorrectAnswers: totals.total - totals.correct,
  };

  const result = {
    brainPower: (run?.brainPower ?? 0) + brainPower,
    correct: totals.correct,
    seconds: (run?.seconds ?? 0) + seconds,
    total: totals.total,
  };

  if (run) {
    await tx.learningEvent.update({
      data: {
        ...counts,
        brainPower: run.brainPower + brainPower,
        energyDelta: { increment: energyDelta },
        seconds: run.seconds + seconds,
        ...getLearnerLocalTime({ date: lock.completedAt, timeZone }),
      },
      where: { id: run.id },
    });

    return { completedAt: lock.completedAt, progress, result, runId: run.id, storyProgress };
  }

  const event = await recordLearningEvent(tx, {
    ...MISTAKE_PRACTICE_EVENT,
    ...counts,
    brainPower,
    energyDelta,
    goalId,
    seconds,
    startedAt: totals.startedAt,
    timeZone,
    titleSnapshot: null,
    userId,
  });

  return { completedAt: lock.completedAt, progress, result, runId: event.id, storyProgress };
}

/** Extends a single run row with uncounted answers; an unchanged finish replays its totals. */
export async function settleLockedPracticeRun(
  tx: TransactionClient,
  { answers, ...input }: SettleInput,
) {
  const lock = await getCompletionEnergyContext({
    timeZone: input.timeZone,
    transaction: tx,
    userId: input.userId,
  });

  const runs = await loadCountedRuns(tx, {
    since: answers[0]?.answeredAt ?? lock.completedAt,
    userId: input.userId,
  });

  const { fresh, run, runAnswers } = await matchRun(tx, { answers, runs, userId: input.userId });

  if (fresh.length === 0) {
    return {
      completedAt: run?.endedAt ?? null,
      counted: false,
      progress: null,
      result: {
        brainPower: run?.brainPower ?? 0,
        correct: run?.correctAnswers ?? 0,
        seconds: run?.seconds ?? 0,
        total: (run?.correctAnswers ?? 0) + (run?.incorrectAnswers ?? 0),
      },
      runAnswers,
      runId: run?.id ?? null,
      storyProgress: readStoryProgress(run?.contentIds),
    };
  }

  const recorded = await writeRun(tx, { ...input, fresh, lock, run, runAnswers });
  return { counted: true, runAnswers, ...recorded };
}

type SettledPracticeRun = Awaited<ReturnType<typeof settleLockedPracticeRun>>;

export function getPracticeStoryOpening({
  answers,
  completionId,
  settled,
}: {
  answers: readonly PracticeAnswer[];
  completionId: string;
  settled: SettledPracticeRun;
}) {
  const { result, runAnswers, runId } = settled;

  const practiced = [
    ...new Map([...runAnswers, ...answers].map((answer) => [answer.id, answer])).values(),
  ];

  return {
    ...doneBeat({
      brainPower: result.brainPower,
      completionId,
      correct: practiced.filter(({ isCorrect }) => isCorrect).length,
      seconds: runId ? result.seconds : null,
      taskKind: "practice",
      total: practiced.length,
    }),
    mistakesFixed: new Set(practiced.flatMap(({ answer }) => readFixedMistakeIds(answer))).size,
  };
}

export async function settleMistakePracticeBlock(
  tx: TransactionClient,
  {
    block,
    goalId,
    settledBySkip,
    timeZone,
    userId,
  }: Omit<SettleInput, "answers"> & { block: StudySessionBlock; settledBySkip?: true },
) {
  const answers = await loadRecordedBlockPractice(tx, block, userId);

  if (settledBySkip && answers.length === 0) {
    return null;
  }

  const settled = await settleLockedPracticeRun(tx, { answers, goalId, timeZone, userId });

  return completeDrillBlock(tx, {
    block,
    now: new Date(),
    settledBySkip,
    storyFacts: {
      brainPower: { after: 0, before: 0 },
      energy: { after: 0, before: 0 },
      glasses: getPracticeGlasses(answers),
      eventId: settled.runId ?? undefined,
      opening: getPracticeStoryOpening({ answers, completionId: block.id, settled }),
      progress: settled.storyProgress,
    },
    timeZone,
    userId,
  });
}

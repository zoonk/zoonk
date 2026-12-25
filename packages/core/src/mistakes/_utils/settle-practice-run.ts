import "server-only";
import { type LearningEvent, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { playedTurns } from "../../lesson-player/lesson-run";
import { completeDrillBlock } from "../../sessions/_utils/complete-drill-block";
import { getAnswersEnergyDelta, scoreAnswers } from "../../sessions/brain-power";
import { getReached } from "../../sessions/reached";
import { doneBeat, storyProgressSchema } from "../../sessions/story-facts";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import {
  type ProgressChange,
  type ProgressLock,
  creditActivity,
} from "../../stats/credit-activity";
import { mergeLearningEventContentIds } from "../../stats/record-learning-event";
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
  run: Pick<LearningEvent, "brainPower" | "contentIds" | "endedAt" | "id" | "seconds"> | null;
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

  const outcome = {
    brainPower,
    contentIds: toRunContentIds(runAnswers),
    correctAnswers: correct,
    energyDelta,
    incorrectAnswers: incorrect,
    seconds,
  };

  const {
    events: [event],
    progress,
  } = await creditActivity(tx, {
    lock,
    rows: [
      run
        ? { ...outcome, endedAt: run.endedAt, id: run.id }
        : {
            ...MISTAKE_PRACTICE_EVENT,
            ...outcome,
            goalId,
            startedAt: totals.startedAt,
            titleSnapshot: null,
          },
    ],
    timeZone,
    userId,
  });

  const reached = getReached(progress);
  const prior = readStoryProgress(run?.contentIds);
  const storyProgress = reached.level || reached.energy !== null ? [...prior, progress] : prior;

  if (storyProgress.length > 0) {
    await mergeLearningEventContentIds(tx, event.id, { storyProgress });
  }

  const result = {
    brainPower: (run?.brainPower ?? 0) + brainPower,
    correct: totals.correct,
    seconds: (run?.seconds ?? 0) + seconds,
    total: totals.total,
  };

  return { completedAt: lock.completedAt, progress, result, runId: event.id, storyProgress };
}

/** A run stays on the learner-local day it was counted on; answers after midnight start a new one. */
function getRunToExtend<Run extends { localDate: Date }>({
  fresh,
  lock,
  run,
  runAnswers,
}: {
  fresh: readonly PracticeAnswer[];
  lock: ProgressLock;
  run: Run | null;
  runAnswers: readonly PracticeAnswer[];
}) {
  return run?.localDate.getTime() === lock.completionDate.getTime()
    ? { run, runAnswers }
    : { run: null, runAnswers: fresh };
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

  const recorded = await writeRun(tx, {
    ...input,
    fresh,
    lock,
    ...getRunToExtend({ fresh, lock, run, runAnswers }),
  });

  return { counted: true, runAnswers, ...recorded };
}

type SettledPracticeRun = Awaited<ReturnType<typeof settleLockedPracticeRun>>;

function practiceMark({ answer, isCorrect }: PracticeAnswer) {
  if (isJsonObject(answer) && answer.dontKnow === true) {
    return "skipped" as const;
  }

  return isCorrect ? ("right" as const) : ("wrong" as const);
}

export function getPracticeStoryOpening({
  answers,
  completionId,
  settled,
}: {
  answers: readonly PracticeAnswer[];
  completionId: string;
  settled: SettledPracticeRun;
}) {
  const { result, runAnswers } = settled;

  const practiced = [
    ...new Map([...runAnswers, ...answers].map((answer) => [answer.id, answer])).values(),
  ];

  // Every screen of a hands-on practice ends right, so no count says it was wrong.
  const counted = practiced.filter(
    ({ answer }) => !playedTurns(lessonStepAnswerSchema.safeParse(answer).data),
  );

  return {
    ...doneBeat({
      brainPower: result.brainPower,
      completionId,
      correct: counted.filter(({ isCorrect }) => isCorrect).length,
      taskKind: "practice",
      total: counted.length,
    }),
    marks: counted.map((answer) => practiceMark(answer)),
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
    brainPower: settled.result.brainPower,
    now: new Date(),
    settledBySkip,
    storyFacts: {
      brainPower: { after: 0, before: 0 },
      energy: { after: 0, before: 0 },
      eventId: settled.runId ?? undefined,
      glasses: getPracticeGlasses(answers),
      opening: getPracticeStoryOpening({ answers, completionId: block.id, settled }),
      progress: settled.storyProgress,
    },
    timeZone,
    userId,
  });
}

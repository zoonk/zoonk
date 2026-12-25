import { type Attempt, type MistakeCause } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const ATTEMPT_WINDOW_DAYS = 28;
const MAX_COUNTED_ANSWERS = 6;
const REQUIRED_MISSES = 2;
const REQUIRED_MISS_SHARE = 0.5;
const RIGHT_DAYS_TO_RECOVER = 2;
const SECOND_TAKE_DELAY_DAYS = 7;
const REPLAY_STAGE_WINDOW_DAYS = 60;

export const TEACHING_MISS_CAUSES: readonly MistakeCause[] = ["gap", "trap"];

export type SkillSignalAttempt = Pick<
  Attempt,
  "answeredAt" | "id" | "isCorrect" | "itemId" | "localDate" | "mockExamId" | "stepId"
>;

export type SkillTeachingHistory = {
  helpedAt: Date | null;
  replayedAt: Date | null;
  secondTakeAt: Date | null;
};

export type SkillMistakeSignal = SkillTeachingHistory & {
  dueSecondTake: boolean;
  latestMiss: SkillSignalAttempt | null;
  stuck: boolean;
};

export function getSkillSignalWindowStart(now: Date): Date {
  return new Date(now.getTime() - ATTEMPT_WINDOW_DAYS * MS_PER_DAY);
}

function recentCounts(attempts: readonly SkillSignalAttempt[]) {
  const questionsByDay = new Set<string>();

  const recent = attempts.toSorted(
    (first, second) =>
      second.answeredAt.getTime() - first.answeredAt.getTime() || second.id.localeCompare(first.id),
  );

  return recent
    .filter((attempt) => {
      const question = attempt.stepId ?? attempt.itemId ?? attempt.id;
      const key = `${attempt.localDate.getTime()}:${question}`;

      if (questionsByDay.has(key)) {
        return false;
      }

      questionsByDay.add(key);
      return true;
    })
    .slice(0, MAX_COUNTED_ANSWERS);
}

function activeEpisode(recent: readonly SkillSignalAttempt[]) {
  const rightDays = new Set<number>();
  const rightRun = { start: 0 };

  for (const [index, attempt] of recent.entries()) {
    if (attempt.isCorrect) {
      if (rightDays.size === 0) {
        rightRun.start = index;
      }

      rightDays.add(attempt.localDate.getTime());

      if (rightDays.size >= RIGHT_DAYS_TO_RECOVER) {
        return recent.slice(0, rightRun.start);
      }
    } else {
      rightDays.clear();
    }
  }

  return recent;
}

function hasRepeatedMisses(misses: readonly SkillSignalAttempt[]): boolean {
  const days = new Set(misses.map((miss) => miss.localDate.getTime()));
  const mockQuestions = new Map<string, Set<string>>();

  if (days.size >= REQUIRED_MISSES) {
    return true;
  }

  for (const { itemId, mockExamId } of misses) {
    if (mockExamId && itemId) {
      const questions = mockQuestions.get(mockExamId) ?? new Set<string>();
      questions.add(itemId);
      mockQuestions.set(mockExamId, questions);
    }
  }

  return [...mockQuestions.values()].some((questions) => questions.size >= REQUIRED_MISSES);
}

export function getSkillMistakeSignal({
  attempts,
  history,
}: {
  attempts: readonly SkillSignalAttempt[];
  history: SkillTeachingHistory;
}): SkillMistakeSignal {
  const { replayedAt, secondTakeAt } = history;
  const recent = recentCounts(attempts);
  const episode = activeEpisode(recent);
  const misses = episode.filter((attempt) => !attempt.isCorrect);
  const recentMisses = recent.filter((attempt) => !attempt.isCorrect);
  const latestMiss = recentMisses[0] ?? null;

  const stuck =
    hasRepeatedMisses(misses) && recentMisses.length >= recent.length * REQUIRED_MISS_SHARE;

  const replayAge =
    replayedAt && latestMiss ? latestMiss.answeredAt.getTime() - replayedAt.getTime() : null;

  const recentReplay =
    replayAge !== null && replayAge >= 0 && replayAge <= REPLAY_STAGE_WINDOW_DAYS * MS_PER_DAY;

  return {
    ...history,
    dueSecondTake:
      stuck && !secondTakeAt && recentReplay && replayAge >= SECOND_TAKE_DELAY_DAYS * MS_PER_DAY,
    latestMiss,
    stuck,
  };
}

import { interleave } from "@zoonk/utils/interleave";
import { listCoreLessonItems } from "../plans/_utils/core-lessons";
import { type PathItem } from "../plans/path/path-item";

/** How many questions the Trickster's fight aims for. It asks what it has, down to the fewest. */
export const FIGHT_QUESTIONS = 7;

export const MIN_FIGHT_QUESTIONS = 5;

export const PASS_SHARE = 0.7;

export const REINFORCEMENT_LESSONS = 2;

export const CHECKPOINT_MINUTES_PER_QUESTION = 1.5;

export function getPassMark(questions: number): number {
  return Math.ceil(questions * PASS_SHARE);
}

/** Reserves the full size when missing questions will be written on Start. */
export function getPlannedQuestions(available: number, target = FIGHT_QUESTIONS): number {
  return available < MIN_FIGHT_QUESTIONS ? target : available;
}

export function hasPassedCheckpoint({
  correct,
  passMark,
}: {
  correct: number;
  passMark: number;
}): boolean {
  return correct >= passMark;
}

export type CheckpointItemCandidate = {
  hasMisconceptions: boolean;
  id: string;
  seen: boolean;
  skillId: string;
};

function rankCandidate(candidate: CheckpointItemCandidate): number {
  const trapRank = candidate.hasMisconceptions ? 0 : 2;
  const seenRank = candidate.seen ? 1 : 0;

  return trapRank + seenRank;
}

export function selectCheckpointItems({
  candidates,
  skillIds,
  target = FIGHT_QUESTIONS,
}: {
  candidates: readonly CheckpointItemCandidate[];
  target?: number;
  skillIds: readonly string[];
}): string[] {
  const perSkill = skillIds.map((skillId) =>
    candidates
      .filter((candidate) => candidate.skillId === skillId)
      .toSorted((a, b) => rankCandidate(a) - rankCandidate(b)),
  );

  return interleave(perSkill)
    .slice(0, target)
    .map((candidate) => candidate.id);
}

type FightLesson = Pick<
  PathItem,
  "chapterId" | "id" | "kind" | "lessonId" | "lessons" | "skillId" | "stageId"
>;

/**
 * Leaves out a skill whose first lessons come after the stage the fight follows, so it never asks what nobody
 * taught yet, unless that's every skill it could ask about. `visited` skills always stay.
 */
export function listTaughtSkills({
  graphSkills,
  items,
  skillIds,
  stageId,
  visited = new Set(),
}: {
  graphSkills: readonly { lessons: number; skillId: string }[];
  items: readonly FightLesson[];
  skillIds: readonly string[];
  stageId: number | null;
  /** An exam's topics the fight's stages were on: a first visit teaches what a topic needs most. */
  visited?: ReadonlySet<string>;
}): string[] {
  const after = new Set(items.slice(items.findLastIndex((item) => item.stageId === stageId) + 1));
  const core = listCoreLessonItems({ graphSkills, items });

  const taught = skillIds.filter(
    (skillId) => visited.has(skillId) || !(core.get(skillId) ?? []).some((item) => after.has(item)),
  );

  return taught.length > 0 ? taught : [...skillIds];
}

/**
 * The order a fight asks about skills in: a turn for each chapter, and in each one the skills with
 * a mistake first, then the ones never asked.
 */
export function orderFightSkills({
  chapters,
  missed,
  seen,
}: {
  chapters: readonly (readonly string[])[];
  missed: ReadonlySet<string>;
  seen: ReadonlySet<string>;
}): string[] {
  const rank = (skillId: string) => {
    if (missed.has(skillId)) {
      return 0;
    }

    return seen.has(skillId) ? 2 : 1;
  };

  return [
    ...new Set(interleave(chapters.map((skills) => skills.toSorted((a, b) => rank(a) - rank(b))))),
  ];
}

/** Write questionsPerSkill for each skillId until it holds target; skip skills already at target. */
export type ChallengeQuestionWrite = {
  questionsPerSkill: number;
  skillIds: string[];
  target: number;
};

export function countWrittenQuestions(writes: readonly ChallengeQuestionWrite[]): number {
  return writes.reduce((sum, write) => sum + write.questionsPerSkill * write.skillIds.length, 0);
}

/** Input order breaks ties between equally short skills. */
export function planChallengeWrites(
  counts: readonly { questions: number; skillId: string }[],
  target = FIGHT_QUESTIONS,
): ChallengeQuestionWrite[] {
  const total = counts.reduce((sum, count) => sum + count.questions, 0);
  const written = new Map(counts.map((count) => [count.skillId, 0]));

  const held = (count: { questions: number; skillId: string }) =>
    count.questions + (written.get(count.skillId) ?? 0);

  for (let missing = target - total; missing > 0 && counts.length > 0; missing -= 1) {
    const fewest = counts.reduce((low, count) => (held(count) < held(low) ? count : low));
    written.set(fewest.skillId, (written.get(fewest.skillId) ?? 0) + 1);
  }

  const writing = counts.filter((count) => (written.get(count.skillId) ?? 0) > 0);
  const groups = Map.groupBy(writing, (count) => written.get(count.skillId) ?? 0);

  return [...groups].map(([questionsPerSkill, group]) => ({
    questionsPerSkill,
    skillIds: group.map((count) => count.skillId),
    target: Math.max(...group.map((count) => held(count))),
  }));
}

export function getMissedSkills(
  answers: readonly { isCorrect: boolean; skillId: string | null }[],
): string[] {
  const misses = answers.flatMap((answer) =>
    !answer.isCorrect && answer.skillId ? [answer.skillId] : [],
  );

  return [...new Set(misses)]
    .map((skillId) => ({ count: misses.filter((miss) => miss === skillId).length, skillId }))
    .toSorted((a, b) => b.count - a.count)
    .map((entry) => entry.skillId);
}

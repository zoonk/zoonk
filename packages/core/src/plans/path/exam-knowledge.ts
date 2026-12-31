import { getSkillArea } from "./graph-areas";
import { type PlanGraph } from "./plan-state";

/** Taken nearly at their word: Review asks about it from the first days, and a miss brings it back. */
const SAID_KNOWN = 0.9;

/** How many answers nobody could guess weigh as much as what was believed before them. */
const SUBJECT_BELIEF = 5;
const TOPIC_BELIEF = 3;

const PROVEN_ANSWERS = 3;
const PROVEN_CHANCE = 0.01;

/** From here on the order puts a topic off as known, so a few answers of its own have to back it. */
const TAKEN_AS_KNOWN = 0.5;

/** The first unaided answer to a question on a topic this plan hadn't taught yet. */
export type UntaughtAnswer = {
  /** The chance of getting it right without knowing it. */
  chance: number;
  isCorrect: boolean;
  skillId: string;
};

export type ExamKnowledge = {
  /** How much of each topic the learner knows without this plan's lessons, from 0 to 1. */
  known: ReadonlyMap<string, number>;
  /** Topics answered right too often to be luck, with no miss since. */
  proven: ReadonlySet<string>;
  /** Topics taken as known on too few answers of their own to be sure. */
  unproven: ReadonlySet<string>;
};

function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}

function believe({
  answers,
  before,
  weight,
}: {
  answers: readonly UntaughtAnswer[];
  before: number;
  weight: number;
}): number {
  const shown = sum(answers.map(({ chance, isCorrect }) => Number(isCorrect) - chance));
  const told = sum(answers.map(({ chance }) => 1 - chance));

  return Math.min(1, Math.max(0, (weight * before + shown) / (weight + told)));
}

/** Oldest first. The same proof takes more answers in a true-or-false paper than in one of five options. */
export function isProven(answers: readonly Omit<UntaughtAnswer, "skillId">[]): boolean {
  const right = answers.slice(answers.findLastIndex(({ isCorrect }) => !isCorrect) + 1);
  const luck = right.reduce((product, { chance }) => product * chance, 1);

  return right.length >= PROVEN_ANSWERS && luck <= PROVEN_CHANCE;
}

/**
 * What the learner knows already: what they said at the start, moved by their answers on topics the
 * plan hadn't taught. Answers about what it did teach say how the lesson went, and coming back to a
 * topic counts for less already, so reading them would hold the same progress against it twice.
 */
export function readExamKnowledge({
  answers,
  graph,
  knownAreas,
}: {
  /** Oldest first. */
  answers: readonly UntaughtAnswer[];
  graph: PlanGraph;
  /** The subjects the learner said they know. */
  knownAreas: ReadonlySet<string>;
}): ExamKnowledge {
  const areas = new Map(graph.skills.map((skill) => [skill.skillId, getSkillArea(skill)]));
  const bySkill = Map.groupBy(answers, ({ skillId }) => skillId);
  const byArea = Map.groupBy(answers, ({ skillId }) => areas.get(skillId));

  const subjects = new Map(
    [...new Set(areas.values())].map((area) => [
      area,
      believe({
        answers: byArea.get(area) ?? [],
        before: knownAreas.has(area) ? SAID_KNOWN : 0,
        weight: SUBJECT_BELIEF,
      }),
    ]),
  );

  const known = new Map(
    [...areas].map(([skillId, area]) => [
      skillId,
      believe({
        answers: bySkill.get(skillId) ?? [],
        before: subjects.get(area) ?? 0,
        weight: TOPIC_BELIEF,
      }),
    ]),
  );

  const isUnproven = ([skillId, belief]: [string, number]) =>
    belief >= TAKEN_AS_KNOWN && (bySkill.get(skillId)?.length ?? 0) < PROVEN_ANSWERS;

  return {
    known,
    proven: new Set([...bySkill].flatMap(([id, own]) => (isProven(own) ? [id] : []))),
    unproven: new Set([...known].flatMap((topic) => (isUnproven(topic) ? [topic[0]] : []))),
  };
}

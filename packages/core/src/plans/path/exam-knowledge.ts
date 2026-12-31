import { getSkillArea } from "./graph-areas";
import { type PlanGraph } from "./plan-state";

/** Taken nearly at their word: Review asks about it from the first days, and a miss brings it back. */
const SAID_KNOWN = 0.9;

/** How many answers nobody could guess weigh as much as what was believed before them. */
const SUBJECT_BELIEF = 5;
const TOPIC_BELIEF = 3;

const PROVEN_ANSWERS = 3;
const PROVEN_CHANCE = 0.01;

/** From here on a topic may well be known, so answers of its own have to prove it. */
const MAY_BE_KNOWN = 0.5;

/** Of a subject a learner never spoke of nothing is known, and one miss says enough. */
const UNSPOKEN = { before: MAY_BE_KNOWN, weight: 1 };

/** The first unaided answer to a question on a topic this plan hadn't taught yet. */
export type UntaughtAnswer = {
  answeredAt: Date;
  /** The chance of getting it right without knowing it. */
  chance: number;
  isCorrect: boolean;
  skillId: string;
};

export type ExamKnowledge = {
  /** How much of each topic the learner knows without this plan's lessons, from 0 to 1. */
  known: ReadonlyMap<string, number>;
  proven: ReadonlySet<string>;
  /** Topics the learner may know, which their own answers haven't proven yet. */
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

/**
 * Whether right answers, each with its chance of being a guess, are too many to be luck. The same
 * proof takes more of them in a true-or-false paper than in one of five options.
 */
export function isPastLuck(chances: readonly number[]): boolean {
  return (
    chances.length >= PROVEN_ANSWERS &&
    chances.reduce((luck, chance) => luck * chance, 1) <= PROVEN_CHANCE
  );
}

/** Any miss since, even once the plan taught the topic, takes back what earlier answers proved. */
export function isProven({
  answers,
  missedAt,
}: {
  answers: readonly Omit<UntaughtAnswer, "skillId">[];
  missedAt: Date | undefined;
}): boolean {
  return isPastLuck(
    answers.flatMap(({ answeredAt, chance, isCorrect }) =>
      isCorrect && (!missedAt || answeredAt > missedAt) ? [chance] : [],
    ),
  );
}

/**
 * What the learner knows already: what they said at the start, moved by their answers on topics the
 * plan hadn't taught. Right answers about what it did teach say how the lesson went, and coming back
 * to a topic counts for less already, so reading them would hold the same progress against it twice.
 */
export function readExamKnowledge({
  answers,
  graph,
  knownAreas,
  missedAt,
  saidWhichAreas = true,
}: {
  answers: readonly UntaughtAnswer[];
  graph: PlanGraph;
  knownAreas: ReadonlySet<string>;
  missedAt: ReadonlyMap<string, Date>;
  /** False when they may know some and never said which, so their answers have to tell. */
  saidWhichAreas?: boolean;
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

  const proven = new Set(
    [...bySkill].flatMap(([id, own]) =>
      isProven({ answers: own, missedAt: missedAt.get(id) }) ? [id] : [],
    ),
  );

  const open = new Set(
    [...subjects.keys()].filter(
      (area) =>
        !saidWhichAreas &&
        believe({ answers: byArea.get(area) ?? [], ...UNSPOKEN }) >= UNSPOKEN.before,
    ),
  );

  const unproven = [...known].flatMap(([id, belief]) =>
    (belief >= MAY_BE_KNOWN || open.has(areas.get(id) ?? "")) && !proven.has(id) ? [id] : [],
  );

  return { known, proven, unproven: new Set(unproven) };
}

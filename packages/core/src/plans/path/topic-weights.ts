import { normalizeString } from "@zoonk/utils/string";
import { type TopicLevel } from "../../library/exams/topic-frequency";
import { toTopicKey } from "../../library/exams/topic-key";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";

const LEVEL_SCORES: Record<TopicLevel["level"], number> = { high: 3, low: 1, medium: 2 };

const UNRATED_SCORE = LEVEL_SCORES.medium;

/** What its board asks elsewhere says half as much about this exam as its own papers do. */
function scoreLevel({ level, scope }: Pick<TopicLevel, "level" | "scope">): number {
  return scope ? (LEVEL_SCORES[level] + UNRATED_SCORE) / 2 : LEVEL_SCORES[level];
}

function toKey({ subject, topic }: { subject: string; topic: string }): string {
  return `${normalizeString(subject)}|${toTopicKey(topic)}`;
}

/** A topic is its subject's: two subjects' topics of the same name are two topics. */
function listSkillTopicKeys(skill: PlanGraphSkill): string[] {
  return (skill.topics ?? []).map((topic) => toKey({ subject: skill.area ?? "", topic }));
}

/** The graph weighs a topic from 1 to 5, and its middle is a topic asked a medium amount. */
const SCORE_PER_WEIGHT = UNRATED_SCORE / 3;

/**
 * How much of its subject each topic is asked: by past papers for each of the notice's topics they
 * rate, by the weight the plan's own graph gives where nobody counted. One that covers several
 * counts for more than one, but not for as many: they were joined because they are asked together.
 */
export function scoreAskedTopics({
  graph,
  levels,
}: {
  graph: PlanGraph;
  levels: readonly TopicLevel[];
}): Map<string, number> {
  const rated = new Map(levels.map((level) => [toKey(level), scoreLevel(level)]));

  return new Map(
    graph.skills.map((skill) => {
      const unrated = (skill.weight ?? 3) * SCORE_PER_WEIGHT;
      const scores = listSkillTopicKeys(skill).map((key) => rated.get(key) ?? unrated);
      const total = scores.reduce((sum, score) => sum + score, 0);

      return [skill.skillId, scores.length > 0 ? total / Math.sqrt(scores.length) : unrated];
    }),
  );
}

export type ScoredTopic = { key: string; score: number };

export function scoreSkillTopics({
  graph,
  levels,
}: {
  graph: PlanGraph;
  levels: readonly TopicLevel[];
}): Map<string, ScoredTopic[]> {
  const scores = new Map(levels.map((level) => [toKey(level), scoreLevel(level)]));

  return new Map(
    graph.skills.map((skill) => [
      skill.skillId,
      listSkillTopicKeys(skill).map((key) => ({ key, score: scores.get(key) ?? UNRATED_SCORE })),
    ]),
  );
}

const NOT_ASKED_SCORE = 0;

export function getAskedScore(
  topics: ReadonlyMap<string, readonly ScoredTopic[]>,
): (skillId: string | null) => number {
  return (skillId) => {
    const scores = (topics.get(skillId ?? "") ?? []).map((topic) => topic.score);
    return scores.length > 0 ? Math.max(...scores) : NOT_ASKED_SCORE;
  };
}

/**
 * The topics this exam's own past papers ask a lot. None when they all are, since a mark on every one
 * says nothing.
 */
export function listAskedOften({
  graph,
  levels,
}: {
  graph: PlanGraph;
  levels: readonly TopicLevel[];
}): string[] {
  const scoreOf = getAskedScore(scoreSkillTopics({ graph, levels }));

  const often = graph.skills.flatMap(({ skillId }) =>
    scoreOf(skillId) === LEVEL_SCORES.high ? [skillId] : [],
  );

  return often.length < graph.skills.length ? often : [];
}

function scoreSkill({
  scores,
  skill,
}: {
  scores: ReadonlyMap<string, number>;
  skill: PlanGraphSkill;
}): number | null {
  const area = skill.area ?? "";

  const rated = (skill.topics ?? []).flatMap((topic) => {
    const score = scores.get(toKey({ subject: area, topic }));
    return score === undefined ? [] : [score];
  });

  return rated.length > 0 ? Math.max(...rated) : null;
}

function weighArea(skills: readonly { score: number | null; skill: PlanGraphSkill }[]) {
  if (skills.every(({ score }) => score === null)) {
    return skills.map(({ skill }) => skill);
  }

  const parts = skills.map(({ score, skill }) => ({
    mass: (skill.weight ?? 1) * skill.lessons,
    score: score ?? UNRATED_SCORE,
    skill,
  }));

  const total = parts.reduce((sum, part) => sum + part.mass, 0);
  const scored = parts.reduce((sum, part) => sum + part.mass * part.score, 0);
  const scale = scored > 0 ? total / scored : 1;

  return parts.map(({ score, skill }) => ({
    ...skill,
    weight: (skill.weight ?? 1) * score * scale,
  }));
}

export function weighGraphByTopicFrequency({
  graph,
  levels,
}: {
  graph: PlanGraph;
  levels: readonly TopicLevel[];
}): PlanGraph {
  if (levels.length === 0) {
    return graph;
  }

  const scores = new Map(levels.map((level) => [toKey(level), scoreLevel(level)]));
  const scored = graph.skills.map((skill) => ({ score: scoreSkill({ scores, skill }), skill }));
  const byArea = Map.groupBy(scored, ({ skill }) => skill.area ?? "");

  const weighed = new Map(
    [...byArea.values()].flatMap((skills) =>
      weighArea(skills).map((skill) => [skill.skillId, skill] as const),
    ),
  );

  return { ...graph, skills: graph.skills.map((skill) => weighed.get(skill.skillId) ?? skill) };
}

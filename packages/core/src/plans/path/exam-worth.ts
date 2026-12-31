import { type TopicLevel } from "../../library/exams/topic-frequency";
import { averageWeight } from "./area-shares";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";
import { scoreAskedTopics } from "./topic-weights";

/** A subject the notice splits into official domains is worth each domain's share of it. */
function splitDomains(skills: readonly PlanGraphSkill[]) {
  const domains = Map.groupBy(skills, (skill) => skill.domain?.name ?? null);
  const shares = [...domains].map(([, own]) => own[0]?.domain?.share ?? 1);
  const total = shares.reduce((sum, share) => sum + share, 0);

  return [...domains.values()].map((own, index) => ({
    share: total > 0 ? (shares[index] ?? 0) / total : 0,
    skills: own,
  }));
}

/**
 * How much of the exam each topic's lessons can win: its subject's share of the score, split among
 * the subject's topics by how much past papers asked each one. How many lessons a topic holds says
 * nothing about that. A test whose notice splits no score goes by the topics alone.
 */
export function getExamWorth({
  graph,
  scoredAreas,
  topicLevels,
  weighted,
}: {
  /** With the weights the plan's own graph gave its topics. */
  graph: PlanGraph;
  scoredAreas?: ReadonlySet<string>;
  topicLevels: readonly TopicLevel[];
  /** The same topics once each subject's average weight is its share of the exam. */
  weighted: PlanGraph;
}): Map<string, number> {
  const scores = scoreAskedTopics({ graph, levels: topicLevels });

  if (!scoredAreas) {
    return scores;
  }

  const areas = Map.groupBy(weighted.skills, (skill) => getSkillArea(skill));

  return new Map(
    [...areas.values()].flatMap((subject) => {
      const worth = averageWeight(subject);

      return splitDomains(subject).flatMap(({ share, skills }) => {
        const total = skills.reduce((sum, { skillId }) => sum + (scores.get(skillId) ?? 0), 0);

        return skills.map(
          ({ skillId }) =>
            [
              skillId,
              total > 0 ? (worth * share * (scores.get(skillId) ?? 0)) / total : 0,
            ] as const,
        );
      });
    }),
  );
}
